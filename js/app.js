// Piedra Sheikah: pantallas y flujo principal.
import { EVENTOS, REGIONES, eventoDeQR } from "./eventos.js";
import * as estado from "./estado.js";
import { reproducir, detener, siBloqueado } from "./audio.js";
import { abrirPanel } from "./admin.js";
import { abrirEscaner, cerrarEscaner, alternarLuz } from "./escaner.js";
import { prepararTeclado, limpiarTeclado } from "./teclado.js";
import { prepararSensor, iniciarSensor, cerrarSensor, forzarHallazgo } from "./sensor.js";
import * as gps from "./gps.js";

const $ = (id) => document.getElementById(id);
const PANTALLAS = ["pantalla-dormida", "pantalla-inicio", "pantalla-audio", "pantalla-escaner", "pantalla-teclado", "pantalla-sensor"];

export const VERSION = self.APP_VERSION;
export let registroSW = null;

// ---------- Pantallas ----------
let actual = null;
export function mostrar(id) {
  if (actual === "pantalla-escaner" && id !== actual) { cerrarEscaner(); $("aviso").hidden = true; }
  if (actual === "pantalla-teclado" && id !== actual) limpiarTeclado();
  if (actual === "pantalla-sensor" && id !== actual) cerrarSensor();
  actual = id;
  for (const p of PANTALLAS) $(p).hidden = p !== id;
  if (id === "pantalla-inicio") pintarInicio();
}

function pintarInicio() {
  const e = estado.leer();
  $("txt-region").textContent = REGIONES[e.region] || "";
  const lider = e.lideres[e.region];
  $("txt-lider").textContent = lider ? "Líder: " + lider : "";
  $("btn-sensor").hidden = !e.desbloqueado.includes("sensor") || e.cofreEncontrado;
  $("btn-repetir").hidden = !e.ultimoEvento;
}

let avisoTimer = null;
export function aviso(texto, ms = 2600) {
  const a = $("aviso");
  a.textContent = texto;
  a.hidden = false;
  clearTimeout(avisoTimer);
  avisoTimer = setTimeout(() => { a.hidden = true; }, ms);
}

// ---------- Eventos (QR, runas, botones) ----------
let eventoEnCurso = 0;

// forzar (desde el panel de adultos): cuenta como nuevo aunque ya se haya usado.
export async function ejecutarEvento(id, { repetir = false, forzar = false } = {}) {
  const ev = EVENTOS[id];
  if (!ev) return;
  const turno = ++eventoEnCurso;

  // Un QR o código ya usado solo repite su audio: no cambia de región ni vuelve a elegir líder.
  const yaUsado = estado.leer().usados.includes(id);
  if (yaUsado && !forzar) repetir = true;

  if (!repetir) {
    const usados = estado.leer().usados;
    const cambios = { ultimoEvento: id, usados: yaUsado ? usados : [...usados, id] };
    if (ev.region) cambios.region = ev.region;
    estado.cambiar(cambios);
    if (ev.desbloquea) estado.desbloquear(ev.desbloquea);
    gpsDelJuego();
  }

  $("txt-personaje").textContent = ev.personaje || "";
  $("txt-recordar").textContent = ev.recordar || "";
  $("txt-recordar").hidden = !ev.recordar;
  $("btn-continuar").hidden = true;
  mostrar("pantalla-audio");

  if (ev.audio) {
    $("ondas").classList.add("hablando");
    try {
      await reproducir(ev.audio);
    } catch (err) {
      aviso("No se pudo reproducir: " + err.message, 5000);
    }
    $("ondas").classList.remove("hablando");
  }
  if (turno !== eventoEnCurso) return; // otro evento tomó la pantalla

  // Si hay algo que recordar, se queda en pantalla hasta que toquen Continuar.
  if (ev.recordar) {
    $("btn-continuar").hidden = false;
  } else {
    mostrar("pantalla-inicio");
  }
  // Etapa 4: aquí se elige al líder cuando ev.region y no es repetición.
}

// ---------- Escáner y runas ----------
async function iniciarEscaneo() {
  detener();
  mostrar("pantalla-escaner");
  try {
    await abrirEscaner(alLeerQR);
  } catch (e) {
    if (actual !== "pantalla-escaner") return; // ya salieron
    mostrar("pantalla-inicio");
    aviso(e.name === "NotAllowedError"
      ? "La Piedra no tiene permiso de usar la cámara. Usen las runas del letrero."
      : "No se pudo abrir la cámara. Usen las runas del letrero.", 5000);
  }
}

let ultimoAjeno = 0;
function alLeerQR(texto) {
  const id = eventoDeQR(texto);
  if (!id) {
    // Un QR que no es de la Piedra: se avisa (sin repetir el aviso a cada cuadro) y se sigue buscando.
    if (Date.now() - ultimoAjeno > 4000) aviso("Ese símbolo no es de la Piedra Sheikah.");
    ultimoAjeno = Date.now();
    return false;
  }
  try { navigator.vibrate && navigator.vibrate(80); } catch {}
  ejecutarEvento(id);
  return true;
}

function abrirRunas() {
  detener();
  limpiarTeclado();
  mostrar("pantalla-teclado");
}

// ---------- Sensor ----------
// El GPS escucha en silencio mientras estén en el desierto y no hayan encontrado el cofre,
// así ya está ubicado cuando escriban DUNA.
function gpsDelJuego() {
  const e = estado.leer();
  if (e.region === "desierto" && !e.cofreEncontrado) gps.pedir("juego");
  else gps.soltar("juego");
}

export function abrirSensor({ simulacion = false } = {}) {
  detener();
  mostrar("pantalla-sensor");
  iniciarSensor({ simulacion });
}

// Panel de adultos: el cofre vuelve a "no encontrado" (al grabar uno nuevo o con "Reactivar el
// sensor"). Con desbloquear, el botón Sensor aparece aunque no hayan escrito DUNA.
export function reactivarSensor({ desbloquear = false } = {}) {
  estado.cambiar({ cofreEncontrado: false });
  if (desbloquear) estado.desbloquear("sensor");
  gpsDelJuego();
  pintarInicio();
}

// "Forzar llegada" del panel de adultos.
export function forzarLlegada() {
  detener();
  mostrar("pantalla-sensor");
  forzarHallazgo();
}

function alHallarCofre({ simulado }) {
  if (!simulado) {
    estado.cambiar({ cofreEncontrado: true });
    gpsDelJuego();
  }
  // El ojo se queda encendido un momento y luego regresa al inicio (sin el botón Sensor).
  setTimeout(() => { if (actual === "pantalla-sensor") mostrar("pantalla-inicio"); }, 4500);
}

// Si la app se va al fondo con la cámara abierta, se apaga la cámara.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden" && actual === "pantalla-escaner") mostrar("pantalla-inicio");
});

// ---------- Arranque ----------
function arrancarPiedra() {
  siBloqueado((reintentar) => {
    $("tocar-audio").hidden = false;
    $("btn-tocar-audio").onclick = () => { $("tocar-audio").hidden = true; reintentar(); };
  });

  $("btn-despertar").addEventListener("click", () => {
    estado.cambiar({ despierta: true });
    mantenerPantallaEncendida();
    ejecutarEvento("DESPERTAR");
  });

  $("btn-continuar").addEventListener("click", () => { detener(); mostrar("pantalla-inicio"); });
  $("btn-repetir").addEventListener("click", () => {
    const id = estado.leer().ultimoEvento;
    if (id) ejecutarEvento(id, { repetir: true });
  });
  $("btn-escanear").addEventListener("click", iniciarEscaneo);
  $("btn-escaner-volver").addEventListener("click", () => mostrar("pantalla-inicio"));
  $("btn-escaner-runas").addEventListener("click", abrirRunas);
  $("btn-luz").addEventListener("click", alternarLuz);

  prepararTeclado((id) => ejecutarEvento(id));
  $("btn-runas").addEventListener("click", abrirRunas);
  $("btn-teclado-volver").addEventListener("click", () => mostrar("pantalla-inicio"));
  $("btn-camara").addEventListener("click", () => aviso("La Cámara Sheikah llega en la etapa 4."));
  prepararSensor({ alHallar: alHallarCofre, alAvisar: aviso });
  $("btn-sensor").addEventListener("click", () => abrirSensor());
  $("btn-sensor-volver").addEventListener("click", () => mostrar("pantalla-inicio"));

  presionLarga($("zona-secreta"), 3000, () => abrirPanel());

  gpsDelJuego();
  if (estado.leer().despierta) {
    mantenerPantallaEncendida();
    mostrar("pantalla-inicio");
  } else {
    mostrar("pantalla-dormida");
  }
}

function arrancarSurface() {
  document.title = "Piedra Sheikah — Surface";
  mostrar("pantalla-dormida");
  document.querySelector("#pantalla-dormida .leyenda").textContent = "Modo Surface: llega en la etapa 5";
  $("btn-despertar").disabled = true;
  presionLarga($("zona-secreta"), 3000, () => abrirPanel());
}

// ---------- Utilidades ----------
// Presión larga tolerante: el dedo puede moverse un poco sin cancelar. Mientras cuenta,
// el elemento lleva la clase "presionando" (muestra un anillo que se llena).
export function presionLarga(el, ms, fn) {
  const TOLERANCIA = 45; // px que el dedo puede moverse
  let t = null, x0 = 0, y0 = 0, id = null;
  el.style.setProperty("--duracion", ms + "ms");
  const cancelar = () => {
    clearTimeout(t); t = null; id = null;
    el.classList.remove("presionando");
  };
  el.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    cancelar();
    id = e.pointerId; x0 = e.clientX; y0 = e.clientY;
    try { el.setPointerCapture(id); } catch {}
    el.classList.add("presionando");
    t = setTimeout(() => { cancelar(); fn(); }, ms);
  });
  el.addEventListener("pointermove", (e) => {
    if (e.pointerId === id && Math.hypot(e.clientX - x0, e.clientY - y0) > TOLERANCIA) cancelar();
  });
  el.addEventListener("pointerup", cancelar);
  el.addEventListener("pointercancel", cancelar);
  el.addEventListener("contextmenu", (e) => e.preventDefault());
}

let candado = null;
async function mantenerPantallaEncendida() {
  try {
    if ("wakeLock" in navigator && !candado) {
      candado = await navigator.wakeLock.request("screen");
      candado.addEventListener("release", () => { candado = null; });
    }
  } catch { /* sin permiso: no pasa nada */ }
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && estado.leer().despierta) mantenerPantallaEncendida();
});

// Pide que Android no borre la caché si falta espacio. Chrome decide solo, sin preguntar:
// suele concederlo a la app instalada. Se pide en cada arranque; regresa true si quedó fijo.
export async function pedirAlmacenamientoFijo() {
  try {
    if (!navigator.storage || !navigator.storage.persist) return false;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

async function registrarSW() {
  if (!("serviceWorker" in navigator)) return;
  try {
    // updateViaCache "none": al buscar versión nueva, sw.js y version.js se piden siempre frescos
    // (si no, GitHub Pages deja que el celular use una copia de hasta 10 minutos).
    registroSW = await navigator.serviceWorker.register("sw.js", { updateViaCache: "none" });
    // Avisa (al panel) cada vez que cambia el estado de una actualización.
    const avisar = () => document.dispatchEvent(new Event("actualizacion"));
    registroSW.addEventListener("updatefound", () => {
      avisar();
      const sw = registroSW.installing;
      if (sw) sw.addEventListener("statechange", avisar);
    });
    // Si hay internet, revisa si hay versión nueva al abrir.
    if (navigator.onLine) registroSW.update().catch(() => {});
  } catch (e) {
    console.warn("No se pudo registrar el service worker", e);
  }
}

const modoSurface = new URLSearchParams(location.search).get("modo") === "surface";
registrarSW();
pedirAlmacenamientoFijo();
if (modoSurface) arrancarSurface(); else arrancarPiedra();
