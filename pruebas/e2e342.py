"""Prueba de punta a punta de la 3.42: crear imágenes DENTRO del celular (sin internet). El motor nativo (stable-diffusion.cpp) se
prueba aparte con el modelo de verdad (pruebas/motores/PruebaImagen.java); aquí se simula el plugin ImagenLocal y se revisa todo lo
demás: descargarlo desde Ajustes, cuándo se usa (respaldo / siempre / nunca / sin internet), la traducción al inglés, los tamaños,
el avance paso a paso, «Callar» para pararla, 3 opciones de a una y los videos sin internet."""
import os, sys, io, json, base64
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import e2e, e2e332 as R, e2e338 as I
from PIL import Image
from playwright.sync_api import sync_playwright

def png(color, w=64, h=64):
    b = io.BytesIO(); Image.new("RGB", (w, h), color).save(b, "PNG"); return base64.b64encode(b.getvalue()).decode()
PNG = png((200, 60, 60))
POLL = []

ILOCAL = """window.__il = { modelo: %s, procesador: true, llamadas: [], esperar: false, parar: false, bajadas: 0 }; (() => {
  const P0 = window.Capacitor.Plugins, oy = {};
  const emitir = (n, ev) => (oy[n] || []).forEach((f) => f(ev));
  const IL = { addListener: async (n, f) => { (oy[n] = oy[n] || []).push(f); return { remove() { oy[n] = (oy[n] || []).filter((x) => x !== f); } }; },
    estado: async () => ({ procesador: __il.procesador, modelo: __il.modelo, mb: __il.modelo ? 2080 : 0, cargado: false, bajando: false, ramMb: 11800, libreRamMb: 6000, libreMb: 180000 }),
    descargar: async (o) => { __il.bajadas++; __il.url = o.url; for (const p of [10, 55, 100]) { emitir('progreso', { p, mb: Math.round(o.mb * p / 100) }); await new Promise((r) => setTimeout(r, 60)); } __il.modelo = true; return { ok: true, mb: 2080 }; },
    cancelar: async () => ({}), borrar: async () => { __il.modelo = false; return { ok: true }; },
    detener: async () => { __il.parar = true; return {}; },
    generar: async (o) => { __il.llamadas.push(o); __il.parar = false;
      emitir('paso', { fase: 'cargando', paso: 0, pasos: o.pasos });
      for (let i = 1; i <= o.pasos; i++) { await new Promise((r) => setTimeout(r, 40)); emitir('paso', { fase: 'pintando', paso: i, pasos: o.pasos }); }
      if (__il.esperar) { for (let k = 0; k < 200 && !__il.parar; k++) await new Promise((r) => setTimeout(r, 50)); if (__il.parar) throw Object.assign(new Error('Paré la imagen.'), { code: 'cancelado' }); }
      return { b64: '%s', mime: 'image/png', ms: 1800, msPintar: 1500, ancho: o.ancho, alto: o.alto }; } };
  const TR = { traducir: async (o) => { __il.trad = (__il.trad || []).concat([o]); return { texto: 'a cat astronaut floating over the city at night', de: 'es', a: 'en' }; }, descargar: async () => ({}) };
  window.__toasts = [];
  window.Capacitor.Plugins = new Proxy({}, { get: (t, n) => n === 'ImagenLocal' ? IL : n === 'Traductor' ? TR : P0[n] });
})();"""

def poll(route):
    POLL.append(route.request.url); return route.fulfill(status=503, body="busy")

def gem(route):
    u = route.request.url; body = route.request.post_data or ""
    if "/models?" in u: return route.fulfill(json={"models": [{"name": "models/gemini-3.5-flash", "supportedGenerationMethods": ["generateContent"]}]})
    t = json.dumps({"titulo": "Max en la playa", "escenas": [{"imagen": "dog on the beach", "texto": "Sol", "voz": "Sol."}, {"imagen": "dog surfing", "texto": "Ola", "voz": "Ola."}, {"imagen": "dog happy", "texto": "Fin", "voz": "Fin."}]}) if "escenas" in body else "Listo."
    if "streamGenerateContent" in u: return route.fulfill(status=200, headers={"content-type": "text/event-stream"}, body=e2e.sse(t))
    return route.fulfill(json={"candidates": [{"content": {"parts": [{"text": t}]}}]})

def main():
    srv = e2e.serve(); base = f"http://127.0.0.1:{srv.server_address[1]}/index.html"
    fails = []
    def check(c, w):
        print(("✓ " if c else "✗ ") + w)
        if not c: fails.append(w)
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"])
        ctx = b.new_context(viewport={"width": 390, "height": 840}, is_mobile=True, has_touch=True, locale="es-CO")
        ctx.add_init_script(e2e.FAKE_VOICE); ctx.add_init_script(R.NATIVE); ctx.add_init_script(I.GALERIA); ctx.add_init_script(ILOCAL % ("false", PNG))
        ctx.route("https://image.pollinations.ai/**", poll)
        ctx.route("https://generativelanguage.googleapis.com/**", gem)
        pg = ctx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(base); pg.wait_for_timeout(300)
        pg.evaluate("""localStorage.setItem('jarvis.android.v1', JSON.stringify({ ajustes: { proveedor: 'gemini', claves: {}, seguir: false, voz: false, v316: 1, vozJarvis316: 1, bienvenida: true, buscarAuto: false, v337: 1, v3371: 1, estilo: { estilo: 'jarvis' } } }))""")
        pg.reload(); pg.wait_for_timeout(3500)
        pg.evaluate("(() => { const t = window.__jarvis && window.__jarvis.toast; })()")
        say = lambda t, w=1500: (pg.fill("#in-texto", t), pg.press("#in-texto", "Enter"), pg.wait_for_timeout(w))
        last = lambda: pg.evaluate("LASTJ()")
        img = lambda: pg.evaluate("(document.querySelector('.msg.jarvis:last-of-type .gen-img') || {}).src || ''")
        il = lambda k: pg.evaluate(f"window.__il.{k}")
        # 1) «descarga el creador de imágenes» → explica y abre Ajustes; ahí se descarga con su barra
        say("descarga el creador de imágenes", 1200)
        check("sin internet" in last() and "2,1 GB" in last(), "«descarga el creador de imágenes»: explica cuánto ocupa · " + last()[:90])
        pg.click(".msg.jarvis:last-of-type button:has-text('Abrir para descargarlo')"); pg.wait_for_timeout(1500)
        check(pg.locator("#aj-342").is_visible() and "Sin descargar" in pg.inner_text("#aj-342"), "abre Ajustes › Crear imágenes sin internet")
        pg.click("#aj-342 button:has-text('Descargar')"); pg.wait_for_timeout(1500)
        check(il("bajadas") == 1 and "DreamShaper8_LCM.safetensors" in il("url") and "✅ Listo" in pg.inner_text("#aj-342"), "descarga el modelo (con barra de avance) y queda listo")
        check(pg.locator("#aj-342 select").count() == 2, "se escoge cuándo usarlo y la calidad")
        pg.keyboard.press("Escape"); pg.evaluate("document.querySelectorAll('.sheet,.overlay,#ajustes').forEach(x => x.classList.remove('open')); const c = document.querySelector('#ajustes .icon-btn, #aj-cerrar'); if (c) c.click(); 0"); pg.wait_for_timeout(500)
        # 2) sin claves y Pollinations caído: la pinta el celular (respaldo), en inglés, con su avance
        n0 = len(POLL)
        say("dibújame un gato astronauta flotando sobre Bogotá de noche", 2500)
        ll = il("llamadas")
        check(len(ll) == 1 and len(POLL) > n0, "respaldo: primero la nube (Pollinations no pudo) y luego el celular")
        c0 = ll[0] if ll else {}
        check(c0.get("prompt", "").startswith("a cat astronaut floating over the city at night") and c0.get("ancho") == 512 and c0.get("alto") == 512 and c0.get("pasos") == 4 and "blurry" in c0.get("negativo", ""),
              "le pide en inglés (traducido sin internet), 512×512, 4 pasos (rápida) · " + c0.get("prompt", "")[:70])
        check(img().startswith("data:image/png") and "tu celular (sin internet)" in pg.inner_text(".msg.jarvis:last-of-type"), "muestra la imagen «Hecha con tu celular (sin internet)»")
        # 3) «siempre en mi celular»: ni siquiera prueba la nube · vertical 384×640 · calidad detallada (8 pasos) · estilo en inglés
        pg.evaluate("(() => { const a = JD.load().ajustes; a.imgLocal = 'siempre'; a.imgLocalCalidad = 'detallada'; JD.save(); })()")
        n0 = len(POLL)
        say("haz una imagen de un perro con gafas, estilo caricatura, vertical para estados", 2500)
        c1 = il("llamadas")[-1]
        check(len(POLL) == n0 and c1["ancho"] == 384 and c1["alto"] == 640 and c1["pasos"] == 8 and "cartoon illustration" in c1["prompt"], "«siempre en mi celular»: sin la nube, vertical 384×640, 8 pasos y estilo caricatura · " + c1["prompt"][:60])
        # 4) «nunca»: no lo usa
        pg.evaluate("(() => { const a = JD.load().ajustes; a.imgLocal = 'nunca'; JD.save(); })()")
        k = len(il("llamadas")); say("dibújame una casa en la montaña", 2500)
        check(len(il("llamadas")) == k and "No pude crear la imagen" in last(), "«nunca»: no lo usa")
        # 5) «…en mi celular» aunque el modo sea respaldo
        pg.evaluate("(() => { const a = JD.load().ajustes; a.imgLocal = 'respaldo'; a.imgLocalCalidad = 'normal'; JD.save(); })()")
        n0 = len(POLL); k = len(il("llamadas"))
        say("dibújame un barco de papel en mi celular", 2500)
        check(len(il("llamadas")) == k + 1 and len(POLL) == n0, "«…en mi celular»: la pinta ahí directo")
        # 6) 3 opciones: de a una en el celular
        k = len(il("llamadas"))
        pg.click(".msg.jarvis:last-of-type button:has-text('3 opciones')"); pg.wait_for_timeout(4000)
        check(len(il("llamadas")) == k + 3 and pg.locator(".msg.jarvis:last-of-type .img-grid img").count() == 3, "«🖼️ 3 opciones» en el celular (de a una)")
        # 7) «Callar» para la imagen
        pg.evaluate("window.__il.esperar = true; 0")
        pg.fill("#in-texto", "dibújame un dragón en mi celular"); pg.press("#in-texto", "Enter"); pg.wait_for_timeout(1200)
        pg.evaluate("document.querySelector('#btn-callar').click()"); pg.wait_for_timeout(1500)
        check(il("parar") is True and "paré la imagen" in last().lower(), "«Callar» para la imagen que se está pintando · " + last()[:50])
        pg.evaluate("window.__il.esperar = false; 0")
        # 8) sin internet: la pinta el celular; y sin el modelo, ofrece descargarlo
        ctx.set_offline(True); pg.wait_for_timeout(300)
        k = len(il("llamadas")); say("dibújame un árbol de mango", 2500)
        check(len(il("llamadas")) == k + 1 and img().startswith("data:image/png"), "sin internet: la pinta el celular")
        pg.evaluate("window.__il.modelo = false; 0"); pg.wait_for_timeout(21000)    # (el estado se recuerda 20 s)
        say("dibújame un árbol de mango", 1500)
        check("No hay internet" in last() and pg.locator(".msg.jarvis:last-of-type button:has-text('Ver cómo')").count() == 1, "sin internet y sin el modelo: ofrece descargarlo · " + last()[:60])
        pg.evaluate("window.__il.modelo = true; 0"); pg.wait_for_timeout(21000)
        # 9) video sin internet: las imágenes las pinta el celular, de a una (máximo 4)
        k = len(il("llamadas"))
        say("hazme un video de 15 segundos de un perro en la playa", 500)
        pg.wait_for_function("document.querySelector('.msg.jarvis:last-of-type video') || /No pude hacer el video|necesito internet/.test(LASTJ())", timeout=60000)
        n = len(il("llamadas")) - k
        check(pg.locator(".msg.jarvis:last-of-type video").count() == 1 and 1 <= n <= 4, f"video sin internet con imágenes del celular ({n} imágenes) · " + last()[:60])
        ctx.set_offline(False)
        check(not errs, "sin errores de JavaScript " + str(errs[:3]))
        b.close()
    srv.shutdown()
    print("\nTodo bien (3.42)." if not fails else f"\nFALLÓ: {fails}")
    sys.exit(1 if fails else 0)

if __name__ == "__main__":
    main()
