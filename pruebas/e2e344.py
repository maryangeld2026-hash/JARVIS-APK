"""Prueba de punta a punta de la 3.44 (habilidades de ITACHI, «saber más»): «busca en Wikipedia…» responde con el resumen,
su fuente y el enlace; «busca repositorios de… en GitHub» lista los más populares por estrellas; «el ADN» prueba también sin
el artículo; un nombre de estudiante no sale de la app. Las consultas se simulan con rutas de red (sin internet)."""
import os, sys, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import e2e
from playwright.sync_api import sync_playwright

SEMILLA = """if (!sessionStorage.getItem("sembrado344")) { sessionStorage.setItem("sembrado344", "1"); localStorage.setItem("jarvis.android.v1", JSON.stringify({ ajustes: { proveedor: "gemini", claves: {}, seguir: false, voz: false, v316: 1, vozJarvis316: 1, bienvenida: true, buscarAuto: false, v337: 1, v3371: 1, estilo: { estilo: "jarvis" } }, cursos: [{ id: "c1", nombre: "6A", estudiantes: ["Ana Rojas", "Beto Díaz"], notas: { actividades: [], valores: {} } }] })); }"""
CORS = {"Access-Control-Allow-Origin": "*"}
LLAMADAS = []

def wiki(route):
    url = route.request.url
    LLAMADAS.append(url)
    if url.endswith("/Colombia"):
        body = {"title": "Colombia", "extract": "Colombia es un país de América del Sur. Tiene costas en dos océanos. Su capital es Bogotá. Cuarta frase.",
                "content_urls": {"desktop": {"page": "https://es.wikipedia.org/wiki/Colombia"}}}
        return route.fulfill(status=200, content_type="application/json", headers=CORS, body=json.dumps(body))
    if url.endswith("/ADN"):
        body = {"title": "ADN", "extract": "El ADN es una molécula que contiene la información genética.",
                "content_urls": {"desktop": {"page": "https://es.wikipedia.org/wiki/ADN"}}}
        return route.fulfill(status=200, content_type="application/json", headers=CORS, body=json.dumps(body))
    return route.fulfill(status=404, content_type="application/json", headers=CORS, body=json.dumps({"type": "https://mediawiki.org/wiki/HyperSwitch/errors/not_found", "title": "Not found."}))

def github(route):
    LLAMADAS.append(route.request.url)
    body = {"items": [
        {"full_name": "alguien/tetris", "stargazers_count": 12345, "html_url": "https://github.com/alguien/tetris", "description": "Un Tetris en C", "language": "C"},
        {"full_name": "otro/tetris-js", "stargazers_count": 987, "html_url": "https://github.com/otro/tetris-js", "description": None, "language": "JavaScript"},
    ]}
    return route.fulfill(status=200, content_type="application/json", headers=CORS, body=json.dumps(body))

def main():
    srv = e2e.serve(); base = f"http://127.0.0.1:{srv.server_address[1]}/index.html"
    fails = []
    def check(c, w):
        print(("✓ " if c else "✗ ") + w)
        if not c: fails.append(w)
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--no-sandbox"])
        ctx = b.new_context(viewport={"width": 390, "height": 840}, is_mobile=True, has_touch=True, locale="es-CO")
        ctx.add_init_script(e2e.FAKE_VOICE)
        ctx.add_init_script(SEMILLA)   # datos de partida antes de que arranque la app
        ctx.route("https://es.wikipedia.org/**", wiki)
        ctx.route("https://en.wikipedia.org/**", wiki)
        ctx.route("https://api.github.com/**", github)
        pg = ctx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(base); pg.wait_for_timeout(300)
        pg.reload(); pg.wait_for_timeout(3500)
        say = lambda t, w=1500: (pg.fill("#in-texto", t), pg.press("#in-texto", "Enter"), pg.wait_for_timeout(w))
        last = lambda: pg.inner_text(".msg.jarvis:last-of-type")

        # 1) Wikipedia: resumen con fuente y enlace
        say("busca en Wikipedia Colombia")
        t = last()
        check("Colombia es un país de América del Sur" in t and "Fuente: Wikipedia" in t and "https://es.wikipedia.org/wiki/Colombia" in t, "«busca en Wikipedia Colombia» responde con el resumen y su fuente")
        check(pg.evaluate("JD.load().cursos.length") == 1, "los datos de partida tienen el curso con sus estudiantes")
        check("Cuarta frase" not in t, "el resumen se queda en pocas frases")
        check(any("es.wikipedia.org/api/rest_v1/page/summary/Colombia" in u for u in LLAMADAS), "consulta el resumen de Wikipedia en español")

        # 2) plan B: «el ADN» se busca también sin el artículo
        n = len(LLAMADAS)
        say("según Wikipedia, qué es el ADN")
        check("molécula que contiene la información genética" in last() and any(u.endswith("/ADN") for u in LLAMADAS[n:]), "«el ADN» sin resultado se prueba sin el artículo")

        # 3) GitHub: los más populares, con estrellas y enlaces
        say("busca repositorios de tetris en GitHub")
        t = last()
        check("alguien/tetris" in t and "⭐ 12 mil" in t and "otro/tetris-js" in t, "«busca repositorios de tetris en GitHub» lista los más populares")
        check("https://github.com/alguien/tetris" in t, "cada repositorio trae su enlace")
        check(any("api.github.com/search/repositories?q=tetris&sort=stars" in u for u in LLAMADAS), "pide a GitHub los más estrellados")

        # 4) nombre de estudiante: no sale de la app
        n = len(LLAMADAS)
        say("busca en Wikipedia Ana Rojas")
        check("no busco nombres de estudiantes" in last().lower() and len(LLAMADAS) == n, "un nombre de estudiante no se busca en internet")

        # 5) lo que no es consulta pública sigue por el camino de siempre
        n = len(LLAMADAS)
        say("busca en mis notas la receta de arepas", 1200)
        check(len(LLAMADAS) == n, "«busca en mis notas…» no sale a internet")

        # 6) el menú de ejemplos ofrece la habilidad
        check(pg.evaluate("(window.JL11 && window.JL11.CATALOGO || []).some(x => /Wikipedia y GitHub/.test(x[0]))"), "los ejemplos del menú incluyen «Wikipedia y GitHub»")
        check(not errs, "sin errores de JavaScript " + str(errs[:3]))
        b.close()
    srv.shutdown()
    print("\nTodo bien (3.44)." if not fails else f"\nFALLÓ: {fails}")
    sys.exit(1 if fails else 0)

if __name__ == "__main__":
    main()
