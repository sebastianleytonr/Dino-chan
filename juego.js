"use strict";
const version = new URL(document.currentScript.src).searchParams.get("v");
const canvas = document.querySelector("#unity-canvas");
const play = document.querySelector("#play");
const menu = document.querySelector("#menu");
const loading = document.querySelector("#loading");
const statusText = document.querySelector("#status");
const progress = document.querySelector("#progress");
const fullscreen = document.querySelector("#fullscreen");
const controls = document.querySelector("#controls");

document.querySelector("#help").onclick = () => controls.showModal();
if (document.fullscreenEnabled) {
  fullscreen.hidden = false;
  fullscreen.onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch (error) { console.warn(error); }
  };
  document.addEventListener("fullscreenchange", () => {
    fullscreen.title = document.fullscreenElement ? "Salir de pantalla completa" : "Pantalla completa";
    fullscreen.setAttribute("aria-label", fullscreen.title);
  });
}
canvas.addEventListener("contextmenu", e => e.preventDefault());
canvas.addEventListener("wheel", e => e.preventDefault(), {passive:false});

let failed = false;
// Las cinco operaciones que valida testWasm2023Supported de Unity 6000.3.
// Módulos mínimos en memoria. No necesitan red, permisos ni ejecutar el juego.
function supportsWasm2023() {
  try {
    if (typeof WebAssembly !== "object" || typeof WebAssembly.validate !== "function" ||
        typeof WebAssembly.Table !== "function" || typeof BigInt64Array !== "function" ||
        typeof BigInt !== "function") return false;
    const header = [0,97,115,109,1,0,0,0,1,4,1,96,0,0,3,2,1,0];
    return [
      [5,3,1,0,1,10,13,1,11,0,65,0,65,0,65,1,252,11,0,11], // memory.fill
      [10,11,1,9,1,1,125,32,0,252,0,26,11],                 // i32.trunc_sat_f32_s
      [10,10,1,8,1,1,126,32,0,194,26,11],                   // i64.extend8_s
      [10,9,1,7,0,65,0,253,15,26,11],                       // SIMD
      [10,10,1,8,0,6,64,1,25,1,11,11]                       // excepciones
    ].every(body => WebAssembly.validate(new Uint8Array(header.concat(body))));
  } catch {
    return false;
  }
}

function fail(message) {
  if (failed) return;
  failed = true;
  menu.hidden = false;
  loading.hidden = false;
  progress.hidden = true;
  statusText.textContent = message;
  document.querySelector("#retry").hidden = false;
}
const startGame = async () => {
  if (play.disabled) return;
  play.hidden = true;
  loading.hidden = false;
  const gl = document.createElement("canvas").getContext("webgl2");
  if (!gl) {
    fail("Este navegador necesita WebGL 2. Probá con otro o descargá el juego para Windows.");
    return;
  }
  try {
    // Igual que Unity y DinoMobile.jslib, incluido el iPad que se presenta como Mac.
    const mobile = canvas.hasAttribute("data-lite") || navigator.userAgentData?.mobile ||
      /Mobile|Android|iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (navigator.maxTouchPoints > 0 && (window.matchMedia("(pointer: coarse)").matches || /Macintosh/.test(navigator.userAgent)));
    const modern = supportsWasm2023() && !new URLSearchParams(location.search).has("compat");
    const folder = (mobile ? "Mobile" : "Build") + (modern ? "2023" : "");
    const build = folder + "/WebGL";
    // En móviles sin ASTC se conserva el código moderno y solo cambia el paquete de datos.
    const etc = mobile && modern && !gl.getExtension("WEBGL_compressed_texture_astc");
    const lose = gl.getExtension("WEBGL_lose_context");
    if (lose) lose.loseContext();
    const file = extension => build + "." + extension + "?v=" + version;
    await new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.onload = resolve;
      script.onerror = reject;
      script.src = file("loader.js");
      document.head.appendChild(script);
    });
    await createUnityInstance(canvas, {
      dataUrl: file(etc ? "etc2.data.unityweb" : "data.unityweb"),
      frameworkUrl: file("framework.js.unityweb"),
      codeUrl: file("wasm.unityweb"),
      streamingAssetsUrl: "StreamingAssets",
      companyName: "DefaultCompany",
      productName: "Dino-chan",
      productVersion: version,
      devicePixelRatio: Math.min(window.devicePixelRatio || 1, mobile ? 1 : 1.5),
      showBanner: (message, type) => {
        if (type === "error") {
          console.error(message);
          fail("No se pudo iniciar el juego. Recargá la página o probá la versión para Windows.");
        } else console.warn(message);
      }
    }, fraction => {
      if (failed) return;
      const percent = Math.round(fraction * 100);
      progress.value = percent;
      statusText.textContent = percent >= 90 ? "Preparando el bosque…" : "Cargando… " + percent + "%";
    });
    // URP necesita un primer cuadro antes del dibujo auxiliar de Coman Pan.
    // Mantener la portada durante ese trabajo, sin añadir una espera fija.
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    if (failed) return;
    controls.close();
    menu.hidden = true;
    canvas.focus();
  } catch (error) {
    console.error(error);
    fail("No se pudo cargar el juego. Revisá tu conexión e intentá de nuevo.");
  }
};

// La fecha de la portada incluye la zona horaria del estreno.
const premiere = document.querySelector("#premiere");
const opensAt = Date.parse(document.querySelector("#premiere time").dateTime);
const clockError = document.querySelector("#clock-error");
async function checkPremiere() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    // Consultar el servidor sin reutilizar la fecha de una respuesta en caché.
    const response = await fetch("index.html?reloj=" + Math.random(), {
      method: "HEAD", cache: "no-store", signal: controller.signal
    });
    const now = Date.parse(response.headers.get("Date"));
    if (!response.ok || !Number.isFinite(now) || !Number.isFinite(opensAt)) {
      throw new Error("Hora no disponible");
    }
    clockError.hidden = true;
    if (now < opensAt) {
      setTimeout(checkPremiere, Math.min(opensAt - now, 2147483647));
      return;
    }
    premiere.hidden = true;
    play.onclick = startGame;
    play.disabled = false;
    play.hidden = false;
    const download = document.querySelector("#windows");
    download.href = download.dataset.href;
    download.hidden = false;
    document.querySelector(".quality").hidden = false;
  } catch {
    clockError.hidden = false;
    setTimeout(checkPremiere, 15000);
  } finally {
    clearTimeout(timeout);
  }
}
checkPremiere();
