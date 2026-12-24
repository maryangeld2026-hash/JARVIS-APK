/* Jarvis para Android 3.45 · memoria conectada: «prepárame para hablar con X» une, en el celular y sin IA en la nube,
   las observaciones, compromisos, diario, memoria, reuniones y notas que ya existen de esa persona (estudiante, contacto o mención).
   Se engancha a window.JX como los demás módulos. */
(function () {
  "use strict";
  const X = window.JX;
  if (!X) return;
  const L = window.JL30, L2 = window.JL2;
  let A = null, D = null;
  const base = { init: X.init, intent: X.intent, run: X.run };
  const R = (t, cls, sp) => A.reply(t, cls || "tool", sp);
  const lista = (v) => (Array.isArray(v) ? v : []);

  function ficha(quien) {
    const obs = D.observador || {};
    const est = L2 && L2.findStudent ? L2.findStudent(lista(D.cursos), quien) : null;
    if (est) {
      const prom = L2.average(est.curso.notas, est.nombre);
      return L.ficha({ nombre: est.nombre, tipo: "estudiante", curso: est.curso.nombre, promedio: L2.fmtNota(prom),
        observador: obs[est.nombre] || [], compromisos: lista(D.compromisos), diario: lista(D.diario), memoria: lista(D.memoria), reuniones: lista(D.reuniones) });
    }
    const c = lista(D.seguirContacto).find((x) => L.menciona(x.nombre, quien));
    if (c) {
      return L.ficha({ nombre: c.nombre, tipo: "contacto", contacto: { ultimo: c.ultimo || c.desde || 0, dias: c.dias },
        observador: [], compromisos: lista(D.compromisos), diario: lista(D.diario), memoria: lista(D.memoria), reuniones: lista(D.reuniones) });
    }
    // Ni estudiante ni contacto: se buscan menciones en todo lo guardado.
    const nombre = quien;
    const todasObs = Object.keys(obs).filter((k) => L.menciona(k, nombre)).flatMap((k) => obs[k] || []);
    return L.ficha({ nombre, tipo: "mencion", observador: todasObs, compromisos: lista(D.compromisos), diario: lista(D.diario),
      memoria: lista(D.memoria), reuniones: lista(D.reuniones) });
  }

  X.intent = function (text) {
    const raw = String(text || "");
    if (raw.length <= 200) { const s = L.intencion(raw); if (s) return { i345: s.k, quien: s.quien }; }
    return base.intent(text);
  };
  X.run = async function (it, text) {
    if (!it.i345) return base.run(it, text);
    const F = ficha(it.quien);
    return R(L.textoFicha(F), "tool", L.hablado(F));
  };
  X.init = function (api) {
    A = api; D = api.D;
    try { base.init(api); } catch (e) { console.error("init memoria", e); }
    const C = window.JL11 && window.JL11.CATALOGO;
    if (C && !C.some((x) => /Memoria conectada/.test(x[0]))) C.unshift(["🧠 Memoria conectada", ["Prepárame para hablar con la mamá de Juan", "¿Qué quedé con Beto Díaz?"]]);
  };
  X._a345 = { ficha };
})();
