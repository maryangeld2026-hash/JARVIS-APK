package co.jarvis.docente;

import android.app.ActivityManager;
import android.content.Context;
import android.graphics.Bitmap;
import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Jarvis 3.42 · crear imágenes DENTRO del celular, sin internet, sin clave y sin límite (stable-diffusion.cpp + DreamShaper 8 LCM).
 *   estado() → {procesador, modelo, mb, cargado, ramMb, libreMb}
 *   descargar({url, mb}) → baja el modelo una vez (eventos «progreso» {p, mb}); cancelar() la para; borrar() libera el espacio
 *   generar({prompt, negativo, ancho, alto, pasos, cfg, semilla}) → {b64, mime, ms} (eventos «paso» {paso, pasos, fase})
 *   detener() → para la imagen que se está creando
 * El modelo se libera solo a los 3 minutos sin usarse (devuelve la memoria y no gasta batería). Nada sale del celular.
 */
@CapacitorPlugin(name = "ImagenLocal")
public class ImagenLocalPlugin extends Plugin {
    static final String ARCHIVO = "imagenes-sd15-lcm.safetensors";
    private final ExecutorService hilo = Executors.newSingleThreadExecutor();
    private final ExecutorService bajada = Executors.newSingleThreadExecutor();
    private final android.os.Handler main = new android.os.Handler(android.os.Looper.getMainLooper());
    private final Runnable liberar = () -> hilo.execute(() -> { try { if (co.jarvis.motores.Imagen.cargado()) co.jarvis.motores.Imagen.liberar(); } catch (Throwable e) { } });
    private volatile boolean parar = false;
    private volatile boolean bajando = false;

    private File carpeta() { File d = new File(getContext().getFilesDir(), "imagenes-local"); if (!d.exists()) d.mkdirs(); return d; }
    private File modelo() { return new File(carpeta(), ARCHIVO); }
    private boolean hayModelo() { File f = modelo(); return f.exists() && f.length() > 500L * 1024 * 1024; }

    private long ramMb() {
        ActivityManager am = (ActivityManager) getContext().getSystemService(Context.ACTIVITY_SERVICE);
        ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
        if (am != null) am.getMemoryInfo(mi);
        return mi.totalMem / (1024 * 1024);
    }
    private long libreRamMb() {
        ActivityManager am = (ActivityManager) getContext().getSystemService(Context.ACTIVITY_SERVICE);
        ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
        if (am != null) am.getMemoryInfo(mi);
        return mi.availMem / (1024 * 1024);
    }

    @PluginMethod
    public void estado(PluginCall call) {
        JSObject r = new JSObject();
        r.put("procesador", co.jarvis.motores.Imagen.procesadorSirve());
        r.put("modelo", hayModelo());
        r.put("mb", hayModelo() ? modelo().length() / (1024 * 1024) : 0);
        boolean cargado = false; try { cargado = co.jarvis.motores.Imagen.cargado(); } catch (Throwable e) { }
        r.put("cargado", cargado);
        r.put("bajando", bajando);
        r.put("ramMb", ramMb());
        r.put("libreRamMb", libreRamMb());
        r.put("libreMb", carpeta().getUsableSpace() / (1024 * 1024));
        call.resolve(r);
    }

    @PluginMethod
    public void descargar(PluginCall call) {
        final String url = call.getString("url", "");
        final long mb = call.getLong("mb", 2200L);
        if (url.isEmpty()) { call.reject("Falta la dirección del modelo."); return; }
        if (carpeta().getUsableSpace() / (1024 * 1024) < mb + 400) { call.reject("No hay espacio suficiente en el celular: se necesitan unos " + (mb + 400) + " MB libres."); return; }
        if (bajando) { call.reject("Ya lo estoy descargando."); return; }
        bajando = true; Descargas.cancelar = false;
        bajada.execute(() -> {
            try {
                File f = Descargas.bajar(url, modelo(), (n, total) -> {
                    JSObject ev = new JSObject(); ev.put("p", total > 0 ? (int) (n * 100 / total) : -1); ev.put("mb", n / (1024 * 1024)); notifyListeners("progreso", ev);
                });
                if (f.length() < 500L * 1024 * 1024) { f.delete(); throw new Exception("El archivo bajó incompleto. Intenta de nuevo."); }
                JSObject ok = new JSObject(); ok.put("ok", true); ok.put("mb", f.length() / (1024 * 1024));
                call.resolve(ok);
            } catch (Exception e) {
                call.reject(e.getMessage() != null ? e.getMessage() : "No pude descargar el modelo.");
            } finally { bajando = false; }
        });
    }

    @PluginMethod
    public void cancelar(PluginCall call) { Descargas.cancelar = true; call.resolve(); }

    @PluginMethod
    public void borrar(PluginCall call) {
        hilo.execute(() -> {
            try { if (co.jarvis.motores.Imagen.cargado()) co.jarvis.motores.Imagen.liberar(); } catch (Throwable e) { }
            boolean ok = !modelo().exists() || modelo().delete();
            new File(modelo().getPath() + ".part").delete();
            JSObject r = new JSObject(); r.put("ok", ok); call.resolve(r);
        });
    }

    @PluginMethod
    public void detener(PluginCall call) { parar = true; try { co.jarvis.motores.Imagen.detener(); } catch (Throwable e) { } call.resolve(); }

    @PluginMethod
    public void generar(PluginCall call) {
        final String prompt = call.getString("prompt", "");
        final String neg = call.getString("negativo", "");
        final int ancho = Math.max(256, Math.min(768, call.getInt("ancho", 512) / 64 * 64));
        final int alto = Math.max(256, Math.min(768, call.getInt("alto", 512) / 64 * 64));
        final int pasos = Math.max(1, Math.min(12, call.getInt("pasos", 6)));
        final float cfg = call.getFloat("cfg", 1.0f);
        final long semilla = call.getLong("semilla", (long) (Math.random() * 1e9));
        if (prompt.trim().isEmpty()) { call.reject("Falta lo que hay que dibujar."); return; }
        if (!hayModelo()) { call.reject("Primero descarga el creador de imágenes (Ajustes › Crear imágenes sin internet).", "sin_modelo"); return; }
        main.removeCallbacks(liberar);
        parar = false;
        hilo.execute(() -> {
            try {
                if (!co.jarvis.motores.Imagen.iniciar()) throw new Exception("Este celular no puede crear imágenes por dentro: " + co.jarvis.motores.Imagen.falla() + ".");
                long t0 = System.currentTimeMillis();
                if (!co.jarvis.motores.Imagen.cargado()) {
                    if (libreRamMb() < 1800) throw new Exception("No hay memoria libre suficiente (hay " + libreRamMb() + " MB y se necesitan unos 1.800). Cierra otras apps e intenta de nuevo.");
                    JSObject ev = new JSObject(); ev.put("fase", "cargando"); ev.put("paso", 0); ev.put("pasos", pasos); notifyListeners("paso", ev);
                    int hilos = Math.max(2, Math.min(6, Runtime.getRuntime().availableProcessors() - 2));
                    if (co.jarvis.motores.Imagen.cargar(modelo().getAbsolutePath(), hilos, "q8_0") != 0)
                        throw new Exception("No pude abrir el modelo (" + co.jarvis.motores.Imagen.error() + "). Si sigue, bórralo y descárgalo otra vez.");
                }
                if (parar) throw new Exception("cancelado");
                long t1 = System.currentTimeMillis();
                byte[] rgb = co.jarvis.motores.Imagen.generar(prompt, neg, ancho, alto, pasos, cfg, semilla, "lcm", (paso, total) -> {
                    JSObject ev = new JSObject(); ev.put("fase", "pintando"); ev.put("paso", paso); ev.put("pasos", total); notifyListeners("paso", ev);
                    return !parar;
                });
                if (rgb == null) { String err = co.jarvis.motores.Imagen.error(); throw new Exception("cancelado".equals(err) ? "cancelado" : "No pude crear la imagen (" + err + ")."); }
                int[] argb = new int[ancho * alto];
                for (int i = 0; i < argb.length; i++) argb[i] = 0xFF000000 | ((rgb[i * 3] & 255) << 16) | ((rgb[i * 3 + 1] & 255) << 8) | (rgb[i * 3 + 2] & 255);
                Bitmap bm = Bitmap.createBitmap(argb, ancho, alto, Bitmap.Config.ARGB_8888);
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                bm.compress(Bitmap.CompressFormat.PNG, 100, out);
                bm.recycle();
                JSObject r = new JSObject();
                r.put("b64", Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP));
                r.put("mime", "image/png");
                r.put("ms", System.currentTimeMillis() - t0);
                r.put("msPintar", System.currentTimeMillis() - t1);
                r.put("ancho", ancho); r.put("alto", alto);
                call.resolve(r);
            } catch (Throwable e) {
                String m = e.getMessage() != null ? e.getMessage() : String.valueOf(e);
                if ("cancelado".equals(m)) call.reject("Paré la imagen.", "cancelado"); else call.reject(m);
            } finally {
                main.postDelayed(liberar, 3 * 60 * 1000);
            }
        });
    }
}
