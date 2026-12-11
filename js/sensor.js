// Pantalla del Sensor: el ojo Sheikah (5 colores, uno por nivel) late con pitidos que se
// aceleran y suben poco a poco al acercarse al cofre, con vibración que crece igual.
// Sin palabras, metros ni flecha.
// En modo simulación (desde el panel) la distancia sale de una barra en vez del GPS.
import * as gps from "./gps.js";

const $ = (id) => document.getElementById(id);

// Pitidos continuos: se calculan con la cercanía (0 helado lejano … 5 llegada), que cambia
// poco a poco con la distancia, así al darse la vuelta el pitido se nota enseguida.
// Cada tabla da el valor en las cercanías 0, 1, 2, 3, 4 y 5; entre ellas se interpola.
const FRECUENCIA = [400, 500, 640, 820, 1040, 1240];   // Hz
const INTERVALO = [1800, 1300, 900, 560, 320, 180];    // ms entre pitidos
const VIBRACION = [12, 25, 42, 60, 80, 95];            // ms de vibración con cada pitido
// El color del ojo sigue en 5 niveles: 0 helado · 1 frío · 2 tibio · 3 caliente · 4 muy caliente
const CALOR = [0, 0.2, 0.45, 0.7, 0.9];                // 0 azul … 1 naranja

function interpolar(tabla, x) {
  const i = Math.max(0, Math.min(tabla.length - 1, x));
  const a = Math.floor(i), b = Math.min(tabla.length - 1, a + 1);
  return tabla[a] + (tabla[b] - tabla[a]) * (i - a);
}

let activo = false;
let simulado = false;
let distanciaSimulada = 50;
let rastreador = null;
let cofre = null;
let nivel = null;
let cerca = 0;          // cercanía continua para los pitidos
let ultimaBuena = 0;
let ultimaMala = 0;     // última lectura imprecisa o error del GPS
let reloj = null;       // siguiente pitido
let tic = null;         // revisión cada segundo
let quitarOyente = null;
let alHallarFn = null;
let alAvisarFn = null;

export function prepararSensor({ alHallar, alAvisar }) {
  alHallarFn = alHallar;
  alAvisarFn = alAvisar;
  const barra = $("sim-distancia");
  barra.addEventListener("input", () => {
    distanciaSimulada = Number(barra.value);
    $("sim-texto").textContent = "Simulación: " + distanciaSimulada + " m";
  });
}

// Se llama al abrir la pantalla (desde un toque: así el audio puede sonar).
export function iniciarSensor({ simulacion = false } = {}) {
  cerrarSensor();
  activo = true;
  simulado = simulacion;
  const aj = gps.ajustes();
  cofre = aj.cofre;
  rastreador = new gps.Rastreador(aj);
  nivel = null;
  ultimaBuena = 0;
  ultimaMala = 0;
  despertarAudio();
  pintarOjo();

  $("sim-control").hidden = !simulado;
  if (simulado) {
    $("sim-distancia").value = distanciaSimulada;
    $("sim-texto").textContent = "Simulación: " + distanciaSimulada + " m";
    alimentar(distanciaSimulada);
    tic = setInterval(() => alimentar(distanciaSimulada), 1000);
  } else {
    if (!cofre) alAvisarFn && alAvisarFn("Falta grabar el cofre en el panel de adultos.");
    gps.pedir("pantalla");
    quitarOyente = gps.oir(alLeer);
    const u = gps.info().ultima;
    if (u && Date.now() - u.t < gps.LECTURA_VIEJA) alLeer(u);
    tic = setInterval(revisarVieja, 1000);
  }
  pitar();
}

export function cerrarSensor() {
  activo = false;
  clearTimeout(reloj); reloj = null;
  clearInterval(tic); tic = null;
  if (quitarOyente) { quitarOyente(); quitarOyente = null; }
  gps.soltar("pantalla");
  $("ojo-sensor").classList.remove("hallado");
}

// "Forzar llegada" del panel: muestra el hallazgo como si hubieran llegado.
export function forzarHallazgo() {
  cerrarSensor();
  activo = true;
  simulado = false;
  despertarAudio();
  $("sim-control").hidden = true;
  hallazgo();
}

function alLeer(lectura, error) {
  if (!activo || simulado) return;
  if (error) {
    ultimaMala = Date.now();
    if (error.codigo === 1) alAvisarFn && alAvisarFn("La Piedra no puede sentir dónde está: falta el permiso de ubicación.", 5000);
    return;
  }
  if (!cofre) return;
  if (lectura.precision > gps.PRECISION_MAXIMA) { ultimaMala = lectura.t; return; }
  alimentar(gps.distancia(lectura, cofre), lectura.t, lectura.precision);
  gps.anotar({ suavizada: rastreadorUltima.distancia, nivel });
}

let rastreadorUltima = {};
function alimentar(d, t = Date.now(), precision = 5) {
  if (!activo) return;
  ultimaBuena = t;
  const r = rastreador.agregar(d, t, precision);
  rastreadorUltima = r;
  nivel = r.nivel;
  cerca = r.cercania;
  pintarOjo();
  if (r.llego) hallazgo();
}

// Sin lecturas buenas por un rato, y con lecturas imprecisas o errores desde entonces, el ojo
// vuelve a "buscando" y deja de pitar. Si simplemente no llegan lecturas (algunos celulares no
// las mandan si uno está quieto), se queda en el último nivel.
function revisarVieja() {
  if (nivel !== null && Date.now() - ultimaBuena > gps.LECTURA_VIEJA && ultimaMala > ultimaBuena) {
    nivel = null;
    rastreador = new gps.Rastreador(gps.ajustes());
    pintarOjo();
  }
}

function pintarOjo() {
  const ojo = $("ojo-sensor");
  ojo.classList.toggle("buscando", nivel === null);
  ojo.style.setProperty("--calor", nivel === null ? 0 : CALOR[nivel]);
}

function pitar() {
  if (!activo) return;
  if (nivel !== null) {
    tono(interpolar(FRECUENCIA, cerca), 0.09, 0.35);
    vibrar(Math.round(interpolar(VIBRACION, cerca)));
    latir();
  }
  reloj = setTimeout(pitar, nivel === null ? 500 : interpolar(INTERVALO, cerca));
}

function hallazgo() {
  const sim = simulado;
  activo = false;
  clearTimeout(reloj); reloj = null;
  clearInterval(tic); tic = null;
  if (quitarOyente) { quitarOyente(); quitarOyente = null; }
  gps.soltar("pantalla");
  const ojo = $("ojo-sensor");
  ojo.classList.remove("buscando");
  ojo.style.setProperty("--calor", 1);
  ojo.classList.add("hallado");
  sonidoHallazgo();
  vibrar([120, 60, 120, 60, 400]);
  alHallarFn && alHallarFn({ simulado: sim });
}

function latir() {
  $("ojo-sensor").animate(
    [{ transform: "scale(1.07)", filter: "brightness(1.6)" }, { transform: "scale(1)", filter: "brightness(1)" }],
    { duration: 180, easing: "ease-out" }
  );
}

function vibrar(p) {
  try { navigator.vibrate && navigator.vibrate(p); } catch {}
}

// ---------- Sonidos generados (no necesitan archivo) ----------
let ctx = null;
function despertarAudio() {
  try {
    ctx = ctx || new AudioContext();
    if (ctx.state === "suspended") ctx.resume();
  } catch {}
}

function tono(frec, dur, vol, desfase = 0, tipo = "sine") {
  if (!ctx) return;
  try {
    const t = ctx.currentTime + 0.01 + desfase;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = tipo;
    osc.frequency.value = frec;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  } catch {}
}

// Hallazgo: cuatro notas que suben y un acorde que brilla.
function sonidoHallazgo() {
  [659, 784, 988, 1319].forEach((f, i) => tono(f, 0.5, 0.3, i * 0.13, "triangle"));
  [1319, 1661, 1976].forEach((f) => tono(f, 1.6, 0.14, 0.62, "triangle"));
}
