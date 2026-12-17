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
function fail(message) {
  if (failed) return;
  failed = true;
  menu.hidden = false;
  loading.hidden = false;
  progress.hidden = true;
  statusText.textContent = message;
  document.querySelector("#retry").hidden = false;
}
play.onclick = async () => {
  play.hidden = true;
  loading.hidden = false;
  if (!document.createElement("canvas").getContext("webgl2")) {
    fail("Este navegador necesita WebGL 2. Probá con otro o descargá el juego para Windows.");
    return;
  }
  try {
    // Igual que Unity y DinoMobile.jslib, incluido el iPad que se presenta como Mac.
    const mobile = canvas.hasAttribute("data-lite") || navigator.userAgentData?.mobile ||
      /Mobile|Android|iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (navigator.maxTouchPoints > 0 && (window.matchMedia("(pointer: coarse)").matches || /Macintosh/.test(navigator.userAgent)));
    const build = mobile ? "Mobile/WebGL" : "Build/WebGL";
    const file = extension => build + "." + extension + "?v=" + version;
    await new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.onload = resolve;
      script.onerror = reject;
      script.src = file("loader.js");
      document.head.appendChild(script);
    });
    await createUnityInstance(canvas, {
      dataUrl: file("data.unityweb"),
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
    if (failed) return;
    controls.close();
    menu.hidden = true;
    canvas.focus();
  } catch (error) {
    console.error(error);
    fail("No se pudo cargar el juego. Revisá tu conexión e intentá de nuevo.");
  }
};
