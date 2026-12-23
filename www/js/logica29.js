/* Jarvis para Android 3.44 · lógica pura (se prueba con node), «saber más» de ITACHI:
   «busca en Wikipedia…» (datos con su fuente) y «busca repositorios de… en GitHub» (los más populares).
   Son consultas públicas y sin claves. Nunca se busca el nombre de un estudiante. */
(function (root) {
  "use strict";
  const ACC = { a: "aá", e: "eé", i: "ií", o: "oó", u: "uúü" };
  /* Las frases se escriben sin tildes; ac() deja que «qué», «según» o «más» también casen. */
  const ac = (src) => src.replace(/[aeiou]/g, (c) => "[" + ACC[c] + "]");
  const re = (src) => new RegExp(ac(src), "i");
  const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[¿?¡!.,;:«»"“”]/g, " ").replace(/\s+/g, " ").trim();
  const limpia = (s) => String(s || "").replace(/[¿?¡!.,;:«»"“”]/g, " ").replace(/\s+/g, " ").trim();   // conserva mayúsculas: el tema va tal cual
  const cola = (s) => s.replace(/\s+(?:por favor|porfa|porfis|por fa)$/i, "").trim();

  const WIKI = [
    re("^(?:busca|buscame|consulta|revisa|mira) en wikipedia (?:(?:sobre|acerca de|del|de|lo de|la|el) )?(.{2,120})$"),
    re("^que dice wikipedia (?:(?:de|sobre|del|acerca de) )?(.{2,120})$"),
    re("^segun wikipedia (?:(?:que es|quien es|quien fue) )?(.{2,120})$"),
    re("^wikipedia:? (.{2,120})$"),
    re("^(?:dame|dime|cuentame) (?:datos|informacion) (?:de|sobre) (.{2,120}) en wikipedia$"),
  ];
  const GITHUB = [
    re("^(?:busca|buscame|mira|muestra|dame|lista) (?:en )?(?:repositorios|proyectos|repos) (?:de|sobre|para) (.{2,120}?) en github$"),
    re("^(?:busca|buscame|mira) en github (?:(?:repositorios|proyectos|repos) )?(?:(?:de|sobre|para) )?(.{2,120})$"),
    re("^(?:cuales|los|las)? ?(?:repositorios|proyectos) mas populares (?:de|sobre|para) (.{2,120}?) (?:en )?github$"),
    re("^(?:repositorios|proyectos|repos) (?:de|sobre|para) (.{2,120}?) en github$"),
  ];

  /** «busca en Wikipedia la fotosíntesis» → {k: "wiki", tema}; «busca repositorios de tetris en GitHub» → {k: "github", tema}; si no, null. */
  function saberIntent(raw) {
    const t = limpia(raw);
    if (t.length < 8 || t.length > 200) return null;
    for (const p of WIKI) { const m = t.match(p); if (m) { const tema = cola(m[1]); return tema.length >= 2 ? { k: "wiki", tema } : null; } }
    for (const p of GITHUB) { const m = t.match(p); if (m) { const tema = cola(m[1]); return tema.length >= 2 ? { k: "github", tema } : null; } }
    return null;
  }

  /** Un tema que coincide con el nombre completo de un estudiante (dos o más palabras) no sale de la app. */
  function esNombreDeEstudiante(tema, cursos) {
    const t = " " + norm(tema) + " ";
    for (const c of cursos || []) for (const n of (c && c.estudiantes) || []) {
      const partes = norm(n).split(" ").filter((p) => p.length >= 3);
      if (partes.length >= 2 && partes.every((p) => t.includes(" " + p + " "))) return true;   // «Díaz Beto» = «Beto Díaz»
    }
    return false;
  }

  /** «el ADN» → «ADN»: si Wikipedia no encuentra el tema con el artículo, se prueba sin él. */
  const sinArticulo = (tema) => String(tema).replace(/^(?:el|la|los|las|un|una|unos|unas) /i, "").trim();
  const wikiUrl = (tema, lang) => `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(String(tema).trim().replace(/\s+/g, "_"))}`;
  const githubUrl = (q) => `https://api.github.com/search/repositories?q=${encodeURIComponent(q)}&sort=stars&order=desc&per_page=5`;

  /** Hasta n frases del resumen, sin pasarse de max caracteres. */
  function frases(txt, n = 3, max = 520) {
    const partes = String(txt || "").replace(/\s+/g, " ").trim().split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÑ¿¡(])/);
    let out = partes.slice(0, n).join(" ");
    if (out.length > max) out = out.slice(0, max).replace(/\s+\S*$/, "") + "…";
    return out;
  }

  /** Respuesta de /page/summary: {titulo, texto, url} o {ambigua, titulo, url} o null si no hay artículo. */
  function parseWiki(j) {
    if (!j || !j.extract) return null;
    const url = (j.content_urls && j.content_urls.desktop && j.content_urls.desktop.page) || "";
    if (j.type === "disambiguation") return { ambigua: true, titulo: j.title || "", url };
    return { titulo: j.title || "", texto: frases(j.extract, 3), url };
  }

  function textoWiki(w, lang) {
    const fuente = lang === "en" ? "Wikipedia en inglés" : "Wikipedia";
    return `**${w.titulo}**: ${w.texto}\n\nFuente: ${fuente}${w.url ? `. Artículo completo: ${w.url}` : ""}`;
  }
  const hablado = (w) => `${w.titulo}. ${frases(w.texto, 2, 300)}`;

  function estrellasTexto(n) {
    if (n < 1000) return String(n);
    const k = n / 1000;
    return (k >= 10 ? Math.round(k) : Math.round(k * 10) / 10).toString().replace(".", ",") + " mil";
  }

  /** Los primeros n repositorios de la búsqueda de GitHub (ya ordenados por estrellas). */
  function parseRepos(j, n = 5) {
    return ((j && j.items) || []).slice(0, n).map((r) => ({
      nombre: r.full_name || "", estrellas: r.stargazers_count || 0, descr: r.description || "", url: r.html_url || "", lenguaje: r.language || "",
    })).filter((r) => r.nombre && r.url);
  }

  function textoRepos(list, tema) {
    const lineas = list.map((r, i) => `${i + 1}. **${r.nombre}** · ⭐ ${estrellasTexto(r.estrellas)}${r.lenguaje ? " · " + r.lenguaje : ""}${r.descr ? " — " + r.descr : ""}\n   ${r.url}`);
    return `Estos son los repositorios públicos más populares sobre «${tema}» (en GitHub, por estrellas):\n\n${lineas.join("\n")}`;
  }
  const hablarRepos = (list) => `Encontré ${list.length}. El más popular es ${list[0].nombre}, con ${estrellasTexto(list[0].estrellas)} estrellas.`;

  const API = { saberIntent, sinArticulo, esNombreDeEstudiante, wikiUrl, githubUrl, frases, parseWiki, textoWiki, hablado, estrellasTexto, parseRepos, textoRepos, hablarRepos };
  if (typeof module === "object" && module.exports) module.exports = API;
  root.JL29 = API;
})(typeof window !== "undefined" ? window : globalThis);
