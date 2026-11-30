// Jarvis 3.42 · crear imágenes dentro del celular con stable-diffusion.cpp (licencia MIT) y un modelo SD 1.5 LCM (pocos pasos).
// Un solo modelo cargado a la vez. cargar(ruta, hilos, tipo) → generar(...) → píxeles RGB (ancho × alto × 3) o null.
#include <jni.h>
#include <atomic>
#include <mutex>
#include <string>
#include <thread>
#include <vector>
#include "stable-diffusion.h"

static sd_ctx_t * g_ctx = nullptr;
static std::mutex g_mx;
static std::string g_err;
static std::atomic<bool> g_parar{false};

static std::string jstr(JNIEnv * env, jstring s) {
    if (!s) return "";
    const char * c = env->GetStringUTFChars(s, nullptr);
    std::string r(c ? c : "");
    if (c) env->ReleaseStringUTFChars(s, c);
    return r;
}
static void fallo(const char * donde) {
    const char * e = sd_get_last_error();
    g_err = std::string(donde) + (e && *e ? std::string(": ") + e : "");
}

// el avance de cada paso va a Java (Imagen.Escucha.paso(paso, pasos) → false para parar)
struct Avance { JNIEnv * env; jobject escucha; jmethodID m; int pasos; };
static thread_local Avance * t_av = nullptr;
static void al_avanzar(int paso, int pasos, float, void *) {
    Avance * a = t_av;
    if (!a || !a->escucha) return;
    if (pasos != a->pasos) return;                       // solo los pasos de pintar (no los de cargar ni los del decodificador)
    jboolean seguir = a->env->CallBooleanMethod(a->escucha, a->m, (jint) paso, (jint) pasos);
    if (a->env->ExceptionCheck()) { a->env->ExceptionClear(); seguir = JNI_TRUE; }
    if (!seguir && g_ctx) { g_parar = true; sd_cancel_generation(g_ctx, SD_CANCEL_ALL); }
}

extern "C" JNIEXPORT jint JNICALL
Java_co_jarvis_motores_Imagen_cargar(JNIEnv * env, jclass, jstring jruta, jint hilos, jstring jtipo) {
    std::lock_guard<std::mutex> lk(g_mx);
    g_err.clear();
    if (g_ctx) { sd_ctx_free(g_ctx); g_ctx = nullptr; }
    const std::string ruta = jstr(env, jruta), tipo = jstr(env, jtipo);
    sd_ctx_opt_t * o = sd_ctx_opt_create();
    if (!o) { g_err = "sin memoria"; return 2; }
    int nh = hilos > 0 ? hilos : (int) std::max(2u, std::min(6u, std::thread::hardware_concurrency()));
    bool ok = sd_opt_set_string(o, "model_path", ruta.c_str()) == SD_STATUS_OK &&
              sd_opt_set_int(o, "n_threads", nh) == SD_STATUS_OK;
    if (ok && !tipo.empty()) ok = sd_opt_set_string(o, "wtype", tipo.c_str()) == SD_STATUS_OK;   // «q8_0»: menos memoria y más rápido en ARM
    if (!ok) { fallo("opciones"); sd_opt_free(o); return 3; }
    sd_opt_set_bool(o, "diffusion_flash_attn", true);                                            // (si no lo acepta, sigue sin él)
    sd_status_t st = sd_ctx_create(o, &g_ctx);
    sd_opt_free(o);
    if (st != SD_STATUS_OK || !g_ctx) { fallo("cargar el modelo"); g_ctx = nullptr; return 1; }
    return 0;
}

/** → píxeles RGB (ancho × alto × 3) o null (el porqué en error()). */
extern "C" JNIEXPORT jbyteArray JNICALL
Java_co_jarvis_motores_Imagen_generar(JNIEnv * env, jclass, jstring jprompt, jstring jneg, jint ancho, jint alto, jint pasos, jfloat cfg,
                                      jlong semilla, jstring jmetodo, jobject escucha) {
    std::lock_guard<std::mutex> lk(g_mx);
    g_err.clear(); g_parar = false;
    if (!g_ctx) { g_err = "no hay modelo cargado"; return nullptr; }
    const std::string prompt = jstr(env, jprompt), neg = jstr(env, jneg), metodo = jstr(env, jmetodo);
    sd_img_gen_opt_t * o = sd_img_gen_opt_create();
    if (!o) { g_err = "sin memoria"; return nullptr; }
    bool ok = sd_opt_set_string(o, "prompt", prompt.c_str()) == SD_STATUS_OK &&
              sd_opt_set_int(o, "width", ancho) == SD_STATUS_OK &&
              sd_opt_set_int(o, "height", alto) == SD_STATUS_OK &&
              sd_opt_set_int(o, "seed", (int64_t) semilla) == SD_STATUS_OK &&
              sd_opt_set_int(o, "sample.steps", pasos) == SD_STATUS_OK &&
              sd_opt_set_float(o, "sample.guidance.txt_cfg", cfg) == SD_STATUS_OK;
    if (ok && !neg.empty()) ok = sd_opt_set_string(o, "negative_prompt", neg.c_str()) == SD_STATUS_OK;
    if (ok && !metodo.empty()) ok = sd_opt_set_string(o, "sample.method", metodo.c_str()) == SD_STATUS_OK;
    if (!ok) { fallo("opciones"); sd_opt_free(o); return nullptr; }

    Avance av{env, escucha, nullptr, (int) pasos};
    if (escucha) { jclass c = env->GetObjectClass(escucha); av.m = env->GetMethodID(c, "paso", "(II)Z"); env->DeleteLocalRef(c); }
    t_av = av.m ? &av : nullptr;
    sd_set_progress_callback(al_avanzar, nullptr);
    sd_result_t * res = nullptr;
    sd_status_t st = sd_generate_image(g_ctx, o, &res);
    sd_set_progress_callback(nullptr, nullptr);
    t_av = nullptr;
    sd_opt_free(o);
    sd_cancel_generation(g_ctx, SD_CANCEL_RESET);
    if (st != SD_STATUS_OK || !res || sd_result_get_image_count(res) < 1) {
        if (g_parar || st == SD_STATUS_CANCELLED) g_err = "cancelado"; else fallo("crear la imagen");
        sd_result_free(res);
        return nullptr;
    }
    const sd_tensor_t * im = sd_result_get_image(res, 0);
    const int64_t c = sd_tensor_dim(im, 0), w = sd_tensor_dim(im, 1), h = sd_tensor_dim(im, 2);
    const uint8_t * px = (const uint8_t *) sd_tensor_data(im);
    if (!px || w <= 0 || h <= 0 || c < 3) { g_err = "la imagen salió vacía"; sd_result_free(res); return nullptr; }
    std::vector<uint8_t> rgb((size_t) w * h * 3);
    for (int64_t i = 0; i < w * h; i++) { rgb[i * 3] = px[i * c]; rgb[i * 3 + 1] = px[i * c + 1]; rgb[i * 3 + 2] = px[i * c + 2]; }
    sd_result_free(res);
    jbyteArray out = env->NewByteArray((jsize) rgb.size());
    if (out) env->SetByteArrayRegion(out, 0, (jsize) rgb.size(), (const jbyte *) rgb.data());
    return out;
}

extern "C" JNIEXPORT void JNICALL
Java_co_jarvis_motores_Imagen_detener(JNIEnv *, jclass) { g_parar = true; if (g_ctx) sd_cancel_generation(g_ctx, SD_CANCEL_ALL); }

extern "C" JNIEXPORT void JNICALL
Java_co_jarvis_motores_Imagen_liberar(JNIEnv *, jclass) {
    std::lock_guard<std::mutex> lk(g_mx);
    if (g_ctx) { sd_ctx_free(g_ctx); g_ctx = nullptr; }
}

extern "C" JNIEXPORT jboolean JNICALL
Java_co_jarvis_motores_Imagen_cargado(JNIEnv *, jclass) { return g_ctx ? JNI_TRUE : JNI_FALSE; }

extern "C" JNIEXPORT jstring JNICALL
Java_co_jarvis_motores_Imagen_error(JNIEnv * env, jclass) { return env->NewStringUTF(g_err.c_str()); }
