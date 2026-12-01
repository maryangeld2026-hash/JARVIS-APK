/* Jarvis para Android 3.42 · lógica pura (se prueba con node): crear imágenes DENTRO del celular, sin internet.
   Motor stable-diffusion.cpp con DreamShaper 8 LCM (Stable Diffusion 1.5, pocos pasos). Se baja una sola vez (unos 2,1 GB).
   Cuándo se usa: «respaldo» (sin internet o si fallan las de la nube) · «siempre» (privacidad total) · «nunca». */
(function (root) {
  "use strict";
  const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[¿?¡!.,;:«»"“”]/g, " ").replace(/\s+/g, " ").trim();

  const MODELO = {
    url: "https://huggingface.co/Lykon/DreamShaper/resolve/main/DreamShaper8_LCM.safetensors",
    nombre: "DreamShaper 8 LCM (Stable Diffusion 1.5)", mb: 2135,
    licencia: "CreativeML OpenRAIL-M (se puede usar; no se permite para cosas dañinas ni para engañar)",
  };
  /** [clave, nombre, pasos] — LCM: 4 a 8 pasos bastan. */
  const CALIDADES = [["rapida", "⚡ Rápida", 4], ["normal", "🙂 Normal", 6], ["detallada", "✨ Detallada", 8]];
  const pasosDe = (k) => (CALIDADES.find((x) => x[0] === k) || CALIDADES[0])[2];   // por defecto «rápida» (en el celular cada paso cuenta)
  /** Tamaños que el modelo hace bien (múltiplos de 64, área parecida a 512×512 para que no tarde más). */
  const TAM = { cuadrada: [512, 512], vertical: [384, 640], horizontal: [640, 384] };
  const tamDe = (fmt) => TAM[fmt] || TAM.cuadrada;
  const NEGATIVO = "blurry, low quality, deformed, ugly, bad anatomy, extra fingers, watermark, text, signature";

  /** En qué orden se prueba. o: {modo, listo, online, nube: ["gemini","sense","pollinations"]} → lista. */
  function orden(o) {
    const nube = o.nube || ["gemini", "sense", "pollinations"];
    if (o.modo === "nunca" || !o.listo) return o.online === false ? [] : nube;
    if (o.modo === "siempre" || o.online === false) return ["celular"];
    return nube.concat(["celular"]);
  }
  /** ¿Pidió hacerla en el celular? («…en mi celular», «…sin internet», «…en privado») → {desc sin eso, local} */
  function localDe(desc) {
    const re = /[,\s]*(?:(?:hazla|creala|hecha)\s+)?(?:en (?:mi|el) (?:celular|telefono|teléfono)|sin internet|sin (?:la )?nube|en privado|sin enviarla?(?: a internet)?)\b[,.\s]*/i;
    const s = String(desc || "");
    return re.test(s) ? { desc: s.replace(re, " ").replace(/\s+/g, " ").trim(), local: true } : { desc: s, local: false };
  }
  /** ¿El texto ya está en inglés? (el modelo entiende inglés; si no, se traduce). */
  function enIngles(t) {
    const n = " " + norm(t) + " ";
    const es = (n.match(/ (?:de|del|la|las|el|los|un|una|unos|con|que|en|por|para|y|sobre|muy|mi|su|al) /g) || []).length;
    const en = (n.match(/ (?:the|a|an|of|with|and|on|in|at|for|style|light|detailed|photo|wearing|standing) /g) || []).length;
    return en > es || (es === 0 && /^[\x20-\x7e]*$/.test(String(t)));
  }
  /** La instrucción para el modelo del celular (corta: el modelo lee hasta 77 «palabras»). */
  function promptLocal(descIngles, estiloIngles) {
    const d = String(descIngles || "").replace(/\s+/g, " ").trim().replace(/[.\s]+$/, "");
    return [d, estiloIngles, "high quality, detailed"].filter(Boolean).join(", ").slice(0, 380);
  }
  /** Estilos de Jarvis → cómo se le piden en inglés al modelo del celular. */
  const ESTILO_EN = {
    realista: "realistic photo, natural light, sharp focus", caricatura: "cartoon illustration, vivid colors, clean lines", acuarela: "watercolor painting, soft colors",
    anime: "anime style illustration, bright colors", "3d": "3d render, pixar style, soft lighting", logo: "flat vector logo, simple, white background",
    cine: "cinematic still, dramatic lighting", oleo: "oil painting, visible brush strokes", pixel: "pixel art, 16-bit", comic: "comic book style, bold ink lines",
    minimalista: "minimalist, simple shapes, lots of empty space", sticker: "die-cut sticker, white border, cute", producto: "product photography, studio lighting, white background",
  };
  /** El avance, en palabras. ev: {fase, paso, pasos} */
  function avanceTexto(ev) {
    if (!ev) return "";
    if (ev.fase === "cargando") return "🎨 Abriendo el creador de imágenes del celular (la primera vez tarda unos segundos)…";
    return `🎨 Pintando en tu celular: paso ${Math.min(ev.paso, ev.pasos)} de ${ev.pasos}…`;
  }
  /** Lo que se muestra en Ajustes. st: {procesador, modelo, mb, ramMb, libreMb} */
  function estadoTexto(st) {
    if (!st) return "Esto solo funciona en la app instalada en el celular.";
    if (st.procesador === false) return "⚠️ El procesador de este celular no tiene lo que necesita el creador de imágenes (ARMv8.2 con «dotprod»). Las imágenes se siguen creando en la nube.";
    if (st.modelo) return `✅ Listo: ${MODELO.nombre} (${Math.round(st.mb / 102.4) / 10} GB). Crea imágenes sin internet.`;
    const pocaRam = st.ramMb && st.ramMb < 5500;
    return `Sin descargar. Ocupa unos ${(MODELO.mb / 1000).toFixed(1).replace(".", ",")} GB (mejor con wifi)` + (st.libreMb ? `; tienes ${(st.libreMb / 1024).toFixed(1).replace(".", ",")} GB libres` : "") + "." +
      (pocaRam ? ` ⚠️ Tu celular tiene ${Math.round(st.ramMb / 1024)} GB de RAM: puede quedarse sin memoria (lo ideal son 6 GB o más).` : "");
  }
  /** 3.43: el creador de imágenes del celular se maneja hablando (sin ir a Ajustes).
      → {ie: "descargar"|"cancelar"|"estado"|"probar"|"borrar"|"modo"|"calidad"|"estudio", modo?, calidad?} | null */
  const CREADOR = "(?:el\\s+)?(?:creador|generador|modelo|motor)\\s+de\\s+imagenes(?:\\s+(?:sin internet|del celular|en (?:el |mi )?celular))?";
  function estudioIntent(text) {
    const t = norm(text).replace(/^(?:jarvis|oye jarvis|por favor)\s+/, "").replace(/\s+por favor$/, "");
    let m;
    if (new RegExp(`^(?:descarga|baja|instala|activa)(?:me)?\\s+${CREADOR}$`).test(t)) return { ie: "descargar" };
    if (new RegExp(`^(?:cancela|para|deten)\\s+(?:la\\s+)?descarga\\s+(?:del\\s+)?(?:creador|generador|modelo)\\s+de\\s+imagenes$`).test(t)) return { ie: "cancelar" };
    if (new RegExp(`^(?:prueba|proba|ensaya)\\s+${CREADOR}$`).test(t)) return { ie: "probar" };
    if (new RegExp(`^(?:borra|elimina|quita|desinstala)\\s+${CREADOR}$`).test(t)) return { ie: "borrar" };
    if (new RegExp(`^(?:como (?:esta|va)|estado de(?:l)?|que pasa con)\\s+${CREADOR}$`).test(t)) return { ie: "estado" };
    if (/^(?:quiero\s+)?(?:crear|hacer|generar|pintar)\s+imagenes\s+(?:sin internet|offline)$|^(?:puedes|se puede|podes|sabes)\s+(?:crear|hacer|generar|pintar)\s+imagenes\s+(?:sin internet|en el celular|en mi celular|offline)$/.test(t)) return { ie: "estado" };
    // dónde se pintan
    if (/^(?:crea|haz|pinta|genera)(?:me)?\s+(?:las\s+|mis\s+)?imagenes\s+(?:siempre\s+)?(?:en (?:mi|el) celular|sin internet|sin la nube|en privado)$|^(?:las\s+)?imagenes\s+siempre\s+en (?:mi|el) celular$|^usa (?:siempre )?(?:mi|el) celular para (?:las |crear |hacer )?imagenes$/.test(t)) return { ie: "modo", modo: "siempre" };
    if (/^(?:crea|haz|pinta|genera)(?:me)?\s+(?:las\s+|mis\s+)?imagenes\s+(?:siempre\s+)?en la nube$|^usa (?:siempre )?la nube para (?:las |crear |hacer )?imagenes$|^(?:no uses|no use) (?:mi|el) celular para (?:las )?imagenes$/.test(t)) return { ie: "modo", modo: "nunca" };
    if (/^(?:las\s+)?imagenes en (?:modo )?automatico$|^(?:crea|haz|pinta)(?:me)?\s+(?:las\s+)?imagenes en automatico$/.test(t)) return { ie: "modo", modo: "respaldo" };
    // calidad
    if ((m = t.match(/^(?:pon(?:me)?\s+)?(?:la\s+)?calidad\s+(?:de\s+(?:las\s+)?imagenes\s+)?(?:en\s+)?(rapida|normal|media|detallada|alta|maxima|baja)$|^(?:imagenes|pinta las imagenes)\s+(?:mas\s+)?(rapidas|detalladas)$/))) {
      const q = m[1] || m[2];
      return { ie: "calidad", calidad: /rapid|baja/.test(q) ? "rapida" : /detallad|alta|maxima/.test(q) ? "detallada" : "normal" };
    }
    if (/^(?:abre\s+)?(?:el\s+)?estudio de imagenes$/.test(t)) return { ie: "estudio" };
    return null;
  }
  /** Cómo se llama cada modo, para contarlo. */
  const MODOS = { respaldo: "✨ Automático (en el celular solo si no hay internet o fallan las de la nube)", siempre: "📱 Siempre en tu celular (nada sale a internet)", nunca: "☁️ En la nube" };
  /** En el estudio: [clave del estudio, nombre, modo guardado] */
  const DONDE = [["auto", "✨ Automático", "respaldo"], ["nube", "☁️ Nube", "nunca"], ["celular", "📱 Mi celular", "siempre"]];
  const dondeDe = (modo) => (DONDE.find((x) => x[2] === (modo || "respaldo")) || DONDE[0])[0];
  /** Lo que muestra el botón 🎨 de arriba mientras trabaja. */
  function insignia(o) {
    if (o && o.bajando) return o.p >= 0 ? `${o.p}%` : "⬇";
    if (o && o.pintando) return o.pasos ? `${Math.min(o.paso || 0, o.pasos)}/${o.pasos}` : "…";
    return "";
  }

  const API = { norm, MODELO, CALIDADES, pasosDe, TAM, tamDe, NEGATIVO, orden, localDe, enIngles, promptLocal, ESTILO_EN, avanceTexto, estadoTexto, estudioIntent, MODOS, DONDE, dondeDe, insignia };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else root.JL28 = API;
})(typeof window !== "undefined" ? window : globalThis);
