/* Jarvis para Android 3.45 · memoria conectada (lógica pura, se prueba con node).
   «prepárame para hablar con X» une, en el celular y sin llamar a la IA, lo que ya se sabe de una persona:
   observaciones, compromisos, diario, memoria, reuniones y notas (si es estudiante). Los nombres nunca salen del celular. */
(function (root) {
  "use strict";
  const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[¿?¡!.,;:«»"“”]/g, " ").replace(/\s+/g, " ").trim();
  const limpia = (s) => String(s || "").replace(/[¿?¡!.,;:«»"“”]/g, " ").replace(/\s+/g, " ").trim();

  /* Patrones sin tildes: ac() deja que «prepárame» o «qué» también casen. */
  const ACC = { a: "aá", e: "eé", i: "ií", o: "oó", u: "uúü" };
  const ac = (src) => src.replace(/[aeiou]/g, (c) => "[" + ACC[c] + "]");
  const PATRONES = [
    /^(?:prepara(?:me)?|arma(?:me)?|dame lo que tengo) (?:para |de )?(?:hablar|la reunion|la conversacion|reunirme|conversar|la cita|la llamada) con (.{2,80})$/i,
    /^que (?:hablamos|quede|quedo|quedamos|queda|le quede|me quede|quede pendiente) con (.{2,80})$/i,
    /^que (?:le )?(?:debo|tengo que) (?:decir|hablar|contarle) a (.{2,80})$/i,
  ];
  /** «prepárame para hablar con Ana Rojas» → {k: "prepara", quien}; si no es esto, null. */
  const PAT = PATRONES.map((p) => new RegExp(ac(p.source), "i"));
  function intencion(raw) {
    const t = limpia(raw);
    if (t.length < 12 || t.length > 200) return null;
    for (const p of PAT) { const m = t.match(p); if (m) { const quien = m[1].replace(/\s+(?:por favor|porfa)$/i, "").trim(); return quien.length >= 2 ? { k: "prepara", quien } : null; } }
    return null;
  }

  /** ¿El texto menciona a la persona? Compara palabras completas, sin tildes ni mayúsculas. */
  function menciona(texto, nombre) {
    const t = " " + norm(texto) + " ";
    const partes = norm(nombre).split(" ").filter((p) => p.length >= 3);
    if (partes.length >= 2) return partes.every((p) => t.includes(" " + p + " "));   // «Díaz Beto» = «Beto Díaz»
    return partes.length === 1 && t.includes(" " + partes[0] + " ");
  }

  const fecha = (ms) => { const d = new Date(ms); return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`; };
  const ultimos = (lista, n) => (lista || []).slice().sort((a, b) => (b.t || 0) - (a.t || 0)).slice(0, n);

  /**
   * Une lo que se sabe de una persona.
   * f = { nombre, tipo: "estudiante"|"contacto"|"mencion", curso?, promedio?, observador?: [{t,texto}],
   *       compromisos?: [{t,texto,hecho}], diario?: [{t,texto,curso}], memoria?: [{t,texto}],
   *       reuniones?: [{t,resumen}], contacto?: {ultimo, dias} }
   * Devuelve secciones con lo que realmente menciona a la persona (los datos ya vienen filtrados por su nombre cuando corresponde).
   */
  function ficha(f) {
    const secciones = [];
    const pendientes = (f.compromisos || []).filter((c) => !c.hecho && menciona(c.texto, f.nombre));
    const hechos = (f.compromisos || []).filter((c) => c.hecho && menciona(c.texto, f.nombre));
    if (f.tipo === "estudiante" && f.promedio != null) secciones.push({ titulo: "Notas", items: [`Promedio ${f.promedio}${f.curso ? " en " + f.curso : ""}`] });
    if (f.tipo === "contacto" && f.contacto) {
      const dias = Math.round((Date.now() - (f.contacto.ultimo || Date.now())) / 864e5);
      secciones.push({ titulo: "Contacto", items: [f.contacto.ultimo ? `Hace ${dias} días que no hablan` : "Aún no tienes un contacto registrado"] });
    }
    const obs = ultimos(f.observador, 5);
    if (obs.length) secciones.push({ titulo: "Observaciones", items: obs.map((x) => `${fecha(x.t)}: ${x.texto}`) });
    const dia = ultimos((f.diario || []).filter((x) => menciona(x.texto, f.nombre)), 3);
    if (dia.length) secciones.push({ titulo: "Diario", items: dia.map((x) => `${fecha(x.t)}${x.curso ? " · " + x.curso : ""}: ${x.texto}`) });
    const mem = ultimos((f.memoria || []).filter((x) => menciona(x.texto, f.nombre)), 3);
    if (mem.length) secciones.push({ titulo: "Lo que recuerdo", items: mem.map((x) => x.texto) });
    const reu = ultimos((f.reuniones || []).filter((x) => x.resumen && menciona(x.resumen, f.nombre)), 2);
    if (reu.length) secciones.push({ titulo: "Reuniones", items: reu.map((x) => `${fecha(x.t)}: ${String(x.resumen).slice(0, 200)}`) });
    if (hechos.length) secciones.push({ titulo: "Ya quedó hecho", items: hechos.slice(0, 3).map((c) => c.texto) });
    return { nombre: f.nombre, tipo: f.tipo, pendientes: pendientes.map((c) => c.texto), secciones, vacia: !secciones.length && !pendientes.length };
  }

  function textoFicha(F) {
    if (F.vacia) return `No tengo nada guardado sobre **${F.nombre}** todavía. Cuando me cuentes algo de esa persona, lo recuerdo.`;
    const partes = [`### Para hablar con ${F.nombre}`];
    if (F.pendientes.length) partes.push(`**Pendiente:**\n` + F.pendientes.map((p) => `- ${p}`).join("\n"));
    for (const s of F.secciones) partes.push(`**${s.titulo}:**\n` + s.items.map((i) => `- ${i}`).join("\n"));
    return partes.join("\n\n");
  }
  function hablado(F) {
    if (F.vacia) return `No tengo nada guardado sobre ${F.nombre}.`;
    const p = F.pendientes.length ? `Tienes ${F.pendientes.length} pendiente${F.pendientes.length > 1 ? "s" : ""} con ${F.nombre}: ${F.pendientes[0]}.` : `No tienes pendientes con ${F.nombre}.`;
    const o = (F.secciones.find((s) => s.titulo === "Observaciones") || {}).items;
    return o && o.length ? `${p} Lo último que anotaste: ${o[0].replace(/^\d{2}\/\d{2}: /, "")}` : p;
  }

  const API = { intencion, menciona, ficha, textoFicha, hablado, fecha };
  if (typeof module === "object" && module.exports) module.exports = API;
  root.JL30 = API;
})(typeof window !== "undefined" ? window : globalThis);
