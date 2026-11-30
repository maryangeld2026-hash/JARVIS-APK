// Pruebas de la lógica 3.32 (cadena de respaldo de la IA)
const test = require("node:test");
const assert = require("node:assert/strict");
const L = require("../www/js/logica21.js");
const L0 = require("../www/js/logica.js");

test("respaldos en orden", () => {
  assert.deepEqual(L.respaldos({ proveedor: "gemini", respaldo: "groq", respaldo2: "openrouter" }), ["groq", "openrouter"]);
  assert.deepEqual(L.respaldos({ proveedor: "gemini", respaldo: "gemini", respaldo2: "groq" }), ["groq"]);
  assert.deepEqual(L.ponerRespaldo({ proveedor: "gemini", respaldo: "deepseek" }, "groq"), { respaldo: "groq", respaldo2: "deepseek", respaldo3: "" });
  assert.deepEqual(L.ponerRespaldo({ proveedor: "gemini", respaldo: "local" }, "groq"), { respaldo: "groq", respaldo2: "", respaldo3: "" });
  assert.deepEqual(L.ponerRespaldo({ proveedor: "gemini", respaldo: "groq" }, "openrouter", 2), { respaldo: "groq", respaldo2: "openrouter", respaldo3: "" });
  const c = L.cadena({ proveedor: "gemini", respaldo: "groq", respaldo2: "openrouter" }, { gemini: "Gemini", groq: "Groq", openrouter: "OpenRouter", local: "IA del celular" }, true);
  assert.deepEqual(c.map((x) => x.prov + ":" + x.papel), ["gemini:principal", "groq:respaldo 1", "openrouter:respaldo 2", "local:sin internet"]);
  const t = L.cadenaTexto({ proveedor: "gemini", respaldo: "groq" }, { gemini: "Gemini", groq: "Groq", local: "IA del celular" }, { gemini: "falla", groq: "ok" }, false);
  assert.match(t, /1\. ⚠️ \*\*Gemini\*\*[\s\S]*2\. ✅ \*\*Groq\*\*/);
  assert.match(t, /descarga la IA del celular/);
});

test("tres respaldos y Numes", () => {
  assert.deepEqual(L.ponerRespaldo({ proveedor: "gemini", respaldo: "groq", respaldo2: "openrouter" }, "numes", 3), { respaldo: "groq", respaldo2: "openrouter", respaldo3: "numes" });
  assert.deepEqual(L.respaldos({ proveedor: "gemini", respaldo: "groq", respaldo2: "openrouter", respaldo3: "numes" }), ["groq", "openrouter", "numes"]);
  assert.deepEqual(L.respaldoIntent("usa Numes de tercer respaldo"), { rs: "poner", prov: "numes", pos: 3 });
  assert.ok(L.GRATIS.some((g) => g.prov === "numes"));
  assert.equal(L0.pickModel("numes", ["moonshotai/kimi-k3.1-pro", "z-ai/glm-5.3:free", "z-ai/glm-5.3-flash:free", "qwen/qwen3.8-27b:free"]), "z-ai/glm-5.3-flash:free");
  const r = L0.chatRequest("numes", { key: "k", model: "z-ai/glm-5.3-flash:free", system: "s", messages: [{ role: "user", content: "hola" }], stream: true });
  assert.equal(r.url, "https://api.numes.ai/api/v1/chat/completions");
  assert.equal(r.body.stream, false); assert.deepEqual(r.body.provider, { max_price: { prompt: 0, completion: 0 } });
  assert.equal(r.headers.Authorization, "Bearer k");
});

test("órdenes por voz", () => {
  assert.deepEqual(L.respaldoIntent("usa Groq de respaldo"), { rs: "poner", prov: "groq", pos: 1 });
  assert.deepEqual(L.respaldoIntent("pon OpenRouter de segundo respaldo"), { rs: "poner", prov: "openrouter", pos: 2 });
  assert.deepEqual(L.respaldoIntent("¿cuál es mi respaldo?"), { rs: "ver" });
  assert.deepEqual(L.respaldoIntent("¿qué pasa si Gemini falla?"), { rs: "ver" });
  assert.deepEqual(L.respaldoIntent("prueba el respaldo"), { rs: "probar" });
  assert.equal(L.respaldoIntent("usa groq"), null);
});

test("versión corta para los gratis y errores que pasan al siguiente", () => {
  const o = L.compactar({ system: "x".repeat(9000), messages: Array.from({ length: 10 }, (_, i) => ({ role: "user", content: "m" + i + "y".repeat(3000) })), maxTokens: 4000 });
  assert.equal(o.system.length, 5000); assert.equal(o.messages.length, 6); assert.equal(o.messages[5].content.length, 1500); assert.equal(o.maxTokens, 1200);
  assert.ok(L.corto("groq", "openai/gpt-oss-120b") && L.corto("openrouter", "google/gemma-4-31b-it:free") && !L.corto("openrouter", "openai/gpt-5-mini") && !L.corto("gemini", "x"));
  assert.ok(L.pasaAlSiguiente(413) && L.pasaAlSiguiente(503) && L.pasaAlSiguiente(402) && !L.pasaAlSiguiente(400));
});

test("los modelos que escoge Jarvis en los gratis", () => {
  assert.equal(L0.pickModel("groq", ["llama-3.1-8b-instant", "openai/gpt-oss-120b", "qwen/qwen3.8-27b", "whisper-large-v3"]), "openai/gpt-oss-120b");
  assert.equal(L0.pickModel("groq", ["qwen/qwen3.8-27b", "llama-3.1-8b-instant"]), "qwen/qwen3.8-27b");
  assert.equal(L0.pickModel("openrouter", ["openai/gpt-5-mini", "google/gemma-4-31b-it:free", "meta-llama/llama-4-scout:free"]), "google/gemma-4-31b-it:free");
  assert.equal(L0.pickModel("openrouter", ["openai/gpt-5-mini", "nvidia/nemotron-3-ultra:free"]), "nvidia/nemotron-3-ultra:free");
});

test("SenseNova de respaldo (3.37.2)", () => {
  const LL = require("../www/js/logica.js");
  assert.ok(L.GRATIS.some((g) => g.prov === "sensenova" && /platform\.sensenova\.ai/.test(g.clave)));
  assert.deepEqual(L.respaldoIntent("usa sensenova de respaldo"), { rs: "poner", prov: "sensenova", pos: 1 });
  const r = LL.chatRequest("sensenova", { key: "k", model: "sensenova-6.8-flash", system: "s", messages: [{ role: "user", content: "hola" }], json: true });
  assert.equal(r.url, "https://token.sensenova.ai/v1/chat/completions");
  assert.equal(r.body.stream, false); assert.equal(r.body.response_format, undefined);
  assert.deepEqual(LL.pickModels("sensenova", ["sensenova-6.8-flash-lite", "sensenova-6.8-flash", "sensenova-u1.5-fast"]), ["sensenova-6.8-flash", "sensenova-6.8-flash-lite"]);
});

test("3.41: Z.ai (GLM) gratis de respaldo y para ver fotos", () => {
  const LL = L0;
  assert.ok(L.GRATIS.some((g) => g.prov === "zai" && /z\.ai\/manage-apikey/.test(g.clave)));
  for (const f of ["usa z.ai de respaldo", "usa zai de respaldo", "pon GLM de segundo respaldo", "usa zhipu de respaldo"])
    assert.equal(L.respaldoIntent(f).prov, "zai", f);
  assert.equal(L.respaldoIntent("pon GLM de segundo respaldo").pos, 2);
  const r = LL.chatRequest("zai", { key: "k", model: "glm-4.7-flash", system: "s", messages: [{ role: "user", content: "hola" }], json: true, temperature: 0.6 });
  assert.equal(r.url, "https://api.z.ai/api/paas/v4/chat/completions");
  assert.equal(r.headers.Authorization, "Bearer k");
  assert.equal(r.body.stream, false); assert.deepEqual(r.body.thinking, { type: "disabled" }); assert.deepEqual(r.body.response_format, { type: "json_object" });
  assert.equal(r.rapido, true);
  // nunca un modelo de pago
  assert.equal(LL.chatRequest("zai", { key: "k", model: "glm-5.3", messages: [{ role: "user", content: "x" }] }).body.model, "glm-4.7-flash");
  // con foto: GLM-4.6V-Flash, imagen en base64
  const v = LL.chatRequest("zai", { key: "k", model: "glm-4.7-flash", messages: [{ role: "user", content: "¿qué ves?", image: { mime: "image/jpeg", data: "AAA" } }], json: true, temperature: 1.4 });
  assert.equal(v.body.model, "glm-4.6v-flash"); assert.equal(v.body.response_format, undefined); assert.equal(v.body.temperature, 1);
  assert.equal(v.body.messages[0].content[1].image_url.url, "data:image/jpeg;base64,AAA");
  assert.equal(LL.chatRequest("zai", { key: "k", model: "glm-4.7-flash", fast: false, messages: [{ role: "user", content: "x" }] }).body.thinking, undefined);
});
