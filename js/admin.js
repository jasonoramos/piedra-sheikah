// Panel secreto de adultos: versión, estado del modo avión, pruebas de audio y eventos, reinicio.
import { EVENTOS, REGIONES, TODOS_LOS_AUDIOS } from "./eventos.js";
import * as estado from "./estado.js";
import { reproducir, detener } from "./audio.js";
import { VERSION, registroSW, ejecutarEvento, pedirAlmacenamientoFijo } from "./app.js";
import { motorQR } from "./escaner.js";

const $ = (id) => document.getElementById(id);
let listo = false;

export function abrirPanel() {
  if (!listo) prepararPanel();
  $("panel").hidden = false;
  revisar();
}

function cerrarPanel() {
  detener();
  $("panel").hidden = true;
}

function prepararPanel() {
  listo = true;
  $("btn-cerrar-panel").onclick = cerrarPanel;
  $("btn-revisar").onclick = async () => {
    if (navigator.onLine && registroSW) {
      pintar("p-nueva", "Buscando…");
      try { await registroSW.update(); } catch {}
    }
    revisar();
  };
  // Si el panel está abierto, se repinta cuando una actualización empieza o termina de bajar.
  document.addEventListener("actualizacion", () => { if (!$("panel").hidden) revisar(); });
  $("btn-fijar").onclick = async () => {
    const fijo = await pedirAlmacenamientoFijo();
    if (!fijo) alert("Chrome todavía no lo concede. Suele concederlo cuando la app está instalada en la pantalla principal y se ha usado un poco. La app funciona igual sin él.");
    revisar();
  };
  $("btn-actualizar").onclick = () => {
    const w = registroSW && registroSW.waiting;
    if (!w) return;
    navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), { once: true });
    w.postMessage("actualizar");
  };
  $("btn-reiniciar").onclick = () => {
    if (confirm("¿Reiniciar el juego? La Piedra vuelve a dormirse y se borra el avance. Los nombres de los héroes se conservan.")) {
      estado.reiniciar();
      location.reload();
    }
  };

  // Probar audios: un toque reproduce, otro toque detiene.
  const la = $("p-audios");
  for (const a of TODOS_LOS_AUDIOS) {
    const b = document.createElement("button");
    b.textContent = "▶ " + a;
    b.onclick = async () => {
      const yaSonaba = b.classList.contains("sonando");
      detener();
      la.querySelectorAll(".sonando").forEach((x) => x.classList.remove("sonando"));
      if (yaSonaba) return;
      b.classList.add("sonando");
      try { await reproducir(a); } catch (e) { alert("Error: " + e.message); }
      b.classList.remove("sonando");
    };
    la.appendChild(b);
  }

  // Disparar cualquier evento a mano (por si un QR falla).
  const le = $("p-eventos");
  for (const [id, ev] of Object.entries(EVENTOS)) {
    const b = document.createElement("button");
    const como = [ev.qr && "QR " + ev.qr, ev.runas && "runas " + ev.runas].filter(Boolean).join(" · ");
    b.textContent = id + " — " + (ev.personaje || "") + (como ? " (" + como + ")" : "");
    b.onclick = () => { cerrarPanel(); ejecutarEvento(id); };
    le.appendChild(b);
  }
}

function pintar(id, texto, bien) {
  const el = $(id);
  el.textContent = texto;
  el.className = bien === undefined ? "" : bien ? "ok" : "mal";
}

async function revisar() {
  pintar("p-version-app", VERSION);
  pintar("p-red", navigator.onLine ? "Conectado" : "Sin conexión (modo avión)");

  // Versión guardada y archivos: se pregunta al service worker qué debería haber y se revisa la caché.
  const info = await preguntarSW();
  if (!info) {
    pintar("p-version-cache", "Sin service worker todavía: cierra y vuelve a abrir la app con internet", false);
    pintar("p-archivos", "—");
  } else {
    pintar("p-version-cache", info.version, info.version === VERSION);
    const cache = await caches.open(info.cache);
    const faltan = [];
    for (const a of info.archivos) if (!(await cache.match(a))) faltan.push(a);
    const total = info.archivos.length;
    pintar("p-archivos", faltan.length
      ? `${total - faltan.length}/${total} — faltan: ${faltan.join(", ")}`
      : `${total}/${total} ✓ Lista para modo avión`, faltan.length === 0);
  }

  try {
    const fijo = navigator.storage && navigator.storage.persisted && (await navigator.storage.persisted());
    pintar("p-persistente", fijo ? "Sí ✓" : "No (Android podría borrar la caché si falta espacio)", !!fijo);
    $("btn-fijar").hidden = !!fijo;
  } catch { pintar("p-persistente", "—"); }
  pintar("p-modo", matchMedia("(display-mode: fullscreen), (display-mode: standalone)").matches
    ? "App instalada ✓" : "Pestaña de Chrome (instálala desde el menú ⋮)",
    matchMedia("(display-mode: fullscreen), (display-mode: standalone)").matches);

  const esperando = registroSW && registroSW.waiting;
  $("p-actualizar").hidden = !esperando;
  if (esperando) pintar("p-nueva", "Lista para usar ↓", true);
  else if (registroSW && registroSW.installing) pintar("p-nueva", "Descargando versión nueva… (deja la app abierta con internet)");
  else pintar("p-nueva", navigator.onLine ? "No se encontró (toca Revisar de nuevo)" : "No se puede revisar sin internet");

  const e = estado.leer();
  pintar("p-region", REGIONES[e.region] || e.region);
  pintar("p-desbloqueado", e.desbloqueado.length ? e.desbloqueado.join(", ") : "nada");
  pintar("p-usados", e.usados.length ? e.usados.join(", ") : "ninguno");
  const motor = await motorQR();
  pintar("p-lector", motor === "BarcodeDetector" ? "Chrome (BarcodeDetector) ✓" : "jsQR (respaldo)");
}

function preguntarSW() {
  const sw = navigator.serviceWorker && navigator.serviceWorker.controller;
  if (!sw) return Promise.resolve(null);
  return new Promise((ok) => {
    const t = setTimeout(() => ok(null), 2000);
    const oir = (ev) => {
      if (ev.data && ev.data.tipo === "version") {
        clearTimeout(t);
        navigator.serviceWorker.removeEventListener("message", oir);
        ok(ev.data);
      }
    };
    navigator.serviceWorker.addEventListener("message", oir);
    sw.postMessage("version");
  });
}
