const test = require("node:test");
const assert = require("node:assert/strict");
const L = require("../www/js/logica29.js");

test("3.44: reconoce «busca en Wikipedia…» con o sin tildes y sin cortesías", () => {
  assert.deepEqual(L.saberIntent("busca en Wikipedia la fotosíntesis"), { k: "wiki", tema: "fotosíntesis" });
  assert.deepEqual(L.saberIntent("Busca en wikipedia Colombia por favor"), { k: "wiki", tema: "Colombia" });
  assert.deepEqual(L.saberIntent("¿Qué dice Wikipedia de José Martí?"), { k: "wiki", tema: "José Martí" });
  assert.deepEqual(L.saberIntent("dime datos de Simón Bolívar en Wikipedia"), { k: "wiki", tema: "Simón Bolívar" });
  assert.deepEqual(L.saberIntent("busca en wikipedia debate"), { k: "wiki", tema: "debate" });
});

test("3.44: reconoce «repositorios de… en GitHub»", () => {
  assert.deepEqual(L.saberIntent("busca repositorios de tetris en GitHub"), { k: "github", tema: "tetris" });
  assert.deepEqual(L.saberIntent("busca en GitHub machine learning"), { k: "github", tema: "machine learning" });
  assert.deepEqual(L.saberIntent("los repositorios más populares de react en github"), { k: "github", tema: "react" });
});

test("3.44: lo que no es una consulta pública no se engancha", () => {
  assert.equal(L.saberIntent("busca en mis notas la receta"), null);
  assert.equal(L.saberIntent("¿qué es la fotosíntesis?"), null);
  assert.equal(L.saberIntent("busca en wikipedia x"), null);      // tema demasiado corto
  assert.equal(L.saberIntent("hola"), null);
});

test("3.44: el artículo se quita solo como plan B", () => {
  assert.equal(L.sinArticulo("el ADN"), "ADN");
  assert.equal(L.sinArticulo("la Tierra"), "Tierra");
  assert.equal(L.sinArticulo("Bogotá"), "Bogotá");
});

test("3.44: no busca nombres completos de estudiantes", () => {
  const cursos = [{ estudiantes: ["Ana Rojas", "Beto Díaz"] }];
  assert.equal(L.esNombreDeEstudiante("Ana Rojas", cursos), true);
  assert.equal(L.esNombreDeEstudiante("Díaz Beto", cursos), true);    // cualquier orden de las palabras
  assert.equal(L.esNombreDeEstudiante("Ana", cursos), false);         // una sola palabra no basta
  assert.equal(L.esNombreDeEstudiante("fotosíntesis", cursos), false);
  assert.equal(L.esNombreDeEstudiante("x", []), false);
});

test("3.44: direcciones de Wikipedia y GitHub", () => {
  assert.equal(L.wikiUrl("José Martí", "es"), "https://es.wikipedia.org/api/rest_v1/page/summary/Jos%C3%A9_Mart%C3%AD");
  assert.equal(L.githubUrl("tetris"), "https://api.github.com/search/repositories?q=tetris&sort=stars&order=desc&per_page=5");
});

test("3.44: resumen de Wikipedia con pocas frases y su fuente", () => {
  const w = L.parseWiki({ title: "Bogotá", extract: "Bogotá es la capital. Tiene muchos barrios. Es grande. Cuarta frase.", content_urls: { desktop: { page: "https://es.wikipedia.org/wiki/Bogot%C3%A1" } } });
  assert.equal(w.titulo, "Bogotá");
  assert.equal(w.texto, "Bogotá es la capital. Tiene muchos barrios. Es grande.");
  const t = L.textoWiki(w, "es");
  assert.match(t, /Fuente: Wikipedia\. Artículo completo: https:\/\/es\.wikipedia\.org\/wiki\/Bogot%C3%A1/);
  assert.match(L.textoWiki(w, "en"), /Wikipedia en inglés/);
  assert.equal(L.parseWiki({ type: "https://mediawiki.org/wiki/HyperSwitch/errors/not_found", title: "Not found." }), null);
  assert.equal(L.parseWiki({ type: "disambiguation", title: "Mercurio", extract: "x" }).ambigua, true);
  assert.equal(L.parseWiki(undefined), null);
});

test("3.44: frases largas se cortan sin partir una palabra", () => {
  const largo = "Palabra ".repeat(200).trim() + ".";
  const f = L.frases(largo, 3, 100);
  assert.ok(f.length <= 101 && f.endsWith("…"));
  assert.ok(!/\s…$/.test(f));
});

test("3.44: repositorios de GitHub, con estrellas legibles", () => {
  assert.equal(L.estrellasTexto(987), "987");
  assert.equal(L.estrellasTexto(1500), "1,5 mil");
  assert.equal(L.estrellasTexto(12345), "12 mil");
  const j = { items: [
    { full_name: "a/tetris", stargazers_count: 12345, html_url: "https://github.com/a/tetris", description: "Juego", language: "C" },
    { full_name: "b/tetris-js", stargazers_count: 987, html_url: "https://github.com/b/tetris-js", description: null, language: null },
    { full_name: "", html_url: "https://x" },
  ] };
  const list = L.parseRepos(j);
  assert.equal(list.length, 2);
  assert.equal(list[0].nombre, "a/tetris");
  assert.match(L.textoRepos(list, "tetris"), /1\. \*\*a\/tetris\*\* · ⭐ 12 mil · C — Juego\n   https:\/\/github\.com\/a\/tetris/);
  assert.equal(L.hablarRepos(list), "Encontré 2. El más popular es a/tetris, con 12 mil estrellas.");
  assert.deepEqual(L.parseRepos(undefined), []);
});
