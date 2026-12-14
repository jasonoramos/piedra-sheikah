// Fotos de la Cámara Sheikah: se guardan dentro de la app (IndexedDB), así sobreviven al modo
// avión y a que se cierre la app. Hasta 5 por región. "Reiniciar el juego" no las borra.
import { REGIONES } from "./eventos.js";
import { crearZip } from "./zip.js";

// Orden del Compendio.
export const ORDEN_FOTOS = ["establo", "lonlon", "desierto", "bosque", "santuario", "castillo", "final"];
export const MAX_POR_REGION = 5;

const BD = "piedra-sheikah";
const ALMACEN = "fotos";
let bd = null;
const cuentas = {};      // región → número de fotos (copia en memoria para pintar rápido)

function abrir() {
  if (bd) return Promise.resolve(bd);
  return new Promise((ok, mal) => {
    const pet = indexedDB.open(BD, 1);
    pet.onupgradeneeded = () => pet.result.createObjectStore(ALMACEN, { keyPath: "id", autoIncrement: true });
    pet.onsuccess = () => { bd = pet.result; ok(bd); };
    pet.onerror = () => mal(pet.error);
  });
}

function operar(modo, fn) {
  return abrir().then((b) => new Promise((ok, mal) => {
    const tx = b.transaction(ALMACEN, modo);
    const r = fn(tx.objectStore(ALMACEN));
    tx.oncomplete = () => ok(r && "result" in r ? r.result : undefined);
    tx.onerror = () => mal(tx.error);
    tx.onabort = () => mal(tx.error || new Error("No se pudo guardar la foto"));
  }));
}

// Todas las fotos, en orden del Compendio (región y luego hora).
export async function listar() {
  const todas = (await operar("readonly", (s) => s.getAll())) || [];
  todas.sort((a, b) => ORDEN_FOTOS.indexOf(a.region) - ORDEN_FOTOS.indexOf(b.region) || a.t - b.t);
  for (const r of ORDEN_FOTOS) cuentas[r] = 0;
  for (const f of todas) cuentas[f.region] = (cuentas[f.region] || 0) + 1;
  return todas;
}

export async function guardar(region, blob) {
  if (cuenta(region) >= MAX_POR_REGION) throw new Error("Ya hay " + MAX_POR_REGION + " fotos de esta región");
  await operar("readwrite", (s) => s.add({ region, t: Date.now(), blob }));
  cuentas[region] = cuenta(region) + 1;
}

export async function borrar(id) {
  await operar("readwrite", (s) => s.delete(id));
  await listar();
}

export async function borrarTodas() {
  await operar("readwrite", (s) => s.clear());
  await listar();
}

export function cuenta(region) {
  return cuentas[region] || 0;
}

export function total() {
  return Object.values(cuentas).reduce((a, b) => a + b, 0);
}

// Carga las cuentas al arrancar.
export function preparar() {
  return listar().catch(() => []);
}

// ZIP con todas las fotos en orden y compendio.json (región, líder y hora de cada foto),
// que lee la Surface. Nombres: 1_establo_1.jpg, 2_lonlon_1.jpg, …, 7_final_1.jpg.
export async function exportarZip(lideres) {
  const todas = await listar();
  const archivos = [];
  const indice = [];
  const n = {};
  for (const f of todas) {
    n[f.region] = (n[f.region] || 0) + 1;
    const nombre = `${ORDEN_FOTOS.indexOf(f.region) + 1}_${f.region}_${n[f.region]}.jpg`;
    archivos.push({ nombre, datos: new Uint8Array(await f.blob.arrayBuffer()), fecha: new Date(f.t) });
    indice.push({ archivo: nombre, region: f.region, nombreRegion: REGIONES[f.region] || f.region, lider: lideres[f.region] || null, hora: new Date(f.t).toISOString() });
  }
  const json = JSON.stringify({ compendio: "Los Héroes", exportado: new Date().toISOString(), regiones: ORDEN_FOTOS, fotos: indice }, null, 2);
  archivos.push({ nombre: "compendio.json", datos: new TextEncoder().encode(json), fecha: new Date() });
  return { blob: crearZip(archivos), cuantas: todas.length };
}
