"""Prueba de punta a punta de la 3.41: Z.ai (GLM) gratis — de respaldo para conversar (GLM-4.7-Flash) y para ver fotos (GLM-4.6V-Flash)
cuando Gemini falla, por la vía nativa de Android y sin usar nunca un modelo de pago."""
import os, sys, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import e2e, e2e332 as R
from playwright.sync_api import sync_playwright

ZAI = []
ESTADO = {"gemini": 200, "zai": 200}

def gem(route):
    u = route.request.url
    if "/models?" in u: return route.fulfill(json={"models": [{"name": "models/gemini-3.5-flash", "supportedGenerationMethods": ["generateContent"]}]})
    if ESTADO["gemini"] != 200: return route.fulfill(status=ESTADO["gemini"], json={"error": {"code": ESTADO["gemini"], "message": "The model is overloaded."}})
    if "streamGenerateContent" in u: return route.fulfill(status=200, headers={"content-type": "text/event-stream"}, body=e2e.sse("Respondo con Gemini."))
    return route.fulfill(json={"candidates": [{"content": {"parts": [{"text": "Respondo con Gemini."}]}}]})

def zai(route):
    h = {"access-control-allow-origin": "*", "access-control-allow-headers": "*"}
    if route.request.method == "OPTIONS": return route.fulfill(status=204, headers=h)
    if not route.request.url.endswith("/chat/completions"): return route.fulfill(status=404, json={"error": {"message": "not found"}}, headers=h)
    body = json.loads(route.request.post_data or "{}"); ZAI.append(body)
    if ESTADO["zai"] != 200: return route.fulfill(status=ESTADO["zai"], json={"error": {"code": "1302", "message": "rate limit"}}, headers=h)
    foto = any(isinstance(m.get("content"), list) for m in body.get("messages", []))
    return route.fulfill(json={"choices": [{"message": {"content": "En la foto veo un gato, según GLM." if foto else "Te respondo con Z.ai."}}]}, headers=h)

def main():
    srv = e2e.serve(); base = f"http://127.0.0.1:{srv.server_address[1]}/index.html"
    fails = []
    def check(c, w):
        print(("✓ " if c else "✗ ") + w)
        if not c: fails.append(w)
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--no-sandbox"])
        ctx = b.new_context(viewport={"width": 390, "height": 840}, is_mobile=True, has_touch=True, locale="es-CO")
        ctx.add_init_script(e2e.FAKE_VOICE); ctx.add_init_script(R.NATIVE)
        ctx.route("https://generativelanguage.googleapis.com/**", gem)
        ctx.route("https://api.z.ai/**", zai)
        pg = ctx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(base); pg.wait_for_timeout(300)
        pg.evaluate("""localStorage.setItem('jarvis.android.v1', JSON.stringify({ ajustes: { proveedor: 'gemini', claves: { gemini: 'AIzaX' }, seguir: false, voz: false, v316: 1, vozJarvis316: 1, bienvenida: true, buscarAuto: false,
          estilo: { estilo: 'jarvis' }, v337: 1, v3371: 1 } }))""")
        pg.reload(); pg.wait_for_timeout(3500)
        say = lambda t, w=1500: (pg.fill("#in-texto", t), pg.press("#in-texto", "Enter"), pg.wait_for_timeout(w))
        last = lambda: pg.evaluate("LASTJ()")
        # 1) sin clave: dice dónde sacarla (y que no la escribas en la conversación)
        say("usa z.ai de respaldo", 1200)
        check("Z.ai" in last() and "clave" in last() and "no la escribas aquí" in last(), "«usa Z.ai de respaldo» sin clave: dice dónde sacarla · " + last()[:70])
        # 2) aparece en Ajustes con su campo de clave
        pg.click("#btn-ajustes"); pg.wait_for_timeout(800)
        txt = pg.evaluate("document.querySelector('#ajustes').textContent")
        check("Z.ai (GLM, de Zhipu)" in txt and "GLM-4.6V-Flash" in txt, "Z.ai aparece en Ajustes › Si la IA principal falla")
        pg.keyboard.press("Escape"); pg.evaluate("document.querySelector('#ajustes') && document.querySelector('#ajustes').classList.remove('open')"); pg.wait_for_timeout(300)
        # 3) con clave y Gemini caída: responde GLM-4.7-Flash, sin «pensar», sin streaming y por la vía nativa
        pg.evaluate("(() => { const a = JD.load().ajustes; a.claves.zai = 'zk-1'; Object.assign(a, JL21.ponerRespaldo(a, 'zai', 1)); JD.save(); })()")
        ESTADO["gemini"] = 503; pg.evaluate("window.__log.length = 0")
        say("¿qué es la luna?", 6000)
        check("con Z.ai" in last(), "Gemini caída: responde Z.ai · " + last()[:60])
        zb = ZAI[-1] if ZAI else {}
        check(zb.get("model") == "glm-4.7-flash" and zb.get("stream") is False and zb.get("thinking") == {"type": "disabled"}, "le pide GLM-4.7-Flash (gratis), sin streaming y sin «pensar» · " + str(zb.get("model")))
        check(any(x.startswith("nativo POST https://api.z.ai/api/paas/v4/chat/completions") for x in pg.evaluate("window.__log")), "Z.ai va por la vía nativa de Android")
        # 4) con cupo agotado en 4.7 pasa a GLM-4.5-Flash (también gratis), nunca a uno de pago
        ESTADO["zai"] = 429; n = len(ZAI)
        say("¿qué es el sol?", 7000)
        modelos = [x.get("model") for x in ZAI[n:]]
        check("glm-4.5-flash" in modelos and all(m in ("glm-4.7-flash", "glm-4.5-flash") for m in modelos), "sin cupo en GLM-4.7-Flash: prueba GLM-4.5-Flash, nunca un modelo de pago · " + str(modelos))
        ESTADO["zai"] = 200
        # 5) fotos: aunque Z.ai NO esté en la cadena, si Gemini falla con una foto la ve GLM-4.6V-Flash; Groq (que no ve fotos) se salta
        pg.evaluate("(() => { const a = JD.load().ajustes; a.claves.groq = 'gsk_1'; a.respaldo = 'groq'; a.respaldo2 = ''; a.respaldo3 = ''; JD.save(); })()")
        n = len(ZAI)
        r = pg.evaluate("""JIA.chat({ system: 'Eres Jarvis.', messages: [{ role: 'user', content: '¿Qué hay en esta foto?', image: { mime: 'image/png', data: 'iVBORw0KGgo=' } }] }).then(t => t, e => 'ERROR ' + e.message)""")
        vb = ZAI[-1] if len(ZAI) > n else {}
        check("veo un gato" in r and vb.get("model") == "glm-4.6v-flash", "Gemini falla con una foto: la ve GLM-4.6V-Flash (gratis) · " + r[:60])
        img = next((c for m in vb.get("messages", []) if isinstance(m.get("content"), list) for c in m["content"] if c.get("type") == "image_url"), {})
        check(img.get("image_url", {}).get("url", "").startswith("data:image/png;base64,") and "response_format" not in vb, "la foto va en base64 (no se sube a ningún otro sitio)")
        check(not any("groq" in x for x in pg.evaluate("window.__log")), "Groq (no ve fotos) se salta con una foto")
        # 6) Gemini bien: la foto la sigue viendo Gemini (Z.ai no se usa)
        ESTADO["gemini"] = 200; n = len(ZAI)
        r = pg.evaluate("""JIA.chat({ system: 'Eres Jarvis.', messages: [{ role: 'user', content: '¿Qué hay?', image: { mime: 'image/png', data: 'iVBORw0KGgo=' } }] }).then(t => t, e => 'ERROR ' + e.message)""")
        check("Gemini" in r and len(ZAI) == n, "con Gemini funcionando, la foto la ve Gemini")
        check(not errs, "sin errores de JavaScript " + str(errs[:3]))
        b.close()
    srv.shutdown()
    print("\nTodo bien (3.41)." if not fails else f"\nFALLÓ: {fails}")
    sys.exit(1 if fails else 0)

if __name__ == "__main__":
    main()
