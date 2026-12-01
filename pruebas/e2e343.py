"""Prueba de punta a punta de la 3.43: crear imágenes se maneja desde la pantalla principal (botón 🎨 arriba → estudio)
y desde el chat, sin ir a Ajustes: dónde pintar (✨ Automático · ☁️ Nube · 📱 Mi celular), descargar el creador ahí mismo
con su barra (y el avance en el botón 🎨), calidad, probarlo, borrarlo, y «📱 Hacerla en mi celular» bajo una imagen."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import e2e, e2e332 as R, e2e338 as I, e2e342 as L
from playwright.sync_api import sync_playwright

def main():
    srv = e2e.serve(); base = f"http://127.0.0.1:{srv.server_address[1]}/index.html"
    fails = []
    def check(c, w):
        print(("✓ " if c else "✗ ") + w)
        if not c: fails.append(w)
    shots = sys.argv[1] if len(sys.argv) > 1 else os.environ.get("CAPTURAS", "capturas")
    os.makedirs(shots, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--no-sandbox"])
        ctx = b.new_context(viewport={"width": 390, "height": 840}, is_mobile=True, has_touch=True, locale="es-CO")
        ctx.add_init_script(e2e.FAKE_VOICE); ctx.add_init_script(R.NATIVE); ctx.add_init_script(I.GALERIA); ctx.add_init_script(L.ILOCAL % ("false", L.PNG))
        ctx.route("https://image.pollinations.ai/**", L.poll)
        ctx.route("https://generativelanguage.googleapis.com/**", L.gem)
        pg = ctx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(base); pg.wait_for_timeout(300)
        pg.evaluate("""localStorage.setItem('jarvis.android.v1', JSON.stringify({ ajustes: { proveedor: 'gemini', claves: {}, seguir: false, voz: false, v316: 1, vozJarvis316: 1, bienvenida: true, buscarAuto: false, v337: 1, v3371: 1, estilo: { estilo: 'jarvis' } } }))""")
        pg.reload(); pg.wait_for_timeout(3500)
        say = lambda t, w=1200: (pg.fill("#in-texto", t), pg.press("#in-texto", "Enter"), pg.wait_for_timeout(w))
        last = lambda: pg.inner_text(".msg.jarvis:last-of-type")
        il = lambda k: pg.evaluate(f"window.__il.{k}")
        # 1) el botón 🎨 arriba, siempre a la vista; abre el estudio
        check(pg.locator("#btn-img").is_visible(), "botón 🎨 arriba en la pantalla principal")
        pg.click("#btn-img"); pg.wait_for_timeout(600)
        check(pg.locator("#img-sh").is_visible() and pg.locator("#img-sh .img-donde .chip").count() == 3, "abre el estudio con «¿Dónde la pinto?» (Automático · Nube · Mi celular)")
        pg.screenshot(path=os.path.join(shots, "343-estudio.png"))
        # 2) 📱 Mi celular sin el creador: ofrece descargarlo ahí mismo; la barra y el % en el botón 🎨
        pg.click("#img-sh .img-donde .chip:has-text('Mi celular')"); pg.wait_for_timeout(500)
        check(pg.evaluate("JD.load().ajustes.imgLocal") == "siempre" and pg.locator("#img-sh button:has-text('Descargar el creador')").count() == 1, "«📱 Mi celular» queda guardado y ofrece descargar el creador ahí mismo")
        pg.evaluate("""(() => { const IL = window.Capacitor.Plugins.ImagenLocal, d0 = IL.descargar; window.__ins = []; IL.descargar = async (o) => { const r = d0(o); setTimeout(() => window.__ins.push(document.querySelector('#btn-img .img-ins').textContent), 80); return r; }; })()""")
        pg.click("#img-sh button:has-text('Descargar el creador')"); pg.wait_for_timeout(1500)
        check(il("bajadas") == 1 and pg.locator("#img-sh .img-cal .chip").count() == 3 and pg.locator("#img-sh .img-cal").is_visible(), "descarga desde el estudio y aparecen las calidades")
        check(any("%" in x for x in pg.evaluate("window.__ins")) and pg.evaluate("document.querySelector('#btn-img .img-ins').hidden"), "mientras baja, el botón 🎨 muestra el % (y al terminar se quita) · " + str(pg.evaluate("window.__ins")))
        pg.click("#img-sh .img-cal .chip:has-text('Detallada')"); pg.wait_for_timeout(200)
        check(pg.evaluate("JD.load().ajustes.imgLocalCalidad") == "detallada", "calidad desde el estudio")
        pg.fill("#img-sh textarea", "un faro en la costa al atardecer"); pg.click("#img-sh button:has-text('Crear')"); pg.wait_for_timeout(2500)
        c = il("llamadas")[-1] if il("llamadas") else {}
        check(c.get("pasos") == 8 and "tu celular" in last(), "crea desde el estudio, en el celular y con la calidad escogida")
        # 3) hablando: dónde, calidad, estado, probar, borrar
        say("crea las imágenes en la nube")
        check(pg.evaluate("JD.load().ajustes.imgLocal") == "nunca" and "En la nube" in last(), "«crea las imágenes en la nube»")
        say("imágenes en automático")
        check(pg.evaluate("JD.load().ajustes.imgLocal") == "respaldo", "«imágenes en automático»")
        say("pon la calidad rápida")
        check(pg.evaluate("JD.load().ajustes.imgLocalCalidad") == "rapida" and "4 pasos" in last(), "«pon la calidad rápida»")
        say("¿cómo está el creador de imágenes?")
        check("Listo" in last() and "Automático" in last() and pg.locator(".msg.jarvis:last-of-type button:has-text('Probar')").count() == 1, "«¿cómo está el creador de imágenes?»: estado y botones")
        k = len(il("llamadas"))
        pg.click(".msg.jarvis:last-of-type button:has-text('Probar')"); pg.wait_for_timeout(2500)
        check(len(il("llamadas")) == k + 1 and "Funciona: tardó" in pg.evaluate("LASTJ()"), "«🧪 Probar» en el chat: pinta y dice cuánto tardó")
        # 4) bajo una imagen hecha en la nube: «📱 Hacerla en mi celular»
        pg.evaluate("(() => { const a = JD.load().ajustes; a.imgLocal = 'nunca'; a.claves.sensenova = 'sk'; JD.save(); })()")
        ctx.route("https://token.sensenova.ai/**", lambda r: r.fulfill(json={"data": [{"b64_json": L.PNG}]}, headers={"access-control-allow-origin": "*", "access-control-allow-headers": "*"}) if r.request.method != "OPTIONS" else r.fulfill(status=204, headers={"access-control-allow-origin": "*", "access-control-allow-headers": "*"}))
        say("dibújame un colibrí", 2500)
        check("SenseNova" in last() and pg.locator(".msg.jarvis:last-of-type button:has-text('Hacerla en mi celular')").count() == 1, "bajo una imagen de la nube: «📱 Hacerla en mi celular»")
        k = len(il("llamadas"))
        pg.click(".msg.jarvis:last-of-type button:has-text('Hacerla en mi celular')"); pg.wait_for_timeout(2500)
        check(len(il("llamadas")) == k + 1 and "tu celular" in last(), "y la hace en el celular")
        say("borra el creador de imágenes")
        pg.click(".msg.jarvis:last-of-type button:has-text('Sí, bórralo')"); pg.wait_for_timeout(600)
        check(il("modelo") is False and "lo borré" in pg.evaluate("LASTJ()"), "«borra el creador de imágenes» (pregunta antes)")
        # 5) «descarga…» en el chat, con barra que se cancela
        pg.evaluate("""(() => { const IL = window.Capacitor.Plugins.ImagenLocal; IL.descargar = async (o) => { window.__il.bajadas++; for (let i = 0; i < 100 && !window.__cancel; i++) await new Promise((r) => setTimeout(r, 50)); throw new Error('Descarga cancelada.'); }; IL.cancelar = async () => { window.__cancel = true; return {}; }; })()""")
        say("descarga el creador de imágenes", 800)
        check(pg.locator(".msg.jarvis:last-of-type .img-bajada progress").count() == 1, "«descarga el creador de imágenes»: barra de avance en el chat")
        pg.locator(".msg.jarvis:has(.img-bajada) .img-bajada button:has-text('Cancelar')").last.click(timeout=5000); pg.wait_for_timeout(800)
        check("Descarga cancelada" in pg.inner_text(".msg.jarvis:has(.img-bajada)") and pg.locator(".msg.jarvis:has(.img-bajada) button:has-text('Reintentar')").count() == 1, "se cancela desde el chat y ofrece reintentar")
        # 6) Ajustes ya no tiene los controles: solo dice dónde está
        pg.click("#btn-ajustes"); pg.wait_for_timeout(1000)
        t = pg.evaluate("document.querySelector('#aj-342').textContent")
        check(pg.evaluate("document.querySelectorAll('#aj-342 select, #aj-342 progress').length") == 0 and "botón 🎨" in t, "en Ajustes solo queda dónde se maneja")
        check(not errs, "sin errores de JavaScript " + str(errs[:3]))
        b.close()
    srv.shutdown()
    print("\nTodo bien (3.43)." if not fails else f"\nFALLÓ: {fails}")
    sys.exit(1 if fails else 0)

if __name__ == "__main__":
    main()
