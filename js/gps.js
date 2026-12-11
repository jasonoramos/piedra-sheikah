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
const SOSTENER_LLEGADA = 3000;             // ms dentro de la distancia de llegada

// Respuesta del sensor (editable en el panel):
// lecturas: cuántas lecturas se promedian (pesando más las precisas);
// margen: cuánto hay que pasar una frontera para cambiar de nivel (15 % de ella, hasta este máximo, en m);
// sostener: cuánto debe sostenerse un nivel nuevo (ms).
export const SUAVIZADO_FABRICA = { lecturas: 2, margen: 1.5, sostener: 1000 };
const margen = (frontera, maximo) => Math.min(maximo, 0.15 * frontera);

export function ajustes() {
  let a = {};
  try { a = JSON.parse(localStorage.getItem(CLAVE_AJUSTES)) || {}; } catch {}
  return {
    cofre: a.cofre || null,
    niveles: Array.isArray(a.niveles) && a.niveles.length === 4 ? a.niveles : [...NIVELES_INICIALES],
    llegada: typeof a.llegada === "number" ? a.llegada : LLEGADA_INICIAL,
    suavizado: { ...SUAVIZADO_FABRICA, ...(a.suavizado || {}) },
  };
}

export function suavizadoValido({ lecturas, margen, sostener }) {
  return Number.isInteger(lecturas) && lecturas >= 1 && lecturas <= 5
    && Number.isFinite(margen) && margen >= 0 && margen <= 5
    && Number.isFinite(sostener) && sostener >= 0 && sostener <= 5000;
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
function dentroDe(n, d, niveles, maximo) {
  const lejos = n === 0 ? Infinity : niveles[n - 1];
  const cerca = n === niveles.length ? 0 : niveles[n];
  return d > cerca - margen(cerca, maximo) && d <= lejos + margen(lejos, maximo);
}

// Posición continua de 0 (helado lejano) a 5 (llegada), para los pitidos: entre cada par de
// fronteras avanza en línea recta. Hasta 20 m más allá de "frío desde" sigue cambiando.
export function cercania(d, niveles, llegada) {
  const puntos = [niveles[0] + 20, ...niveles, llegada];
  if (d >= puntos[0]) return 0;
  for (let i = 1; i < puntos.length; i++) {
    if (d >= puntos[i]) return i - 1 + (puntos[i - 1] - d) / (puntos[i - 1] - puntos[i]);
  }
  return puntos.length - 1;
}

// Suaviza las distancias y decide el nivel (el color del ojo): un cambio cuenta solo si pasa la
// frontera por más del margen y se sostiene; una sola lectura de regreso no reinicia la cuenta
// (hacen falta 2 seguidas). La llegada pide 3 s seguidos dentro de su distancia.
export class Rastreador {
  constructor({ niveles, llegada, suavizado = SUAVIZADO_FABRICA }) {
    this.niveles = niveles;
    this.llegada = llegada;
    this.suavizado = suavizado;
    this.lecturas = [];
    this.nivel = null;
    this.cambioDesde = null;
    this.deRegreso = 0;
    this.cercaDesde = null;
  }

  agregar(d, t, precision = 5) {
    this.lecturas.push({ d, w: 1 / Math.max(1, precision) ** 2 });
    if (this.lecturas.length > this.suavizado.lecturas) this.lecturas.shift();
    const sw = this.lecturas.reduce((s, l) => s + l.w, 0);
    const m = this.lecturas.reduce((s, l) => s + l.d * l.w, 0) / sw;
    const n = nivelDe(m, this.niveles);
    if (this.nivel === null) {
      this.nivel = n;
    } else if (n !== this.nivel && !dentroDe(this.nivel, m, this.niveles, this.suavizado.margen)) {
      this.deRegreso = 0;
      if (this.cambioDesde === null) this.cambioDesde = t;
      if (t - this.cambioDesde >= this.suavizado.sostener) { this.nivel = n; this.cambioDesde = null; }
    } else if (this.cambioDesde !== null && ++this.deRegreso >= 2) {
      this.cambioDesde = null;
      this.deRegreso = 0;
    }
    if (m <= this.llegada) { if (this.cercaDesde === null) this.cercaDesde = t; }
    else this.cercaDesde = null;
    const llego = this.cercaDesde !== null && t - this.cercaDesde >= SOSTENER_LLEGADA;
    if (llego) this.nivel = this.niveles.length; // al llegar siempre es "muy caliente"
    return { distancia: m, nivel: this.nivel, llego, cercania: llego ? 5 : cercania(m, this.niveles, this.llegada) };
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

// Registro de diagnóstico: las últimas 30 lecturas (solo en memoria, se ve en el panel).
export const registro = [];
const MAX_REGISTRO = 30;

// El Sensor agrega a la última lectura lo que calculó (distancia suavizada y nivel).
export function anotar(extra) {
  const r = registro[registro.length - 1];
  if (r) Object.assign(r, extra);
}

export function lecturasPorMinuto() {
  const desde = Date.now() - 60000;
  return registro.filter((r) => r.t >= desde).length;
}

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
      (pos) => { pidiendo = false; if (vigilante !== null) alLeer(pos, "pedida"); },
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

function alLeer(pos, origen = "gps") {
  error = null;
  ultima = { lat: pos.coords.latitude, lon: pos.coords.longitude, precision: pos.coords.accuracy, t: Date.now() };
  const cofre = ajustes().cofre;
  registro.push({ t: ultima.t, precision: ultima.precision, origen, distancia: cofre ? distancia(ultima, cofre) : null });
  if (registro.length > MAX_REGISTRO) registro.shift();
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
