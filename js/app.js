// Piedra Sheikah: pantallas y flujo principal.
import { EVENTOS, REGIONES, REGIONES_CON_LIDER, AUDIO_LIDER, PASOS_FINAL, SURFACE, eventoDeQR } from "./eventos.js";
import * as estado from "./estado.js";
import { reproducir, detener, siBloqueado } from "./audio.js";
import { abrirPanel } from "./admin.js";
import { abrirEscaner, cerrarEscaner, alternarLuz } from "./escaner.js";
import { prepararTeclado, limpiarTeclado } from "./teclado.js";
import { prepararSensor, iniciarSensor, cerrarSensor, forzarHallazgo } from "./sensor.js";
import * as gps from "./gps.js";
import { elegirLider, prepararRuleta, girarRuleta, detenerRuleta, revelarLider } from "./lider.js";
import { prepararCamara, abrirCamara, cerrarCamara } from "./camara.js";
import * as fotos from "./fotos.js";
import * as imagenes from "./imagenes.js";
import { prepararCompendio, abrirCompendio, cerrarCompendio } from "./compendio.js";
import * as escena from "./escena.js";

const $ = (id) => document.getElementById(id);
const PANTALLAS = ["pantalla-dormida", "pantalla-inicio", "pantalla-audio", "pantalla-escaner", "pantalla-teclado", "pantalla-sensor", "pantalla-lider", "pantalla-camara", "pantalla-compendio", "pantalla-surface"];

export const VERSION = self.APP_VERSION;
export let registroSW = null;

// ---------- Pantallas ----------
let actual = null;
export function mostrar(id) {
  if (actual === "pantalla-escaner" && id !== actual) { cerrarEscaner(); $("aviso").hidden = true; }
  if (actual === "pantalla-teclado" && id !== actual) limpiarTeclado();
  if (actual === "pantalla-sensor" && id !== actual) cerrarSensor();
  if (actual === "pantalla-lider" && id !== actual) { detenerRuleta(); detener(); }
  if (actual === "pantalla-camara" && id !== actual) cerrarCamara();
  if (actual === "pantalla-compendio" && id !== actual) cerrarCompendio();
  actual = id;
  for (const p of PANTALLAS) $(p).hidden = p !== id;
  if (id === "pantalla-inicio") pintarInicio();
}

export function pintarInicio() {
  if (modoSurface) return;
  const e = estado.leer();
  $("txt-region").textContent = REGIONES[e.region] || "";
  const lider = e.lideres[e.region];
  $("txt-lider").textContent = lider ? "Líder: " + lider : "";
  $("btn-sensor").hidden = !e.desbloqueado.includes("sensor") || e.cofreEncontrado;
  $("btn-repetir").hidden = !e.ultimoEvento;
  // La Cámara brilla mientras la región actual no tenga fotos.
  $("btn-camara").classList.toggle("brilla", e.despierta && fotos.cuenta(e.region) === 0);
  // Final: el botón discreto muestra solo el siguiente paso; después del 09 aparece el Compendio.
  const paso = siguientePasoFinal(e);
  $("btn-paso-final").hidden = !paso;
  if (paso) $("btn-paso-final").textContent = paso.texto;
  $("btn-compendio").hidden = !e.usados.includes("AHORA_HEROES");
}

// El siguiente paso del final: aparece después del QR del castillo (o si el panel ya disparó alguno).
export function siguientePasoFinal(e = estado.leer()) {
  const hecho = (p) => e.usados.includes(p.id);
  const empezado = e.desbloqueado.includes("ganon") || PASOS_FINAL.some(hecho);
  if (!empezado) return null;
  // El siguiente es el que va después del último hecho (si el panel se saltó alguno, no regresa).
  let ultimo = -1;
  PASOS_FINAL.forEach((p, k) => { if (hecho(p)) ultimo = k; });
  return PASOS_FINAL[ultimo + 1] || null;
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

  await hablar(ev);
  if (turno !== eventoEnCurso) return; // otro evento tomó la pantalla

  // Al llegar a una región con líder (no en repeticiones), después de la voz se elige al líder.
  const e = estado.leer();
  const conLider = !repetir && REGIONES_CON_LIDER.includes(ev.region) && !e.lideres[ev.region] && e.heroes.length > 0;

  // Si hay algo que recordar, se queda en pantalla hasta que toquen Continuar.
  if (ev.recordar) {
    liderPendiente = conLider ? ev.region : null;
    $("btn-continuar").hidden = false;
  } else if (conLider) {
    presentarLider(ev.region);
  } else {
    mostrar("pantalla-inicio");
  }
}

// Muestra la pantalla del personaje (nombre, imagen si está cargada, texto que recordar) y
// reproduce su audio. Regresa cuando el audio termina.
async function hablar({ personaje, audio, recordar }) {
  $("txt-personaje").textContent = personaje || "";
  $("txt-recordar").textContent = recordar || "";
  $("txt-recordar").hidden = !recordar;
  $("btn-continuar").hidden = true;
  // El narrador (10, 11) tiene su escena animada; los demás, su imagen si se cargó en este dispositivo.
  const conEscena = escena.iniciar(audio);
  if (!conEscena) escena.ocultar();
  const img = conEscena ? null : imagenes.urlDeAudio(audio);
  $("img-personaje").hidden = !img;
  if (img) $("img-personaje").src = img;
  $("pantalla-audio").classList.toggle("con-imagen", !!img);
  $("pantalla-audio").classList.toggle("con-escena", conEscena);
  mostrar("pantalla-audio");

  if (audio) {
    $("ondas").classList.add("hablando");
    try {
      await reproducir(audio);
    } catch (err) {
      aviso("No se pudo reproducir: " + err.message, 5000);
    }
    $("ondas").classList.remove("hablando");
  }
  if (conEscena) escena.soltar(); // se queda el último cuadro
}

// ---------- Compendio ----------
export function verCompendio() {
  detener();
  mostrar("pantalla-compendio");
  abrirCompendio();
}

// ---------- Líder ----------
let liderPendiente = null;

// Elige al líder de la región y lo presenta con la ruleta y el audio 03.
// otro: el panel pide otro líder (el anterior regresa a la lista y no vuelve a salir).
export async function presentarLider(region, { otro = false } = {}) {
  const e = estado.leer();
  if (!e.heroes.length) return;
  let heroes = e.heroes, ronda = e.rondaLideres, ultimo = e.ultimoLider;
  const anterior = e.lideres[region];
  if (otro && anterior) {
    ronda = ronda.filter((h) => h !== anterior);
    if (heroes.length > 1) heroes = heroes.filter((h) => h !== anterior);
    ultimo = anterior;
  }
  const r = elegirLider(heroes, ronda, ultimo);
  estado.cambiar({ lideres: { ...e.lideres, [region]: r.elegido }, rondaLideres: r.ronda, ultimoLider: r.elegido });

  const turno = ++eventoEnCurso;
  detener();
  mostrar("pantalla-lider");
  girarRuleta(REGIONES[region] || region);
  const inicio = Date.now();
  try { await reproducir(AUDIO_LIDER); } catch {}
  const falta = 3000 - (Date.now() - inicio); // la ruleta gira al menos 3 s
  if (falta > 0) await new Promise((ok) => setTimeout(ok, falta));
  if (turno !== eventoEnCurso || actual !== "pantalla-lider") return;
  revelarLider(r.elegido);
}

// El panel asigna un líder a mano.
export function asignarLider(region, nombre) {
  const e = estado.leer();
  const anterior = e.lideres[region];
  const ronda = e.rondaLideres.filter((h) => h !== anterior && h !== nombre);
  estado.cambiar({ lideres: { ...e.lideres, [region]: nombre }, rondaLideres: [...ronda, nombre], ultimoLider: nombre });
  pintarInicio();
}

// ---------- Cámara ----------
function abrirLaCamara() {
  detener();
  mostrar("pantalla-camara");
  abrirCamara(estado.leer().region); // siempre la región actual; las flechas solo valen mientras está abierta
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
  if (document.visibilityState === "hidden" && (actual === "pantalla-escaner" || actual === "pantalla-camara")) mostrar("pantalla-inicio");
});

// ---------- Arranque ----------
function siAndroidBloquea() {
  siBloqueado((reintentar) => {
    $("tocar-audio").hidden = false;
    $("btn-tocar-audio").onclick = () => { $("tocar-audio").hidden = true; reintentar(); };
  });
}

function arrancarPiedra() {
  siAndroidBloquea();

  $("btn-despertar").addEventListener("click", () => {
    estado.cambiar({ despierta: true });
    mantenerPantallaEncendida();
    ejecutarEvento("DESPERTAR");
  });

  $("btn-continuar").addEventListener("click", () => {
    detener();
    const region = liderPendiente;
    liderPendiente = null;
    if (region) presentarLider(region); else mostrar("pantalla-inicio");
  });
  prepararRuleta();
  $("btn-lider-continuar").addEventListener("click", () => mostrar("pantalla-inicio"));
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
  prepararCamara({
    alAvisar: aviso,
    alGuardar: () => {},
  });
  $("btn-camara").addEventListener("click", abrirLaCamara);
  $("btn-camara-volver").addEventListener("click", () => mostrar("pantalla-inicio"));
  fotos.preparar().then(() => { if (actual === "pantalla-inicio") pintarInicio(); });
  prepararSensor({ alHallar: alHallarCofre, alAvisar: aviso });
  $("btn-sensor").addEventListener("click", () => abrirSensor());
  $("btn-sensor-volver").addEventListener("click", () => mostrar("pantalla-inicio"));

  // Final y Compendio.
  presionLarga($("btn-paso-final"), 1000, () => {
    const paso = siguientePasoFinal();
    if (paso) ejecutarEvento(paso.id);
  });
  prepararCompendio({ alSalir: () => mostrar("pantalla-inicio") });
  $("btn-compendio").addEventListener("click", verCompendio);

  presionLarga($("zona-secreta"), 3000, () => abrirPanel());

  gpsDelJuego();
  if (estado.leer().despierta) {
    mantenerPantallaEncendida();
    mostrar("pantalla-inicio");
  } else {
    mostrar("pantalla-dormida");
  }
}

// ---------- Modo Surface ----------
// Solo el inicio en el Establo: botón grande → narrador (10) y princesa (01) → pausa mientras abren
// el baúl → otro toque → narrador del Código del Héroe (11) → la Piedra los espera (en el celular).
let pasoSurface = "inicio";

export function pintarSurface(paso = pasoSurface) {
  pasoSurface = paso;
  const textos = { inicio: "Comenzar", pausa: "El Código del Héroe" };
  $("btn-surface").hidden = paso === "fin";
  $("surface-fin").hidden = paso !== "fin";
  $("txt-surface-boton").textContent = textos[paso] || "";
  $("txt-surface-leyenda").textContent = paso === "fin" ? "La Piedra Sheikah los espera" : "";
  mostrar("pantalla-surface");
}

// parte: "inicio" (10 → 01) o "codigo" (11). La puede disparar también el panel.
export async function reproducirSurface(parte) {
  const turno = ++eventoEnCurso;
  detener();
  const lista = SURFACE[parte];
  for (let k = 0; k < lista.length; k++) {
    if (k > 0) await new Promise((ok) => setTimeout(ok, 900));
    if (turno !== eventoEnCurso) return;
    await hablar(lista[k]);
    if (turno !== eventoEnCurso) return;
  }
  pintarSurface(parte === "inicio" ? "pausa" : "fin");
}

function arrancarSurface() {
  document.title = "Piedra Sheikah — Surface";
  document.body.classList.add("modo-surface");
  siAndroidBloquea();
  $("btn-surface").addEventListener("click", () => {
    // Pantalla completa al empezar (en la Surface no hay app instalada que lo haga sola).
    try { if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {}); } catch {}
    mantenerPantallaEncendida();
    reproducirSurface(pasoSurface === "pausa" ? "codigo" : "inicio");
  });
  presionLarga($("zona-secreta"), 3000, () => abrirPanel());
  pintarSurface("inicio");
  // Para revisar: ?fps muestra los cuadros por segundo; ?vista=10|11&t=s deja la escena quieta en ese segundo.
  const q = new URLSearchParams(location.search);
  if (q.has("fps")) medirFPS();
  if (q.has("vista")) {
    const audio = q.get("vista") === "11" ? "11_narrador_codigo.mp3" : "10_narrador_inicio.mp3";
    $("pantalla-audio").classList.add("con-escena");
    $("ondas").classList.add("hablando");
    mostrar("pantalla-audio");
    escena.vista(audio, parseFloat(q.get("t")) || 0);
    self.escenaVista = (t) => escena.vista(audio, t);
  }
}

function medirFPS() {
  const caja = document.createElement("div");
  caja.className = "medidor-fps";
  document.body.appendChild(caja);
  let cuadros = 0, t0 = performance.now(), peor = 0, antes = t0;
  self.registroFPS = [];
  const paso = (t) => {
    cuadros++;
    peor = Math.max(peor, t - antes);
    antes = t;
    if (t - t0 >= 1000) {
      const fps = Math.round((cuadros * 1000) / (t - t0));
      self.registroFPS.push({ fps, peor: Math.round(peor) });
      caja.textContent = fps + " fps · peor cuadro " + Math.round(peor) + " ms";
      cuadros = 0; t0 = t; peor = 0;
    }
    requestAnimationFrame(paso);
  };
  requestAnimationFrame(paso);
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
  if (document.visibilityState === "visible" && (modoSurface || estado.leer().despierta)) mantenerPantallaEncendida();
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

export const modoSurface = new URLSearchParams(location.search).get("modo") === "surface";
imagenes.preparar();
registrarSW();
pedirAlmacenamientoFijo();
if (modoSurface) arrancarSurface(); else arrancarPiedra();
