// Cámara Sheikah: fotos del equipo, hasta 5 por región, guardadas limpias dentro de la app.
// Cámara de atrás por defecto, botón para voltearla y temporizador de 3 s.
import * as fotos from "./fotos.js";
import { REGIONES } from "./eventos.js";

const $ = (id) => document.getElementById(id);

let stream = null;
let frente = false;          // false: cámara de atrás
let temporizador = false;
let ocupado = false;         // tomando una foto o contando
let sesion = 0;
let region = "establo";
let alAvisarFn = null;
let alGuardarFn = null;

export function prepararCamara({ alAvisar, alGuardar }) {
  alAvisarFn = alAvisar;
  alGuardarFn = alGuardar;
  $("btn-disparo").addEventListener("click", disparar);
  $("btn-voltear").addEventListener("click", () => { if (ocupado) return; frente = !frente; encender(); });
  $("btn-temporizador").addEventListener("click", () => {
    temporizador = !temporizador;
    $("btn-temporizador").classList.toggle("activo", temporizador);
  });
  // Flechas para cambiar la región de la foto (por ejemplo, a "Final").
  $("btn-region-antes").addEventListener("click", () => moverRegion(-1));
  $("btn-region-despues").addEventListener("click", () => moverRegion(1));
}

export async function abrirCamara(regionInicial) {
  region = regionInicial;
  ocupado = false;
  $("camara-mini").hidden = true;
  pintar();
  await encender();
}

export function cerrarCamara() {
  sesion++;
  ocupado = false;
  $("cuenta-atras").hidden = true;
  if (stream) { for (const t of stream.getTracks()) t.stop(); stream = null; }
  $("video-camara").srcObject = null;
}

async function encender() {
  if (stream) { for (const t of stream.getTracks()) t.stop(); stream = null; }
  const mia = ++sesion;
  const video = $("video-camara");
  video.classList.toggle("espejo", frente);
  try {
    const s = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: frente ? "user" : "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
    });
    if (mia !== sesion) { for (const t of s.getTracks()) t.stop(); return; }
    stream = s;
    video.srcObject = s;
    await video.play();
  } catch (e) {
    if (mia !== sesion) return;
    alAvisarFn && alAvisarFn(e.name === "NotAllowedError"
      ? "La Piedra no tiene permiso de usar la cámara."
      : "No se pudo abrir la cámara.", 5000);
  }
}

function moverRegion(paso) {
  if (ocupado) return;
  const i = fotos.ORDEN_FOTOS.indexOf(region);
  const j = Math.max(0, Math.min(fotos.ORDEN_FOTOS.length - 1, i + paso));
  if (j === i) return;
  region = fotos.ORDEN_FOTOS[j];
  pintar();
}

function pintar() {
  $("camara-region").textContent = REGIONES[region] || region;
  const n = fotos.cuenta(region);
  $("camara-cuenta").textContent = n + " / " + fotos.MAX_POR_REGION;
  $("btn-disparo").disabled = n >= fotos.MAX_POR_REGION;
  $("btn-region-antes").disabled = region === fotos.ORDEN_FOTOS[0];
  $("btn-region-despues").disabled = region === fotos.ORDEN_FOTOS[fotos.ORDEN_FOTOS.length - 1];
}

async function disparar() {
  if (ocupado || !stream) return;
  if (fotos.cuenta(region) >= fotos.MAX_POR_REGION) {
    alAvisarFn && alAvisarFn("Ya hay " + fotos.MAX_POR_REGION + " fotos de esta región.");
    return;
  }
  ocupado = true;
  const mia = sesion;
  if (temporizador) {
    const c = $("cuenta-atras");
    c.hidden = false;
    for (const n of [3, 2, 1]) {
      c.textContent = n;
      c.animate([{ transform: "scale(1.4)", opacity: 0.4 }, { transform: "scale(1)", opacity: 1 }], { duration: 300 });
      tono(880, 0.12, 0.3);
      await esperar(1000);
      if (mia !== sesion) return;
    }
    c.hidden = true;
  }
  try {
    // Primero se congela el cuadro y suena el destello (al instante); la conversión a JPEG,
    // que en el celular tarda un momento, va después.
    const lienzo = congelar();
    destello();
    const blob = await aJPEG(lienzo);
    if (mia !== sesion) return;
    await fotos.guardar(region, blob);
    mostrarMiniatura(blob);
    alGuardarFn && alGuardarFn(region);
  } catch (e) {
    alAvisarFn && alAvisarFn("No se pudo guardar la foto: " + e.message, 5000);
  }
  ocupado = false;
  pintar();
}

// Copia el cuadro actual completo de la cámara (sin espejo aunque sea la frontal).
function congelar() {
  const video = $("video-camara");
  const w = video.videoWidth, h = video.videoHeight;
  if (!w || !h) throw new Error("la cámara todavía no está lista");
  const lienzo = document.createElement("canvas");
  lienzo.width = w;
  lienzo.height = h;
  lienzo.getContext("2d").drawImage(video, 0, 0, w, h);
  return lienzo;
}

function aJPEG(lienzo) {
  return new Promise((ok, mal) => lienzo.toBlob((b) => (b ? ok(b) : mal(new Error("sin imagen"))), "image/jpeg", 0.9));
}

function destello() {
  const d = $("destello");
  d.hidden = false;
  d.animate([{ opacity: 0.95 }, { opacity: 0 }], { duration: 450, easing: "ease-out" }).onfinish = () => { d.hidden = true; };
  // Sonido Sheikah: dos notas que suben, cristalinas.
  tono(1319, 0.25, 0.25);
  tono(1976, 0.4, 0.2, 0.09);
  try { navigator.vibrate && navigator.vibrate(60); } catch {}
}

let urlMini = null;
function mostrarMiniatura(blob) {
  const m = $("camara-mini");
  if (urlMini) URL.revokeObjectURL(urlMini);
  urlMini = URL.createObjectURL(blob);
  m.src = urlMini;
  m.hidden = false;
  m.animate([{ transform: "scale(2.2)", opacity: 0 }, { transform: "scale(1)", opacity: 1 }], { duration: 350, easing: "ease-out" });
}

const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

let ctx = null;
function tono(frec, dur, vol, desfase = 0) {
  try {
    ctx = ctx || new AudioContext();
    if (ctx.state === "suspended") ctx.resume();
    const t = ctx.currentTime + 0.01 + desfase;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.value = frec;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  } catch {}
}
