const test = require("node:test");
const assert = require("node:assert/strict");
const L = require("../www/js/logica30.js");

test("3.45: reconoce «prepárame para hablar con…» y sus variantes", () => {
  assert.deepEqual(L.intencion("prepárame para hablar con Ana Rojas"), { k: "prepara", quien: "Ana Rojas" });
  assert.deepEqual(L.intencion("¿qué quedé con Beto Díaz?"), { k: "prepara", quien: "Beto Díaz" });
  assert.deepEqual(L.intencion("que le debo decir a la mamá de Juan"), { k: "prepara", quien: "la mamá de Juan" });
  assert.deepEqual(L.intencion("arma la reunión con Tía Marta por favor"), { k: "prepara", quien: "Tía Marta" });
});

test("3.45: lo que no es una ficha no se engancha", () => {
  assert.equal(L.intencion("recuérdame hablar con mi tía cada mes"), null);   // lo atiende el recordatorio de contactos
  assert.equal(L.intencion("recuerda hablar con Ana mañana"), null);
  assert.equal(L.intencion("prepárame una presentación de historia"), null);
  assert.equal(L.intencion("¿qué hora es?"), null);
  assert.equal(L.intencion("prepárame para hablar con x"), null);
});

test("3.45: menciona() compara palabras completas, en cualquier orden para nombres de dos o más", () => {
  assert.equal(L.menciona("Llamar a Díaz Beto el lunes", "Beto Díaz"), true);
  assert.equal(L.menciona("Anabel llega tarde", "Ana"), false);
  assert.equal(L.menciona("Ana llega tarde", "Ana"), true);
  assert.equal(L.menciona("cualquier cosa", "Ana"), false);
});

test("3.45: la ficha de un estudiante junta lo que sí lo menciona", () => {
  const hoy = Date.UTC(2026, 11, 10, 12);
  const F = L.ficha({
    nombre: "Ana Rojas", tipo: "estudiante", curso: "6A", promedio: "3,8",
    observador: [{ t: hoy, texto: "Llegó tarde dos veces" }],
    compromisos: [{ t: 1, texto: "Llamar a la mamá de Ana Rojas el viernes", hecho: false }, { t: 2, texto: "Enviar la guía a Beto Díaz", hecho: false }, { t: 3, texto: "Guía de Ana Rojas", hecho: true }],
    memoria: [{ t: 1, texto: "A Ana Rojas le gusta el dibujo" }, { t: 2, texto: "Otra cosa sin relación" }],
    reuniones: [{ t: 1, resumen: "Ana Rojas: acordamos plan de lectura" }, { t: 2, resumen: "Sin mención" }],
    diario: [{ t: 1, texto: "Hoy Ana Rojas participó mucho", curso: "6A" }],
  });
  assert.deepEqual(F.pendientes, ["Llamar a la mamá de Ana Rojas el viernes"]);
  assert.equal(F.vacia, false);
  const txt = L.textoFicha(F);
  assert.match(txt, /### Para hablar con Ana Rojas/);
  assert.match(txt, /Promedio 3,8 en 6A/);
  assert.match(txt, /Llegó tarde dos veces/);
  assert.match(txt, /le gusta el dibujo/);
  assert.doesNotMatch(txt, /sin relación/);
  assert.doesNotMatch(txt, /Enviar la guía a Beto/);     // no es de Ana
  assert.match(txt, /Ya quedó hecho/);
  assert.match(L.hablado(F), /^Tienes 1 pendiente con Ana Rojas: Llamar a la mamá de Ana Rojas el viernes\. Lo último que anotaste: Llegó tarde dos veces$/);
});

test("3.45: contacto sin nada guardado no inventa", () => {
  const F = L.ficha({ nombre: "Tía Marta", tipo: "contacto", contacto: { ultimo: 0 }, observador: [], compromisos: [], diario: [], memoria: [], reuniones: [] });
  assert.equal(F.vacia, false);                       // el contacto en sí cuenta como dato
  const vacia = L.ficha({ nombre: "Nadie", tipo: "mencion", observador: [], compromisos: [], diario: [], memoria: [], reuniones: [] });
  assert.equal(vacia.vacia, true);
  assert.match(L.textoFicha(vacia), /No tengo nada guardado sobre \*\*Nadie\*\*/);
});
