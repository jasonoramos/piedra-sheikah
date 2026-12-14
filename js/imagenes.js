// Imágenes de los personajes: se cargan desde el panel ("Cargar imágenes") y se guardan solo en
// este dispositivo (IndexedDB). No van en el repositorio de la app. Si falta una, la pantalla del
// personaje se ve como siempre.

// Nombre del archivo → personaje, y dónde se muestra.
export const PERSONAJES = [
  { clave: "nina_rancho", nombre: "Niña del Rancho", donde: "Celular · 04, 12" },
  { clave: "jefa_gerudo", nombre: "Jefa Gerudo", donde: "Celular · 05" },
  { clave: "arbol_deku", nombre: "Gran Árbol Deku", donde: "Celular · 13" },
  { clave: "monje", nombre: "El Monje", donde: "Celular · 14, 15" },
  { clave: "ganon", nombre: "Ganon", donde: "Celular · 06, 07" },
  { clave: "princesa", nombre: "Princesa", donde: "Surface · 01 · Celular · 08, 09" },
  { clave: "narrador", nombre: "Narrador (opcional)", donde: "Surface · 10, 11" },
];

// Qué imagen acompaña a cada audio.
export const IMAGEN_DE_AUDIO = {
  "04_nina_rancho.mp3": "nina_rancho", "12_nina_corral.mp3": "nina_rancho",
  "05_jefa_gerudo.mp3": "jefa_gerudo",
  "13_arbol_deku.mp3": "arbol_deku",
  "14_monje_despierta.mp3": "monje", "15_monje_despedida.mp3": "monje",
  "06_ganon_risa.mp3": "ganon", "07_ganon_huye.mp3": "ganon",
  "01_princesa_inicio.mp3": "princesa", "08_princesa_final.mp3": "princesa", "09_ahora_heroes.mp3": "princesa",
  "10_narrador_inicio.mp3": "narrador", "11_narrador_codigo.mp3": "narrador",
};

const LADO_MAXIMO = 1600; // px: se reducen al cargarlas para que pesen poco

// "Niña Rancho (2).PNG" → "nina_rancho"
export function claveDeArchivo(nombreArchivo) {
  const base = nombreArchivo.replace(/\.[^.]+$/, "").normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  return PERSONAJES.map((p) => p.clave).find((c) => base === c || base.startsWith(c + "_")) || null;
}

// ---------- Almacén ----------
const BD = "piedra-sheikah-imagenes";
const ALMACEN = "imagenes";
let bd = null;
const urls = new Map();   // clave → URL del blob (para mostrarla rápido)

function abrir() {
  if (bd) return Promise.resolve(bd);
  return new Promise((ok, mal) => {
    const pet = indexedDB.open(BD, 1);
    pet.onupgradeneeded = () => pet.result.createObjectStore(ALMACEN);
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
    tx.onabort = () => mal(tx.error || new Error("No se pudo guardar la imagen"));
  }));
}

// Carga en memoria las imágenes guardadas (al arrancar).
export async function preparar() {
  try {
    const claves = (await operar("readonly", (s) => s.getAllKeys())) || [];
    for (const c of claves) {
      const blob = await operar("readonly", (s) => s.get(c));
      if (blob) ponerURL(c, blob);
    }
  } catch {}
}

function ponerURL(clave, blob) {
  if (urls.has(clave)) URL.revokeObjectURL(urls.get(clave));
  urls.set(clave, URL.createObjectURL(blob));
}

export function urlDe(clave) {
  return clave ? urls.get(clave) || null : null;
}

export function urlDeAudio(audio) {
  return urlDe(IMAGEN_DE_AUDIO[audio]);
}

export function cargadas() {
  return PERSONAJES.filter((p) => urls.has(p.clave)).map((p) => p.clave);
}

// Recibe varios archivos y guarda los que se reconocen por nombre.
// Regresa { guardadas: [clave], ignorados: [nombre de archivo] }.
export async function cargarArchivos(archivos) {
  const guardadas = [], ignorados = [];
  for (const f of archivos) {
    const clave = claveDeArchivo(f.name);
    if (!clave || !f.type.startsWith("image/")) { ignorados.push(f.name); continue; }
    try {
      await guardarComo(f, clave);
      guardadas.push(clave);
    } catch {
      ignorados.push(f.name);
    }
  }
  return { guardadas, ignorados };
}

// Guarda un archivo como la imagen de un personaje, sin importar su nombre.
export async function guardarComo(archivo, clave) {
  if (!PERSONAJES.some((p) => p.clave === clave)) throw new Error("personaje desconocido");
  if (archivo.type && !archivo.type.startsWith("image/")) throw new Error("no es imagen");
  const blob = await reducir(archivo);
  await operar("readwrite", (s) => s.put(blob, clave));
  ponerURL(clave, blob);
}

export async function quitar(clave) {
  await operar("readwrite", (s) => s.delete(clave));
  if (urls.has(clave)) URL.revokeObjectURL(urls.get(clave));
  urls.delete(clave);
}

// Reduce la imagen a 1600 px de lado como máximo, en WebP (conserva la transparencia).
async function reducir(archivo) {
  const img = await createImageBitmap(archivo);
  const escala = Math.min(1, LADO_MAXIMO / Math.max(img.width, img.height));
  const w = Math.round(img.width * escala), h = Math.round(img.height * escala);
  const lienzo = document.createElement("canvas");
  lienzo.width = w;
  lienzo.height = h;
  lienzo.getContext("2d").drawImage(img, 0, 0, w, h);
  img.close();
  return new Promise((ok, mal) => lienzo.toBlob((b) => (b ? ok(b) : mal(new Error("sin imagen"))), "image/webp", 0.9));
}
