// Escáner de QR de la Piedra Sheikah. Usa el BarcodeDetector de Chrome (Android lo trae);
// si no existe o falla, usa jsQR (lib/jsQR.js, guardado en el celular).

const $ = (id) => document.getElementById(id);

let stream = null;
let corriendo = false;
let detector = null;      // BarcodeDetector, o null si se usa jsQR
let lienzo = null, ctx = null;
let linterna = false;
let alLeer = null;        // (texto) => true si el código sirvió y hay que cerrar
let sesion = 0;           // cambia cada vez que se cierra el escáner

// Qué lector se usará: "BarcodeDetector" o "jsQR".
export async function motorQR() {
  try {
    if ("BarcodeDetector" in window && (await BarcodeDetector.getSupportedFormats()).includes("qr_code")) return "BarcodeDetector";
  } catch {}
  return "jsQR";
}

let promesaJsQR = null;
function cargarJsQR() {
  if (window.jsQR) return Promise.resolve();
  if (!promesaJsQR) {
    promesaJsQR = new Promise((ok, mal) => {
      const s = document.createElement("script");
      s.src = "lib/jsQR.js";
      s.onload = ok;
      s.onerror = () => { promesaJsQR = null; mal(new Error("No se pudo cargar jsQR")); };
      document.head.appendChild(s);
    });
  }
  return promesaJsQR;
}

// Abre la cámara y busca códigos. Lanza un error con .name "NotAllowedError" si no hay permiso.
export async function abrirEscaner(fn) {
  cerrarEscaner();
  const mia = sesion;
  const video = $("video-escaner");

  detector = null;
  if ((await motorQR()) === "BarcodeDetector") detector = new BarcodeDetector({ formats: ["qr_code"] });
  else await cargarJsQR();

  const s = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
  });
  // Si salieron del escáner mientras la cámara abría, se apaga y no se sigue.
  if (mia !== sesion) { for (const t of s.getTracks()) t.stop(); return; }
  stream = s;
  alLeer = fn;
  video.srcObject = stream;
  await video.play();
  if (mia !== sesion) return;

  // Botón de luz solo si el celular deja prender la linterna desde la cámara.
  const pista = stream.getVideoTracks()[0];
  const caps = pista && pista.getCapabilities ? pista.getCapabilities() : {};
  linterna = false;
  $("btn-luz").hidden = !caps.torch;
  $("btn-luz").classList.remove("activo");

  corriendo = true;
  ciclo(mia);
}

export function cerrarEscaner() {
  sesion++;
  corriendo = false;
  alLeer = null;
  if (stream) {
    for (const t of stream.getTracks()) t.stop();
    stream = null;
  }
  const video = $("video-escaner");
  if (video) video.srcObject = null;
}

export async function alternarLuz() {
  const pista = stream && stream.getVideoTracks()[0];
  if (!pista) return;
  linterna = !linterna;
  try {
    await pista.applyConstraints({ advanced: [{ torch: linterna }] });
    $("btn-luz").classList.toggle("activo", linterna);
  } catch {
    linterna = false;
  }
}

async function ciclo(mia) {
  if (!corriendo || mia !== sesion) return;
  const video = $("video-escaner");
  let texto = null;
  if (video.readyState >= 2) {
    try {
      if (detector) {
        const r = await detector.detect(video);
        if (r.length) texto = r[0].rawValue;
      } else {
        texto = leerConJsQR(video);
      }
    } catch (e) {
      // Si BarcodeDetector falla, se cambia a jsQR para el resto de la sesión.
      if (detector) {
        console.warn("BarcodeDetector falló; uso jsQR", e);
        detector = null;
        try { await cargarJsQR(); } catch {}
      }
    }
  }
  if (!corriendo || mia !== sesion) return;
  if (texto && alLeer && alLeer(texto)) return;
  setTimeout(() => ciclo(mia), 120);
}

function leerConJsQR(video) {
  if (!window.jsQR) return null;
  const escala = Math.min(1, 720 / Math.max(video.videoWidth, video.videoHeight));
  const w = Math.round(video.videoWidth * escala), h = Math.round(video.videoHeight * escala);
  if (!w || !h) return null;
  if (!lienzo) {
    lienzo = document.createElement("canvas");
    ctx = lienzo.getContext("2d", { willReadFrequently: true });
  }
  lienzo.width = w; lienzo.height = h;
  ctx.drawImage(video, 0, 0, w, h);
  const r = window.jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: "dontInvert" });
  return r ? r.data : null;
}
