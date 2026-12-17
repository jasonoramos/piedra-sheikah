// Reproductor de audios. Cada MP3 se lee de la caché del celular y se reproduce desde un "blob",
// así funciona igual con o sin internet y sin depender de cómo el navegador pide trozos del archivo.

export const reproductor = new Audio();
let archivoActual = null;        // archivo cargado en el reproductor (lo usa escena.js)
export const enCurso = () => archivoActual;
reproductor.preload = "auto";
const blobs = new Map();         // archivo → URL del blob ya cargado
let terminar = null;             // resuelve la promesa del audio en curso
let alBloquear = null;           // qué hacer si Android no deja sonar sin un toque

export function siBloqueado(fn) {
  alBloquear = fn;
}

async function urlDe(archivo) {
  if (blobs.has(archivo)) return blobs.get(archivo);
  const r = await fetch("audio/" + archivo);
  if (!r.ok) throw new Error("No encontré el audio " + archivo);
  const url = URL.createObjectURL(await r.blob());
  blobs.set(archivo, url);
  return url;
}

// Reproduce un audio y regresa una promesa que se cumple cuando termina (o se detiene).
export async function reproducir(archivo) {
  detener();
  const url = await urlDe(archivo);
  reproductor.src = url;
  reproductor.currentTime = 0;
  archivoActual = archivo;
  const fin = new Promise((ok) => { terminar = ok; });
  try {
    await reproductor.play();
  } catch (e) {
    if (e.name === "NotAllowedError" && alBloquear) {
      // Android pidió un toque: se muestra un botón y se reintenta desde ese toque.
      await new Promise((ok) => alBloquear(ok));
      await reproductor.play();
    } else {
      throw e;
    }
  }
  return fin;
}

export function detener() {
  reproductor.pause();
  if (terminar) { const t = terminar; terminar = null; t("detenido"); }
}

export function sonando() {
  return !reproductor.paused && !reproductor.ended;
}

reproductor.addEventListener("ended", () => {
  if (terminar) { const t = terminar; terminar = null; t("terminado"); }
});
reproductor.addEventListener("error", () => {
  if (terminar) { const t = terminar; terminar = null; t("error"); }
});
