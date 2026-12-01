const test = require("node:test");
const assert = require("node:assert/strict");
const L = require("../www/js/logica28.js");

test("3.42: el modelo y los tamaños", () => {
  assert.match(L.MODELO.url, /^https:\/\/huggingface\.co\/Lykon\/DreamShaper\/resolve\/main\/DreamShaper8_LCM\.safetensors$/);
  assert.equal(L.pasosDe("rapida"), 4); assert.equal(L.pasosDe("detallada"), 8); assert.equal(L.pasosDe("x"), 4);
  for (const f of ["cuadrada", "vertical", "horizontal"]) { const [w, h] = L.tamDe(f); assert.equal(w % 64, 0); assert.equal(h % 64, 0); assert.ok(w * h <= 512 * 512); }
  assert.deepEqual(L.tamDe("vertical"), [384, 640]); assert.deepEqual(L.tamDe("?"), [512, 512]);
});

test("3.42: en qué orden se prueba", () => {
  assert.deepEqual(L.orden({ modo: "respaldo", listo: true, online: true }), ["gemini", "sense", "pollinations", "celular"]);
  assert.deepEqual(L.orden({ modo: "respaldo", listo: true, online: false }), ["celular"]);
  assert.deepEqual(L.orden({ modo: "siempre", listo: true, online: true }), ["celular"]);
  assert.deepEqual(L.orden({ modo: "siempre", listo: false, online: true }), ["gemini", "sense", "pollinations"]);   // sin modelo: la nube
  assert.deepEqual(L.orden({ modo: "nunca", listo: true, online: true }), ["gemini", "sense", "pollinations"]);
  assert.deepEqual(L.orden({ modo: "respaldo", listo: false, online: false }), []);
});

test("3.42: «en mi celular», «sin internet»", () => {
  assert.deepEqual(L.localDe("un gato astronauta en mi celular"), { desc: "un gato astronauta", local: true });
  assert.deepEqual(L.localDe("un perro, sin internet"), { desc: "un perro", local: true });
  assert.deepEqual(L.localDe("un paisaje en privado, vertical"), { desc: "un paisaje vertical", local: true });
  assert.deepEqual(L.localDe("un celular rojo"), { desc: "un celular rojo", local: false });
});

test("3.42: inglés y la instrucción", () => {
  assert.equal(L.enIngles("a red apple on a wooden table"), true);
  assert.equal(L.enIngles("un gato astronauta flotando sobre Bogotá"), false);
  assert.equal(L.enIngles("perro con gafas de sol"), false);
  assert.equal(L.promptLocal("a cat astronaut.", L.ESTILO_EN.caricatura), "a cat astronaut, cartoon illustration, vivid colors, clean lines, high quality, detailed");
  assert.ok(L.promptLocal("x".repeat(600)).length <= 380);
  for (const k of ["realista", "caricatura", "acuarela", "anime", "3d", "logo", "cine", "oleo", "pixel", "comic", "minimalista", "sticker", "producto"]) assert.ok(L.ESTILO_EN[k], k);
});

test("3.42: avance, estado e intención", () => {
  assert.match(L.avanceTexto({ fase: "cargando" }), /Abriendo/);
  assert.equal(L.avanceTexto({ fase: "pintando", paso: 3, pasos: 6 }), "🎨 Pintando en tu celular: paso 3 de 6…");
  assert.match(L.estadoTexto({ procesador: true, modelo: false, ramMb: 11800, libreMb: 200000 }), /^Sin descargar\. Ocupa unos 2,1 GB/);
  assert.doesNotMatch(L.estadoTexto({ procesador: true, modelo: false, ramMb: 11800 }), /RAM/);
  assert.match(L.estadoTexto({ procesador: true, modelo: false, ramMb: 3800 }), /4 GB de RAM/);
  assert.match(L.estadoTexto({ procesador: true, modelo: true, mb: 2100 }), /^✅ Listo/);
  assert.match(L.estadoTexto({ procesador: false }), /procesador/);
  assert.equal(L.estudioIntent("dibújame un gato"), null);
});

test("3.43: el creador de imágenes se maneja hablando", () => {
  const E = L.estudioIntent;
  for (const f of ["descarga el creador de imágenes", "baja el modelo de imágenes sin internet", "Jarvis, instala el generador de imágenes", "descárgame el creador de imágenes del celular"]) assert.deepEqual(E(f), { ie: "descargar" }, f);
  assert.deepEqual(E("cancela la descarga del creador de imágenes"), { ie: "cancelar" });
  assert.deepEqual(E("prueba el creador de imágenes"), { ie: "probar" });
  assert.deepEqual(E("borra el creador de imágenes"), { ie: "borrar" });
  for (const f of ["¿cómo está el creador de imágenes?", "quiero crear imágenes sin internet", "¿puedes crear imágenes sin internet?"]) assert.deepEqual(E(f), { ie: "estado" }, f);
  for (const f of ["crea las imágenes en mi celular", "haz las imágenes siempre en el celular", "usa mi celular para las imágenes", "imágenes siempre en mi celular"]) assert.deepEqual(E(f), { ie: "modo", modo: "siempre" }, f);
  for (const f of ["crea las imágenes en la nube", "usa la nube para las imágenes", "no uses el celular para las imágenes"]) assert.deepEqual(E(f), { ie: "modo", modo: "nunca" }, f);
  assert.deepEqual(E("imágenes en automático"), { ie: "modo", modo: "respaldo" });
  assert.deepEqual(E("calidad de las imágenes detallada"), { ie: "calidad", calidad: "detallada" });
  assert.deepEqual(E("pon la calidad rápida"), { ie: "calidad", calidad: "rapida" });
  assert.deepEqual(E("imágenes más detalladas"), { ie: "calidad", calidad: "detallada" });
  assert.deepEqual(E("abre el estudio de imágenes"), { ie: "estudio" });
  for (const f of ["dibújame un gato en mi celular", "crea una imagen de un perro", "haz un video", "pon la calidad del video alta"]) assert.equal(E(f), null, f);
  assert.equal(L.dondeDe("siempre"), "celular"); assert.equal(L.dondeDe(undefined), "auto"); assert.equal(L.dondeDe("nunca"), "nube");
  assert.equal(L.insignia({ bajando: true, p: 45 }), "45%"); assert.equal(L.insignia({ pintando: true, paso: 3, pasos: 4 }), "3/4"); assert.equal(L.insignia({}), "");
});
