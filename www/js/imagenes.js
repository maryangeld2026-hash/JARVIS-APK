/* Jarvis para Android 3.38 · crear imágenes de la forma más fácil:
   dilo como te salga («dibújame un gato astronauta») o toca 📎 › 🎨 Crear imagen; escoge estilo y formato con un toque.
   Prueba en orden: Gemini (si tu clave lo permite) → SenseNova U1.5 (gratis en beta, con su clave) → Pollinations (gratis, sin clave).
   Se engancha a window.JX como los demás módulos. */
(function () {
  "use strict";
  const X = window.JX;
  if (!X) return;
  const L = window.JL25, L20 = window.JL20, IA = window.JIA;
  let A = null, D = null;
  const $ = (s, r = document) => r.querySelector(s);
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const save = () => window.JD.save();
  const aj = () => D.ajustes;
  const R = (t, cls, sp) => A.reply(t, cls || "tool", sp);
  const cap = () => window.Capacitor;
  const native = () => !!(cap() && cap().isNativePlatform && cap().isNativePlatform());
  const plug = (n) => (native() && cap().Plugins && cap().Plugins[n]) || null;
  const clave = (p) => (((aj().claves || {})[p]) || "").trim();
  const hoy = () => new Date().toDateString();
  let ultima = null;               // {desc, estilo, formato, seed, src, b64, mime, por}
  let modelosGemini = null;

  /** En modo docente, los nombres de estudiantes no salen del celular. */
  function sinNombres(t) {
    if (aj().docente !== true) return t;
    let s = String(t);
    (D.cursos || []).forEach((c) => (c.estudiantes || []).forEach((n) => { if (n && n.length > 3) s = s.split(n).join("una persona"); }));
    return s;
  }

  // ======================================================================== LOS TRES SERVICIOS
  async function conGemini(prompt, fmt) {
    const key = clave("gemini");
    if (!key || aj().imgGeminiNo === hoy()) return null;
    if (!modelosGemini) {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=${encodeURIComponent(key)}`);
      modelosGemini = r.ok ? ((await r.json()).models || []).map((m) => String(m.name).replace(/^models\//, "")) : [];
    }
    const m = L20.modeloImagen(modelosGemini);
    const body = { contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { responseModalities: ["TEXT", "IMAGE"], imageConfig: { aspectRatio: L.formato(fmt)[4] } } };
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent?key=${encodeURIComponent(key)}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      const msg = ((j.error || {}).message) || "";
      if (L.sinCupo(r.status, msg)) { aj().imgGeminiNo = hoy(); save(); }       // el plan gratis no crea imágenes: hoy no se vuelve a intentar
      throw new Error("Gemini " + r.status + (msg ? ": " + msg.slice(0, 90) : ""));
    }
    const p = ((((j.candidates || [])[0] || {}).content || {}).parts || []).find((x) => (x.inlineData || x.inline_data) && /^image\//.test((x.inlineData || x.inline_data).mimeType || (x.inlineData || x.inline_data).mime_type || ""));
    if (!p) return null;
    const d = p.inlineData || p.inline_data;
    return { b64: d.data, mime: d.mimeType || d.mime_type, por: "Gemini" };
  }
  async function conSense(prompt, fmt) {
    const key = clave("sensenova");
    if (!key) return null;
    const res = await IA.fetchX("https://token.sensenova.ai/v1/images/generations", { method: "POST", headers: { Authorization: "Bearer " + key, "content-type": "application/json" }, body: JSON.stringify(L.pedidoSense(prompt, fmt)) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error("SenseNova " + res.status + ((j.error || {}).message ? ": " + String(j.error.message).slice(0, 90) : ""));
    const im = L.imagenDeRespuesta(j);
    return im ? Object.assign(im, { por: "SenseNova" }) : null;
  }
  /** Pollinations: gratis y sin clave. Se espera a que la imagen cargue (puede tardar unos segundos). */
  function conPollinations(prompt, fmt, seed) {
    if (aj().imgPollinations === false) return Promise.resolve(null);
    const url = L.urlPollinations(prompt, fmt, seed);
    return new Promise((ok, no) => {
      const im = new Image(); let listo = false;
      const t = setTimeout(() => { if (!listo) no(new Error("Pollinations tardó demasiado")); }, 90000);
      im.onload = () => { listo = true; clearTimeout(t); ok({ url, por: "Pollinations (gratis)" }); };
      im.onerror = () => { listo = true; clearTimeout(t); no(new Error("Pollinations no respondió (puede estar ocupado: una imagen a la vez)")); };
      im.src = url;
    });
  }

  // ======================================================================== 3.42: DENTRO DEL CELULAR (sin internet)
  const L28 = window.JL28;
  let localSt = null, localT = 0;
  /** El estado del creador de imágenes del celular (se revisa cada 20 s como mucho). */
  async function estadoLocal(fresco) {
    const P = plug("ImagenLocal"); if (!P) return null;
    if (!fresco && localSt && Date.now() - localT < 20000) return localSt;
    try { localSt = await P.estado(); localT = Date.now(); } catch (e) { localSt = null; }
    return localSt;
  }
  const modoLocal = () => aj().imgLocal || "respaldo";
  /** El modelo del celular entiende inglés: se traduce sin internet con el traductor del celular (o queda como está). */
  async function aIngles(t) {
    if (L28.enIngles(t)) return t;
    const T = plug("Traductor");
    if (T) { try { const r = await Promise.race([T.traducir({ texto: t, de: "es", a: "en", descargar: navigator.onLine }), new Promise((_, no) => setTimeout(() => no(new Error("lento")), 20000))]); if (r && r.texto) return r.texto; } catch (e) { /* queda en español */ } }
    return t;
  }
  let pintando = false;
  const pickOps = (t, ops) => (X._vida && X._vida.pick) ? X._vida.pick(t, ops, false) : R(t);
  function abrirAjustes() {
    const b = $("#btn-ajustes"); if (b) b.click();
    setTimeout(() => { const s = $("#aj-342"); if (!s) return; const ds = [...s.querySelectorAll("details.aj-grupo")]; for (let d = s.closest("details"); d; d = d.parentElement && d.parentElement.closest("details")) ds.push(d); ds.forEach((d) => { d.hidden = false; d.open = true; }); s.scrollIntoView({ block: "start" }); }, 600);
  }
  async function conCelular(prompt, fmt, seed, o) {
    const P = plug("ImagenLocal"); if (!P) return null;
    const st = await estadoLocal(); if (!st || !st.modelo || st.procesador === false) return null;
    const est = (o && o.estilo) ? L28.ESTILO_EN[o.estilo] : "";
    const en = await aIngles(o && o.descLocal ? o.descLocal : prompt);
    const [w, h] = L28.tamDe(fmt);
    let oye = null;
    try {
      oye = await P.addListener("paso", (ev) => { const t = L28.avanceTexto(ev); if (t && A) A.toast(t, 4000); });
      pintando = true;
      const r = await P.generar({ prompt: L28.promptLocal(en, est), negativo: L28.NEGATIVO, ancho: w, alto: h, pasos: L28.pasosDe(aj().imgLocalCalidad), cfg: 1.0, semilla: seed == null ? Math.floor(Math.random() * 1e9) : seed });
      if (window.JDIAG) window.JDIAG.log("imagen", `celular · ${r.ms} ms (pintar ${r.msPintar} ms) · ${w}×${h}`);
      return { b64: r.b64, mime: r.mime || "image/png", por: "tu celular (sin internet)", ms: r.ms };
    } finally { pintando = false; if (oye && oye.remove) oye.remove(); }
  }
  function pararCelular() { const P = plug("ImagenLocal"); if (pintando && P) P.detener().catch(() => {}); }

  // ======================================================================== CREAR
  /** La imagen sin mostrarla (3.39: también la usan los videos). → {r: {b64|url, mime, por} | null, fallas}
      3.42: con el creador del celular descargado, va de último (o primero y único si escogiste «siempre en mi celular» o no hay internet). */
  async function generar(prompt, fmt, seed, o) {
    const fallas = []; let r = null;
    const st = await estadoLocal();
    const listo = !!(st && st.modelo && st.procesador !== false);
    const orden = (o && o.local && listo) ? ["celular"] : L28.orden({ modo: modoLocal(), listo, online: navigator.onLine });
    const fns = { gemini: ["Gemini", () => conGemini(prompt, fmt)], sense: ["SenseNova", () => conSense(prompt, fmt)], pollinations: ["Pollinations", () => conPollinations(prompt, fmt, seed)], celular: ["Celular", () => conCelular(prompt, fmt, seed, o)] };
    for (const k of orden) {
      const [nombre, fn] = fns[k];
      try { r = await fn(); if (r) break; } catch (e) { fallas.push(e.message || String(e)); if (window.JDIAG) window.JDIAG.log("imagen", nombre + ": " + (e.message || e)); if (e && e.code === "cancelado") break; }
    }
    return { r, fallas };
  }
  /** ¿La próxima imagen la hace el celular? (para avisar cuánto tarda y no hacer varias a la vez) */
  async function vaEnCelular(o) {
    const st = await estadoLocal(); const listo = !!(st && st.modelo && st.procesador !== false);
    const l = (o && o.local && listo) ? ["celular"] : L28.orden({ modo: modoLocal(), listo, online: navigator.onLine });
    return l[0] === "celular";
  }
  // ---------------------------------------------------------------- 3.40: imágenes 2.0
  const L27 = window.JL27, L26 = window.JL26;
  const nube = () => aj().proveedor !== "local" && !!clave(aj().proveedor) && navigator.onLine;
  /** Lo que se le pide a la IA de imágenes: el texto exacto va aparte (lo pone Jarvis encima) y, si hay IA de texto,
      la descripción se mejora y se pasa a inglés (las IA de imágenes entienden mejor y salen imágenes más ricas). */
  async function preparar(o) {
    const te = L27.textoExacto(sinNombres(o.desc));
    const est = L.ESTILOS.find((x) => x[0] === o.estilo);
    let prompt = "";
    if (aj().imgMejorar !== false && nube() && IA && IA.chat) {
      try {
        prompt = L27.promptLimpio(await Promise.race([IA.chat({ system: "You write prompts for AI image generators.", messages: [{ role: "user", content: L27.PROMPT_MEJORAR(te.desc, est ? est[2] : "") }], stream: false, maxTokens: 220, temperature: 0.7 }), new Promise((_, no) => setTimeout(() => no(new Error("lento")), 9000))]));
        if (prompt.length < 15) prompt = "";
      } catch (e) { prompt = ""; }
    }
    const mejorada = prompt;                                                       // 3.42: ya en inglés (sirve tal cual al modelo del celular)
    if (prompt) prompt += (est ? ` Style: ${est[2]}.` : "");
    else prompt = L.promptFinal(te.desc, o.estilo);
    if (te.texto) prompt += L27.SIN_TEXTO(te.pos);
    return { prompt, texto: te.texto, pos: te.pos, descLocal: mejorada || te.desc };
  }
  /** El texto exacto, encima de la imagen y bien escrito (letras grandes, con borde oscuro para que se lea en cualquier fondo). */
  async function conTexto(r, texto, pos) {
    const d = r.b64 ? { b64: r.b64, mime: r.mime || "image/png" } : await datos(r);
    const im = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("imagen")); i.src = `data:${d.mime};base64,${d.b64}`; });
    const W = im.naturalWidth || im.width, H = im.naturalHeight || im.height, c = mk("canvas"); c.width = W; c.height = H;
    const g = c.getContext("2d"); g.drawImage(im, 0, 0, W, H);
    let fs = Math.round(Math.min(W, H) * 0.1); g.textAlign = "center"; g.textBaseline = "middle";
    let ls; do { g.font = `800 ${fs}px sans-serif`; ls = L26.renglones(texto, W * 0.86, (s) => g.measureText(s).width); fs = Math.round(fs * 0.9); } while (ls.length > 3 && fs > 14);
    fs = Math.round(fs / 0.9); g.font = `800 ${fs}px sans-serif`;
    const alto = ls.length * fs * 1.2, y0 = pos === "arriba" ? H * 0.06 + fs * 0.6 : H - H * 0.06 - alto + fs * 0.6;
    g.lineJoin = "round"; g.lineWidth = Math.max(4, fs * 0.16); g.strokeStyle = "rgba(0,0,0,.75)"; g.fillStyle = "#fff"; g.shadowColor = "rgba(0,0,0,.45)"; g.shadowBlur = fs * 0.25;
    ls.forEach((l, k) => { const y = y0 + k * fs * 1.2; g.strokeText(l, W / 2, y); g.shadowBlur = 0; g.fillText(l, W / 2, y); });
    const b64 = c.toDataURL("image/png").split(",")[1];
    return Object.assign({}, r, { b64, mime: "image/png", url: undefined });
  }
  /** «🖼️ 3 opciones»: tres versiones más para escoger la que más guste. */
  async function opcionesVarias(u) {
    const lento = /Pollinations/.test(u.por || ""), cel = /celular/.test(u.por || "") || await vaEnCelular(u);
    A.setState("thinking"); A.toast(cel ? "🖼️ Haciendo 3 opciones en tu celular (va de a una)…" : lento ? "🖼️ Haciendo 3 opciones con el servicio gratis (va de a una: unos 2 minutos)…" : "🖼️ Haciendo 3 opciones…", 6000);
    const pr = await preparar(u), { prompt, texto, pos } = pr;
    const una = async () => { let { r } = await generar(prompt, u.formato, Math.floor(Math.random() * 1e6), Object.assign({}, u, { descLocal: pr.descLocal, local: cel && u.local })); if (r && texto) { try { r = await conTexto(r, texto, pos); } catch (e) { /* nada */ } } return r; };
    let l = [];
    if (cel) { for (let i = 0; i < 3; i++) l.push(await una()); }
    else if (lento) { for (let i = 0; i < 3; i++) { l.push(await una()); if (i < 2) await new Promise((ok) => setTimeout(ok, 46000)); } }
    else l = await Promise.all([una(), una(), una()]);
    A.setState("idle");
    l = l.filter(Boolean);
    if (!l.length) return R("🖼️ No pude hacer más opciones ahora. Intenta en un minuto.", "err");
    const { e } = A.add("assistant", "🖼️ Toca la que más te guste:", "tool");
    const grid = mk("div", "img-grid");
    l.forEach((r) => { const im = mk("img", "img-op"); im.src = r.b64 ? `data:${r.mime};base64,${r.b64}` : r.url; im.addEventListener("click", () => { ultima = Object.assign({}, u, r, { src: im.src }); mostrar(ultima); }); grid.append(im); });
    e.append(grid); $("#chat").scrollTop = $("#chat").scrollHeight;
    A.say("Aquí tienes tres opciones. Toca la que más te guste.");
  }
  async function crear(o) {
    o = Object.assign({ estilo: "", formato: "cuadrada", seed: Math.floor(Math.random() * 1e6) }, o);
    if (!o.formato) o.formato = "cuadrada";
    const ld = L28.localDe(o.desc); if (ld.local) { o.desc = ld.desc; o.local = true; }
    const cel = await vaEnCelular(o);
    if (!navigator.onLine && !cel) {
      const st = await estadoLocal();
      if (st && st.procesador !== false) return pickOps("🎨 No hay internet. Si descargas el creador de imágenes del celular (una sola vez, unos 2,1 GB), las hago aquí mismo, sin internet.", [["⬇️ Ver cómo", abrirAjustes]]);
      return R("🎨 Para crear imágenes necesito internet.", "err");
    }
    if (o.local && !cel) A.toast("El creador de imágenes del celular no está descargado: la hago en la nube.", 4000);
    A.setState("thinking"); A.toast(cel ? "🎨 La pinto en tu celular, sin internet (puede tardar un poco)…" : "🎨 Creando la imagen… (puede tardar unos segundos)", 5000);
    const pr = await preparar(o), { prompt, texto, pos } = pr;
    let { r, fallas } = await generar(prompt, o.formato, o.seed, Object.assign({}, o, { descLocal: pr.descLocal }));
    if (r && texto) { try { r = await conTexto(r, texto, pos); } catch (e) { /* queda sin el texto */ } }
    A.setState("idle");
    if (!r) {
      if (fallas.some((f) => /Paré la imagen/.test(f))) return R("🎨 Listo, paré la imagen.");
      return R("🎨 No pude crear la imagen ahora" + (fallas.length ? ` (${fallas.slice(-1)[0]})` : "") + ". Intenta de nuevo en un minuto." +
        (!clave("sensenova") ? " Si pones la clave gratis de SenseNova en Ajustes › Inteligencia artificial › Si la IA principal falla, tengo otra opción más." : ""), "err");
    }
    ultima = Object.assign({}, o, r, { src: r.b64 ? `data:${r.mime};base64,${r.b64}` : r.url });
    mostrar(ultima);
    // para «ponla en estilo caricatura» / «quítale el fondo» (los edita Gemini con la última imagen)
    const u = ultima; datos(u).then((d) => { if (X._a331 && X._a331.ponerUltima) X._a331.ponerUltima({ mime: d.mime, data: d.b64 }); }).catch(() => {});
  }
  function mostrar(u) {
    const est = L.ESTILOS.find((x) => x[0] === u.estilo), fm = L.formato(u.formato);
    const { e } = A.add("assistant", `🎨 Aquí está: ${u.desc}` + (est ? ` · ${est[1].replace(/^\S+\s/, "")}` : "") + ` · ${fm[1].replace(/^\S+\s/, "")}`, "tool");
    const im = mk("img", "msg-img gen-img"); im.src = u.src; im.alt = u.desc.slice(0, 80); im.loading = "eager"; e.append(im);
    e.append(mk("small", "gen-por", "Hecha con " + u.por));
    const box = mk("div", "doc-acts");
    const b = (t, fn) => { const x = mk("button", "chip", t); x.type = "button"; x.addEventListener("click", fn); box.append(x); };
    b("💾 Guardar en la galería", () => guardar(u));
    b("📤 Compartir", () => compartir(u));
    b("🔄 Otra versión", () => crear({ desc: u.desc, estilo: u.estilo, formato: u.formato }));
    b("🖼️ 3 opciones", () => opcionesVarias(u));
    b("🎭 Otro estilo", () => opciones("estilo", u));
    b("📐 Otro formato", () => opciones("formato", u));
    b("✏️ Cambiarle algo", () => { const i = $("#in-texto"); if (i) { i.value = "cámbiale: "; i.focus(); } A.toast("Escribe qué le cambio (por ejemplo: «cámbiale: que sea de noche»).", 4000); });
    e.append(box);
    $("#chat").scrollTop = $("#chat").scrollHeight;
    A.say("Listo, aquí está la imagen.");
  }
  function opciones(que, u) {
    const l = que === "estilo" ? L.ESTILOS : L.FORMATOS;
    const pick = X._vida && X._vida.pick;
    const ops = l.filter((x) => x[0] !== (que === "estilo" ? u.estilo : u.formato)).map((x) => [x[1], () => crear(Object.assign({}, u, { [que]: x[0], seed: undefined }))]);
    return pick ? pick(que === "estilo" ? "🎭 ¿En qué estilo?" : "📐 ¿En qué formato?", ops, false) : null;
  }
  /** La imagen en base64 (para guardar o compartir): si vino como enlace, se descarga. */
  async function datos(u) {
    if (u.b64) return { b64: u.b64, mime: u.mime || "image/png" };
    const r = await fetch(u.url); if (!r.ok) throw new Error("No pude descargar la imagen.");
    const bl = await r.blob();
    const b64 = await new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(String(f.result).split(",")[1]); f.onerror = () => no(new Error("No pude leer la imagen.")); f.readAsDataURL(bl); });
    u.b64 = b64; u.mime = bl.type || "image/jpeg";
    return { b64, mime: u.mime };
  }
  const nombreArchivo = (u) => "jarvis-" + L.norm(u.desc).replace(/[^a-z0-9]+/g, "-").slice(0, 40).replace(/-$/, "");
  async function guardar(u) {
    let d; try { d = await datos(u); } catch (e) { return R(e.message, "err"); }
    const G = plug("Galeria");
    if (G) {
      try { await G.guardar({ base64: d.b64, mime: d.mime, nombre: nombreArchivo(u) }); return A.toast("💾 Guardada en la galería (Imágenes › Jarvis).", 4000); }
      catch (e) { if (!/SIN_GALERIA/.test(String(e && e.message))) A.toast("No pude guardarla en la galería: la comparto para que la guardes.", 4000); }
    }
    return compartir(u);
  }
  async function compartir(u) {
    let d; try { d = await datos(u); } catch (e) {
      if (u.url && window.JN && window.JN.share) return window.JN.share({ title: "Imagen de Jarvis", text: u.url }).catch(() => {});   // si no se deja descargar, se comparte el enlace
      return R(e.message, "err");
    }
    const ext = /jpe?g/.test(d.mime) ? "jpg" : "png";
    if (window.JN && window.JN.share) return window.JN.share({ title: "Imagen de Jarvis", fileName: nombreArchivo(u) + "." + ext, mime: d.mime, base64: d.b64 }).catch(() => {});
  }

  // ======================================================================== LA HOJA «🎨 CREAR IMAGEN»
  function hoja(pre) {
    let sh = $("#img-sh"); if (sh) sh.remove();
    sh = mk("div", "sheet"); sh.id = "img-sh";
    const inn = mk("div", "sheet-in"), hd = mk("div", "sheet-h"), sc = mk("div", "scroll");
    const x = mk("button", "icon-btn", "✕"); x.type = "button"; x.setAttribute("aria-label", "Cerrar"); x.addEventListener("click", () => sh.remove());
    hd.append(mk("h2", "", "🎨 Crear imagen"), x);
    const ta = mk("textarea", "inp img-desc"); ta.rows = 3; ta.placeholder = "¿Qué dibujo? Ej.: un gato astronauta flotando sobre Bogotá de noche"; ta.value = (pre && pre.desc) || "";
    const sel = { estilo: (pre && pre.estilo) || "", formato: (pre && pre.formato) || "cuadrada" };
    const fila = (que, l) => {
      const r = mk("div", "sug img-ops"); r.dataset.que = que;
      l.forEach(([k, t]) => { const c = mk("button", "chip" + (sel[que] === k ? " on" : ""), t); c.type = "button"; c.dataset.k = k; c.addEventListener("click", () => { sel[que] = sel[que] === k && que === "estilo" ? "" : k; r.querySelectorAll(".chip").forEach((y) => y.classList.toggle("on", y.dataset.k === sel[que])); }); r.append(c); });
      return r;
    };
    const ir = mk("button", "btn primary wide", "🎨 Crear"); ir.type = "button";
    ir.addEventListener("click", () => { const d = ta.value.trim(); if (d.length < 3) { ta.focus(); return A.toast("Escribe qué quieres que dibuje.", 3000); } sh.remove(); A.add("user", "🎨 " + d); crear({ desc: d, estilo: sel.estilo, formato: sel.formato }); });
    // 3.40: plantillas de un toque (llenan la descripción, el estilo y el formato)
    const pl = mk("div", "sug img-ops");
    L27.PLANTILLAS.forEach(([k, t, est, fmt, ej]) => { const c = mk("button", "chip", t); c.type = "button"; c.addEventListener("click", () => {
      ta.value = ej; sel.estilo = est; sel.formato = fmt;
      sc.querySelectorAll(".img-ops[data-que]").forEach((r) => r.querySelectorAll(".chip").forEach((y) => y.classList.toggle("on", y.dataset.k === sel[r.dataset.que])));
      ta.focus(); }); pl.append(c); });
    sc.append(mk("p", "hint", "Plantillas (toca una y cambia lo que quieras):"), pl, ta, mk("p", "hint", "Estilo (opcional):"), fila("estilo", L.ESTILOS), mk("p", "hint", "Formato:"), fila("formato", L.FORMATOS), ir,
      mk("p", "hint", "Si escribes «que diga …» o pones el texto entre comillas, Jarvis lo escribe encima, bien escrito."),
      mk("p", "hint", "También lo puedes decir: «dibújame un perro con gafas, estilo caricatura, vertical»."));
    inn.append(hd, sc); sh.append(inn); document.body.append(sh); sh.hidden = false;
    setTimeout(() => ta.focus(), 100);
  }
  function enMenu() {
    const menu = $("#adj-menu"); if (!menu || $("#adj-img", menu)) return;
    const o = mk("button", "adj-op"); o.type = "button"; o.id = "adj-img"; o.append(mk("span", "adj-ic", "🎨"), mk("span", "", "Crear una imagen"));
    o.addEventListener("click", () => { menu.hidden = true; hoja(); });
    menu.prepend(o);
  }

  // ======================================================================== AJUSTES
  function seccion() {
    const box = $("#aj2"); if (!box || $("#aj-338")) return;
    const s = mk("div"); s.id = "aj-338";
    s.append(mk("h3", "sub", "Crear imágenes"));
    s.append(mk("p", "hint", "Di «dibújame…» o toca 📎 › 🎨 Crear una imagen. Jarvis prueba primero con Gemini (su plan gratis no crea imágenes: necesita una clave con facturación), luego con SenseNova (gratis en beta, con su clave) y al final con Pollinations (gratis y sin clave; deja un logo pequeño en la esquina)."));
    const l = mk("label", "lbl check"), i = mk("input"); i.type = "checkbox"; i.checked = aj().imgPollinations !== false;
    i.addEventListener("change", () => { aj().imgPollinations = i.checked; save(); });
    l.append(i, document.createTextNode(" Usar Pollinations (gratis, sin clave) cuando las otras no puedan")); s.append(l);
    const l2 = mk("label", "lbl check"), i2 = mk("input"); i2.type = "checkbox"; i2.checked = aj().imgMejorar !== false;
    i2.addEventListener("change", () => { aj().imgMejorar = i2.checked; save(); });
    l2.append(i2, document.createTextNode(" Mejorar la descripción con la IA antes de crear la imagen (salen más detalladas)")); s.append(l2);
    box.append(s);
    seccionLocal(box);
  }
  /** 3.42: «Crear imágenes sin internet»: bajar el modelo (una vez), cuándo usarlo, calidad y una prueba. */
  function seccionLocal(box) {
    if ($("#aj-342")) return;
    const s = mk("div"); s.id = "aj-342";
    s.append(mk("h3", "sub", "Crear imágenes sin internet"));
    s.append(mk("p", "hint", `Jarvis puede pintar las imágenes dentro de tu celular: sin internet, sin clave y sin límite. Nada sale del celular. Usa ${L28.MODELO.nombre}; se descarga una sola vez. Es más sencillo que los de la nube y no escribe letras (el texto que pidas lo pone Jarvis encima).`));
    const est = mk("p", "hint"); s.append(est);
    const barra = mk("progress"); barra.max = 100; barra.value = 0; barra.hidden = true; barra.style.width = "100%"; s.append(barra);
    const fila = mk("div", "row wrap"); s.append(fila);
    const btn = (t, cls, fn) => { const b = mk("button", "btn small" + (cls ? " " + cls : ""), t); b.type = "button"; b.addEventListener("click", fn); fila.append(b); return b; };
    const P = plug("ImagenLocal");
    const pintar = async () => {
      const st = await estadoLocal(true);
      est.textContent = L28.estadoTexto(st);
      bajar.hidden = !st || !!st.modelo || st.procesador === false; borrar.hidden = !st || !st.modelo; probar.hidden = !st || !st.modelo; cancelar.hidden = !(st && st.bajando);
    };
    const bajar = btn("⬇️ Descargar (unos 2,1 GB)", "primary", async () => {
      if (!P) return;
      const nc = navigator.connection || {};
      if (nc.type === "cellular" && !confirm("Estás con datos móviles y son unos 2,1 GB. ¿Descargo igual?")) return;
      bajar.disabled = true; barra.hidden = false; cancelar.hidden = false;
      const oye = await P.addListener("progreso", (ev) => { barra.value = Math.max(0, ev.p || 0); est.textContent = `⬇️ Descargando… ${ev.p >= 0 ? ev.p + " % · " : ""}${ev.mb} MB`; });
      try {
        await P.descargar({ url: L28.MODELO.url, mb: L28.MODELO.mb });
        A.toast("✅ Listo: ya puedo crear imágenes sin internet.", 5000);
        const T = plug("Traductor"); if (T) T.descargar({ idioma: "es", wifi: true }).catch(() => {});   // para traducir la descripción sin internet
      } catch (e) { A.toast("⚠️ " + (e.message || e), 6000); }
      finally { if (oye && oye.remove) oye.remove(); bajar.disabled = false; barra.hidden = true; pintar(); }
    });
    const cancelar = btn("✕ Cancelar la descarga", "ghost", () => { if (P) P.cancelar().catch(() => {}); });
    const probar = btn("🧪 Probar: un gato astronauta", "", async () => {
      probar.disabled = true; const t0 = Date.now();
      try { const r = await conCelular("a cute cat astronaut floating in space", "cuadrada", 42, { estilo: "caricatura" }); A.toast(r ? `✅ Lista en ${Math.round((Date.now() - t0) / 1000)} s. ¡Funciona!` : "⚠️ No salió la imagen.", 6000);
        if (r) { const im = mk("img", "gen-img"); im.src = `data:${r.mime};base64,${r.b64}`; im.style.maxWidth = "220px"; s.append(im); } }
      catch (e) { A.toast("⚠️ " + (e.message || e), 7000); }
      finally { probar.disabled = false; }
    });
    const borrar = btn("🗑️ Borrar (libera el espacio)", "ghost", async () => { if (!P || !confirm("¿Borro el creador de imágenes del celular? Lo puedes volver a descargar.")) return; await P.borrar().catch(() => {}); pintar(); });
    const sel = (titulo, clave, ops, def) => {
      const lb = mk("label", "lbl", titulo), se = mk("select", "inp");
      ops.forEach(([k, t]) => { const o = mk("option", "", t); o.value = k; se.append(o); });
      se.value = aj()[clave] || def; se.addEventListener("change", () => { aj()[clave] = se.value; save(); });
      s.append(lb, se);
    };
    sel("¿Cuándo pintarlas en el celular?", "imgLocal", [["respaldo", "Cuando no haya internet o fallen las de la nube"], ["siempre", "Siempre en mi celular (nada sale a internet)"], ["nunca", "Nunca"]], "respaldo");
    sel("Calidad (más pasos = más detalle, pero tarda más)", "imgLocalCalidad", L28.CALIDADES.map(([k, t, n]) => [k, `${t} · ${n} pasos`]), "rapida");
    s.append(mk("p", "hint", `Cuánto tarda depende del celular: de unos segundos a un par de minutos por imagen (la primera vez un poco más, mientras abre el modelo). Toca «Probar» para ver cuánto tarda el tuyo. Licencia del modelo: ${L28.MODELO.licencia}.`));
    if (!P) est.textContent = L28.estadoTexto(null), [bajar, cancelar, probar, borrar].forEach((b) => (b.hidden = true));
    else pintar();
    box.append(s);
  }

  // ======================================================================== ENGANCHES
  const base = { init: X.init, intent: X.intent, run: X.run, settings: X.settings };
  X.intent = function (text) {
    if (!D || String(text).length > 400) return base.intent(text);
    const raw = String(text || "");
    const m = raw.match(/^\s*c[aá]mbiale\s*:?\s+(.{3,})$/i);
    if (m && ultima) return { i338: "crear", it: { desc: ultima.desc + ". Cambio: " + m[1].trim(), estilo: ultima.estilo, formato: ultima.formato } };
    if (L28.localIntent(raw)) return { i338: "local" };                         // 3.42
    const c = L.crearIntent(raw);
    if (c) return { i338: c.ci, it: c };
    return base.intent(text);
  };
  X.run = async function (it, text) {
    if (!it.i338) return base.run(it, text);
    if (it.i338 === "abrir") return hoja();
    if (it.i338 === "local") {
      const st = await estadoLocal(true);
      if (!st) return R("🎨 Crear imágenes sin internet funciona en la app instalada en el celular.");
      if (st.procesador === false) return R(L28.estadoTexto(st), "err");
      if (st.modelo) return R("✅ Ya puedo crear imágenes sin internet: di «dibújame…» y, si no hay internet, la pinto aquí mismo. Para hacerlas siempre en el celular: Ajustes › Crear imágenes sin internet.");
      return pickOps("🎨 Puedo crear imágenes dentro de tu celular, sin internet y sin límite. Primero hay que descargar el creador (una sola vez, " + L28.estadoTexto(st).replace(/^Sin descargar\. /, "").replace(/^Ocupa/, "ocupa") + ")", [["⬇️ Abrir para descargarlo", abrirAjustes]]);
    }
    return crear(it.it);
  };
  X.settings = function () {
    try { base.settings(); } catch (e) { console.error(e); }
    try { seccion(); if (X._mejoras && X._mejoras.ordenarAjustes) X._mejoras.ordenarAjustes(); } catch (e) { console.error(e); }
  };
  X.init = function (api) {
    A = api; D = api.D;
    try { base.init(api); } catch (e) { console.error("init", e); }
    enMenu(); setTimeout(enMenu, 2000);
    // 3.42: «Callar» también para la imagen que se está pintando en el celular
    document.addEventListener("click", (ev) => { if (pintando && ev.target && ev.target.closest && ev.target.closest("#btn-callar")) pararCelular(); }, true);
    if (window.JL27 && !L.ESTILOS.some((x) => x[0] === "cine")) window.JL27.ESTILOS_MAS.forEach((x) => { if (!L.ESTILOS.some((y) => y[0] === x[0])) L.ESTILOS.push(x); });   // 3.40: más estilos
    const C = window.JL11 && window.JL11.CATALOGO;
    if (C && !C.some((x) => /Crear imágenes/.test(x[0]))) C.unshift(["🎨 Crear imágenes", ["Dibújame un gato astronauta", "Haz un logo para mi panadería", "Imagen de un atardecer en Cartagena, vertical para estados", "Crea una invitación de cumpleaños estilo caricatura", "Quiero crear una imagen"]]);
  };
  X._a342 = { estado: estadoLocal, vaEnCelular, parar: pararCelular, abrirAjustes };
  X._a338 = { crear, generar, datos, sinNombres: (t) => sinNombres(t), hoja, guardar, compartir, ultima: () => ultima };
})();
