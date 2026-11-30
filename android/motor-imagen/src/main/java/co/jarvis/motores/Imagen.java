package co.jarvis.motores;

/**
 * Jarvis 3.42 · crear imágenes dentro del celular (stable-diffusion.cpp). Un solo modelo cargado a la vez.
 * Uso: Imagen.iniciar() → cargar(ruta, hilos, "q8_0") → generar(...) → píxeles RGB (ancho × alto × 3) → liberar().
 */
public final class Imagen {
    private Imagen() { }

    /** Avisa cada paso; devuelve false para parar. */
    public interface Escucha { boolean paso(int paso, int pasos); }

    private static boolean listo = false;
    private static String falla = "";

    /** ¿El procesador sabe lo que necesita la biblioteca (ARMv8.2 con dotprod y fp16)? Sin eso se cerraría la app al usarla. */
    public static boolean procesadorSirve() {
        String a = System.getProperty("os.arch", "");
        if (!a.contains("aarch64") && !a.contains("arm64")) return false;
        try (java.io.BufferedReader r = new java.io.BufferedReader(new java.io.FileReader("/proc/cpuinfo"))) {
            String l;
            while ((l = r.readLine()) != null) {
                if (l.startsWith("Features")) return l.contains("asimddp") && (l.contains("fphp") || l.contains("asimdhp"));
            }
        } catch (Exception e) { return false; }
        return false;
    }

    public static synchronized boolean iniciar() {
        if (listo) return true;
        if (!procesadorSirve()) { falla = "el procesador de este celular no tiene las instrucciones necesarias (ARMv8.2 con dotprod)"; return false; }
        try { System.loadLibrary("jarvis_imagen"); listo = true; } catch (Throwable e) { falla = String.valueOf(e.getMessage()); }
        return listo;
    }
    /** Para las pruebas en el computador: la biblioteca por su ruta. */
    public static synchronized boolean iniciarDesde(String rutaSo) { if (!listo) { System.load(rutaSo); listo = true; } return true; }
    public static String falla() { return falla; }

    /** → 0 si cargó. tipo: «q8_0» (recomendado) o «» (como viene el archivo). */
    public static native int cargar(String ruta, int hilos, String tipo);
    public static native byte[] generar(String prompt, String negativo, int ancho, int alto, int pasos, float cfg, long semilla, String metodo, Escucha escucha);
    public static native void detener();
    public static native void liberar();
    public static native boolean cargado();
    public static native String error();
}
