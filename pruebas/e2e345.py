"""Prueba de punta a punta de la 3.45 (memoria conectada): «prepárame para hablar con X» une observaciones, compromisos
y contactos que ya existen, sin llamar a la nube y sin que el nombre salga del celular."""
import os, sys, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import e2e
from playwright.sync_api import sync_playwright

AHORA = None  # se fija en main
def semilla():
    import time
    ahora = int(time.time() * 1000)
    datos = {
        "ajustes": {"proveedor": "gemini", "claves": {}, "seguir": False, "voz": False, "v316": 1, "vozJarvis316": 1, "bienvenida": True,
                    "buscarAuto": False, "v337": 1, "v3371": 1, "estilo": {"estilo": "jarvis"}},
        "cursos": [{"id": "c1", "nombre": "6A", "estudiantes": ["Ana Rojas", "Beto Díaz"], "notas": {"actividades": [], "valores": {}}}],
        "observador": {"Ana Rojas": [{"t": ahora - 3 * 864e5, "texto": "Llegó tarde dos veces esta semana", "curso": "6A"}]},
        "compromisos": [
            {"id": "k1", "t": ahora - 864e5, "texto": "Llamar a la mamá de Ana Rojas el viernes", "hecho": False},
            {"id": "k2", "t": ahora - 864e5, "texto": "Llamar a Tía Marta el viernes", "hecho": False},
            {"id": "k3", "t": ahora - 864e5, "texto": "Enviar la guía a Beto Díaz", "hecho": False},
        ],
        "memoria": [{"id": "m1", "t": ahora, "texto": "A Ana Rojas le gusta el dibujo", "auto": True}],
        "seguirContacto": [{"nombre": "Tía Marta", "dias": 30, "desde": ahora - 60 * 864e5, "ultimo": ahora - 5 * 864e5}],
    }
    return ("if (!sessionStorage.getItem('sembrado345')) { sessionStorage.setItem('sembrado345', '1'); "
            "localStorage.setItem('jarvis.android.v1', JSON.stringify(" + json.dumps(datos, ensure_ascii=False) + ")); }")

def main():
    srv = e2e.serve(); base = f"http://127.0.0.1:{srv.server_address[1]}/index.html"
    fails = []
    def check(c, w):
        print(("✓ " if c else "✗ ") + w)
        if not c: fails.append(w)
    urls = []
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--no-sandbox"])
        ctx = b.new_context(viewport={"width": 390, "height": 840}, is_mobile=True, has_touch=True, locale="es-CO")
        ctx.add_init_script(e2e.FAKE_VOICE)
        ctx.add_init_script(semilla())
        pg = ctx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.on("request", lambda r: urls.append(r.url))
        pg.goto(base); pg.wait_for_timeout(3000)
        say = lambda t, w=1500: (pg.fill("#in-texto", t), pg.press("#in-texto", "Enter"), pg.wait_for_timeout(w))
        last = lambda: pg.inner_text(".msg.jarvis:last-of-type")

        say("prepárame para hablar con Ana Rojas")
        t = last()
        check("Para hablar con Ana Rojas" in t, "«prepárame para hablar con Ana Rojas» abre su ficha")
        check("Llamar a la mamá de Ana Rojas el viernes" in t, "muestra lo pendiente con ella")
        check("Llegó tarde dos veces" in t and "le gusta el dibujo" in t, "junta observaciones y memoria")
        check("Enviar la guía a Beto Díaz" not in t, "no mezcla pendientes de otra persona")

        say("¿qué quedé con Tía Marta?")
        t = last()
        check("Para hablar con Tía Marta" in t and "Llamar a Tía Marta el viernes" in t, "«¿qué quedé con Tía Marta?» funciona con un contacto")
        check("Hace 5 días" in t, "dice hace cuánto no hablan")

        say("prepárame para hablar con Juan Pérez")
        check("No tengo nada guardado sobre" in last(), "sin datos, lo dice y no inventa")

        say("prepárame una presentación de historia")
        check("Para hablar con" not in last(), "una petición que no es una ficha no se engancha")

        check(not any("Rojas" in u or "Marta" in u for u in urls if not u.startswith(base.split("index")[0])), "los nombres no salen del celular")
        check(not errs, "sin errores de JavaScript " + str(errs[:3]))
        b.close()
    srv.shutdown()
    print("\nTodo bien (3.45)." if not fails else f"\nFALLÓ: {fails}")
    sys.exit(1 if fails else 0)

if __name__ == "__main__":
    main()
