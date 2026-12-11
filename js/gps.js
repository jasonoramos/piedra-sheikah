// GPS del Sensor: escucha la ubicación, graba el cofre y calcula la distancia y el nivel de
// frío o caliente. Las funciones de cálculo no tocan el navegador (se pueden probar con Node).

// ---------- Ajustes (guardados aparte del avance: "Reiniciar el juego" no los borra) ----------
const CLAVE_AJUSTES = "piedra-sheikah-sensor";

// Límites en metros, de lejos a cerca: frío desde 40, tibio desde 25, caliente desde 15,
// muy caliente desde 8. Más de 40 m es helado.
export const NIVELES_INICIALES = [40, 25, 15, 8];
export const LLEGADA_INICIAL = 5;          // m
export const NOMBRES_NIVEL = ["helado", "frío", "tibio", "caliente", "muy caliente"];

export const PRECISION_MAXIMA = 25;        // m: lecturas con más error no cuentan para el sensor
export const LECTURA_VIEJA = 12000;        // ms: sin lecturas buenas en este tiempo, "buscando"
const SOSTENER_NIVEL = 1500;               // ms que un nivel nuevo debe sostenerse
const SOSTENER_LLEGADA = 3000;             // ms dentro de la distancia de llegada
const VENTANA = 3;                         // lecturas para la mediana
// Para cambiar de nivel hay que pasar la frontera por un margen: 15 % de ella, máximo 2.5 m.
const margen = (frontera) => Math.min(2.5, 0.15 * frontera);

export function ajustes() {
  let a = {};
  try { a = JSON.parse(localStorage.getItem(CLAVE_AJUSTES)) || {}; } catch {}
  return {
    cofre: a.cofre || null,
    niveles: Array.isArray(a.niveles) && a.niveles.length === 4 ? a.niveles : [...NIVELES_INICIALES],
    llegada: typeof a.llegada === "number" ? a.llegada : LLEGADA_INICIAL,
  };
}

export function guardarAjustes(cambios) {
  const a = { ...ajustes(), ...cambios };
  localStorage.setItem(CLAVE_AJUSTES, JSON.stringify(a));
  return a;
}

// Revisa que los límites bajen de lejos a cerca y que la llegada quede dentro del último.
export function nivelesValidos(niveles, llegada) {
  const todos = [...niveles, llegada];
  if (todos.some((n) => !Number.isFinite(n) || n <= 0)) return false;
  for (let i = 1; i < todos.length; i++) if (todos[i] >= todos[i - 1]) return false;
  return true;
}

// ---------- Cálculos ----------
// Distancia en metros entre dos puntos {lat, lon} (fórmula del haversine).
export function distancia(a, b) {
  const R = 6371008.8;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function mediana(xs) {
  const s = [...xs].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// Promedio de lecturas {lat, lon, precision}, pesando más las más precisas.
// La precisión que se informa es la mediana de las lecturas usadas (honesta, no optimista).
export function promediar(lecturas) {
  let sw = 0, lat = 0, lon = 0;
  for (const l of lecturas) {
    const w = 1 / Math.max(1, l.precision) ** 2;
    sw += w; lat += l.lat * w; lon += l.lon * w;
  }
  return { lat: lat / sw, lon: lon / sw, precision: mediana(lecturas.map((l) => l.precision)) };
}

// 0 helado · 1 frío · 2 tibio · 3 caliente · 4 muy caliente
export function nivelDe(d, niveles) {
  return niveles.filter((l) => d <= l).length;
}

// ¿La distancia d sigue dentro del nivel n, con un margen extra de cada lado?
function dentroDe(n, d, niveles) {
  const lejos = n === 0 ? Infinity : niveles[n - 1];
  const cerca = n === niveles.length ? 0 : niveles[n];
  return d > cerca - margen(cerca) && d <= lejos + margen(lejos);
}

// Suaviza las distancias y decide el nivel: un cambio cuenta solo si pasa la frontera por
// más del margen y se sostiene 1.5 s; la llegada, solo si se está dentro de su distancia 3 s seguidos.
export class Rastreador {
  constructor({ niveles, llegada }) {
    this.niveles = niveles;
    this.llegada = llegada;
    this.distancias = [];
    this.nivel = null;
    this.cambioDesde = null;
    this.cercaDesde = null;
  }

  agregar(d, t) {
    this.distancias.push(d);
    if (this.distancias.length > VENTANA) this.distancias.shift();
    const m = mediana(this.distancias);
    const n = nivelDe(m, this.niveles);
    if (this.nivel === null) {
      this.nivel = n;
    } else if (n !== this.nivel && !dentroDe(this.nivel, m, this.niveles)) {
      if (this.cambioDesde === null) this.cambioDesde = t;
      if (t - this.cambioDesde >= SOSTENER_NIVEL) { this.nivel = n; this.cambioDesde = null; }
    } else {
      this.cambioDesde = null;
    }
    if (m <= this.llegada) { if (this.cercaDesde === null) this.cercaDesde = t; }
    else this.cercaDesde = null;
    const llego = this.cercaDesde !== null && t - this.cercaDesde >= SOSTENER_LLEGADA;
    if (llego) this.nivel = this.niveles.length; // al llegar siempre es "muy caliente"
    return { distancia: m, nivel: this.nivel, llego };
  }
}

// ---------- Escuchar el GPS ----------
// Varias partes pueden pedir el GPS a la vez (el juego, la pantalla del Sensor, el panel,
// la grabación del cofre); se apaga cuando ya nadie lo pide.
const razones = new Set();
const oyentes = new Set();
let vigilante = null;
let ultima = null;   // {lat, lon, precision, t}
let error = null;    // {codigo, mensaje}
let refresco = null;
let pidiendo = false;
const REFRESCO = 3000; // ms

export function pedir(razon) {
  razones.add(razon);
  encender();
}

export function soltar(razon) {
  razones.delete(razon);
  if (!razones.size) apagar();
}

export function oir(fn) {
  oyentes.add(fn);
  return () => oyentes.delete(fn);
}

export function info() {
  return { activo: vigilante !== null, razones: [...razones], ultima, error };
}

function encender() {
  if (vigilante !== null || !("geolocation" in navigator)) return;
  vigilante = navigator.geolocation.watchPosition(alLeer, alFallar, { enableHighAccuracy: true, maximumAge: 0 });
  // Algunos celulares no mandan lecturas nuevas si uno está quieto: si alguien está oyendo
  // (Sensor, panel o grabación) y pasan 3 s sin lectura, se pide una.
  refresco = setInterval(() => {
    if (pidiendo || !oyentes.size || (ultima && Date.now() - ultima.t < REFRESCO)) return;
    pidiendo = true;
    navigator.geolocation.getCurrentPosition(
      (pos) => { pidiendo = false; if (vigilante !== null) alLeer(pos); },
      () => { pidiendo = false; },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 });
  }, 1000);
}

function apagar() {
  if (vigilante !== null) navigator.geolocation.clearWatch(vigilante);
  vigilante = null;
  clearInterval(refresco);
  refresco = null;
}

function alLeer(pos) {
  error = null;
  ultima = { lat: pos.coords.latitude, lon: pos.coords.longitude, precision: pos.coords.accuracy, t: Date.now() };
  for (const fn of oyentes) fn(ultima);
}

function alFallar(e) {
  error = { codigo: e.code, mensaje: e.message };
  if (e.code === 1) apagar(); // sin permiso: se vuelve a intentar la próxima vez que lo pidan
  for (const fn of oyentes) fn(null, error);
}

// Si la app vuelve del fondo y alguien pide el GPS, se reanuda.
if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && razones.size) encender();
  });
}

// ---------- Permiso ----------
export async function permiso() {
  try {
    return (await navigator.permissions.query({ name: "geolocation" })).state; // granted, prompt, denied
  } catch {
    return "desconocido";
  }
}

export function pedirPermiso() {
  return new Promise((ok) => {
    if (!("geolocation" in navigator)) return ok(false);
    navigator.geolocation.getCurrentPosition(() => ok(true), (e) => ok(e.code !== 1), { enableHighAccuracy: true, timeout: 30000 });
  });
}

// ---------- Grabar el cofre ----------
// Junta lecturas durante `ms` y las promedia. Usa las de 20 m o menos; si hay menos de 3,
// se conforma con las mejores de 50 m o menos. Regresa {lat, lon, precision, lecturas} o null.
export function grabarCofre(ms, alAvanzar) {
  return new Promise((ok) => {
    const lecturas = [];
    const inicio = Date.now();
    const quitar = oir((l) => {
      if (l) lecturas.push(l);
      avance();
    });
    const avance = () => alAvanzar && alAvanzar({
      segundos: Math.round((Date.now() - inicio) / 1000),
      lecturas: lecturas.length,
      precision: lecturas.length ? Math.min(...lecturas.map((l) => l.precision)) : null,
    });
    const tic = setInterval(avance, 1000);
    pedir("grabar");
    setTimeout(() => {
      clearInterval(tic);
      quitar();
      soltar("grabar");
      let buenas = lecturas.filter((l) => l.precision <= 20);
      if (buenas.length < 3) buenas = lecturas.filter((l) => l.precision <= 50).sort((a, b) => a.precision - b.precision).slice(0, 10);
      if (!buenas.length) return ok(null);
      ok({ ...promediar(buenas), lecturas: buenas.length });
    }, ms);
  });
}
