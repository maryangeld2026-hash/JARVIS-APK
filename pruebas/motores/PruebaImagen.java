import co.jarvis.motores.Imagen;

import java.io.FileOutputStream;

/**
 * Jarvis 3.42 · prueba del motor de imágenes en el computador (GitHub Actions), con el mismo modelo que baja el celular
 * (DreamShaper 8 LCM): carga en q8_0, crea una imagen pequeña en pocos pasos, revisa que no salga vacía ni de un solo color,
 * que avise el avance y que «detener» la pare.
 * Uso: java PruebaImagen <libjarvis_imagen.so> <DreamShaper8_LCM.safetensors> [salida.ppm]
 */
public class PruebaImagen {
    static int fallas = 0;
    static void check(boolean ok, String que) { System.out.println((ok ? "✓ " : "✗ ") + que); if (!ok) fallas++; }

    public static void main(String[] a) throws Exception {
        Imagen.iniciarDesde(a[0]);
        long t0 = System.currentTimeMillis();
        int c = Imagen.cargar(a[1], 4, "q8_0");
        check(c == 0 && Imagen.cargado(), "carga el modelo en q8_0 (" + (System.currentTimeMillis() - t0) + " ms) " + Imagen.error());
        if (c != 0) System.exit(1);

        final int[] avances = {0, 0};
        t0 = System.currentTimeMillis();
        byte[] px = Imagen.generar("a red apple on a wooden table, photo, high detail", "blurry, low quality", 256, 256, 4, 1.0f, 42L, "lcm",
            (paso, pasos) -> { avances[0]++; avances[1] = pasos; return true; });
        long ms = System.currentTimeMillis() - t0;
        check(px != null && px.length == 256 * 256 * 3, "crea una imagen de 256×256 en 4 pasos (" + ms + " ms) " + Imagen.error());
        check(avances[0] >= 4 && avances[1] == 4, "avisa el avance de cada paso (" + avances[0] + " avisos de " + avances[1] + ")");
        if (px != null) {
            long suma = 0, suma2 = 0, rojo = 0, verde = 0;
            for (int i = 0; i < px.length; i += 3) {
                int r = px[i] & 255, g = px[i + 1] & 255, b = px[i + 2] & 255, y = (r + g + b) / 3;
                suma += y; suma2 += (long) y * y; rojo += r; verde += g;
            }
            long n = px.length / 3; double media = (double) suma / n, varianza = (double) suma2 / n - media * media;
            check(varianza > 200, String.format("no sale vacía ni de un solo color (varianza %.0f, brillo medio %.0f)", varianza, media));
            check(rojo > verde, "se parece a lo pedido: predomina el rojo de la manzana (" + rojo / n + " vs " + verde / n + ")");
            if (a.length > 2) try (FileOutputStream f = new FileOutputStream(a[2])) { f.write(("P6\n256 256\n255\n").getBytes()); f.write(px); }
        }
        // detener: se para en el primer aviso
        byte[] nada = Imagen.generar("a cat", "", 256, 256, 8, 1.0f, 7L, "lcm", (paso, pasos) -> false);
        check(nada == null && "cancelado".equals(Imagen.error()), "«detener» la para (" + Imagen.error() + ")");
        // y después de parar vuelve a funcionar
        byte[] otra = Imagen.generar("a blue house", "", 256, 256, 2, 1.0f, 9L, "lcm", null);
        check(otra != null && otra.length == 256 * 256 * 3, "después de parar, vuelve a crear " + Imagen.error());
        Imagen.liberar();
        check(!Imagen.cargado(), "libera la memoria");
        System.out.println(fallas == 0 ? "\nTodo bien (motor de imágenes)." : "\nFALLÓ: " + fallas);
        System.exit(fallas == 0 ? 0 : 1);
    }
}
