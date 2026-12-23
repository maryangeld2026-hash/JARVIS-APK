/* Jarvis para Android 3.44 · saber más (de las habilidades de ITACHI):
   «busca en Wikipedia la fotosíntesis» → el resumen con su fuente y el enlace al artículo;
   «busca repositorios de tetris en GitHub» → los más populares, por estrellas.
   Son consultas públicas, sin claves. No busca nombres de estudiantes. Se engancha a window.JX como los demás módulos. */
(function () {
  "use strict";
  const X = window.JX;
  if (!X) return;
  const L = window.JL29;
  let A = null, D = null;
  const base = { init: X.init, intent: X.intent, run: X.run };
  const R = (t, cls, sp) => A.reply(t, cls || "tool", sp);

  /** Una sola consulta con tiempo límite. Devuelve {json} o {status}. */
  async function pedir(url) {
    const ctl = new AbortController(), tiempo = setTimeout(() => ctl.abort(), 8000);
    try {
      const r = await fetch(url, { signal: ctl.signal, headers: { Accept: "application/json" } });
      if (!r.ok) return { status: r.status };
      return { json: await r.json() };
    } finally { clearTimeout(tiempo); }
  }

  async function wiki(tema) {
    const intentos = [tema];
    const sin = L.sinArticulo(tema);
    if (sin !== tema && sin.length >= 2) intentos.push(sin);
    let caidas = 0;
    for (const lang of ["es", "en"]) for (const t of intentos) {
      let r;
      try { r = await pedir(L.wikiUrl(t, lang)); } catch (e) { caidas++; continue; }   // un idioma caído no cancela el otro
      const w = L.parseWiki(r.json);
      if (w && w.ambigua) return R(`«${tema}» tiene varios significados en Wikipedia (${w.titulo}). Dilo más preciso, por ejemplo con el año o el lugar.`);
      if (w) return R(L.textoWiki(w, lang), "tool", L.hablado(w));
    }
    if (caidas === 2 * intentos.length) throw new Error("sin conexión a Wikipedia");
    return R(`No encontré un artículo de Wikipedia sobre «${tema}». Prueba con otra forma de decirlo.`);
  }

  async function github(tema) {
    const r = await pedir(L.githubUrl(tema));
    if (r.status === 403 || r.status === 429) return R("GitHub me limitó las consultas por un rato. Intenta más tarde.", "err");
    const lista = L.parseRepos(r.json);
    if (!lista.length) return R(`No encontré repositorios públicos sobre «${tema}».`);
    return R(L.textoRepos(lista, tema), "tool", L.hablarRepos(lista));
  }

  X.intent = function (text) {
    const raw = String(text || "");
    if (raw.length <= 200) { const s = L.saberIntent(raw); if (s) return { i344: s.k, tema: s.tema }; }
    return base.intent(text);
  };
  X.run = async function (it, text) {
    if (!it.i344) return base.run(it, text);
    if (!navigator.onLine) return R("Para eso necesito internet. Cuando tengas conexión lo busco.", "err");
    if (L.esNombreDeEstudiante(it.tema, (D && D.cursos) || [])) return R("Ese nombre parece el de un estudiante, y no busco nombres de estudiantes en internet. Dime el tema sin el nombre.", "err");
    try { return it.i344 === "wiki" ? await wiki(it.tema) : await github(it.tema); }
    catch (e) { return R("No pude consultarlo ahora: " + (e && e.name === "AbortError" ? "la conexión tardó demasiado" : "revisa tu conexión") + ".", "err"); }
  };
  X.init = function (api) {
    A = api; D = api.D;
    try { base.init(api); } catch (e) { console.error("init saber", e); }
    const C = window.JL11 && window.JL11.CATALOGO;
    if (C && !C.some((x) => /Wikipedia y GitHub/.test(x[0]))) C.unshift(["📚 Wikipedia y GitHub", ["Busca en Wikipedia la fotosíntesis", "Busca en Wikipedia Cartagena", "Busca repositorios de tetris en GitHub"]]);
  };
  X._a344 = { wiki, github };
})();
