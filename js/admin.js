// Panel secreto de adultos: versión, estado del modo avión, pruebas de audio y eventos, Sensor, reinicio.
import { EVENTOS, REGIONES, REGIONES_CON_LIDER, TODOS_LOS_AUDIOS } from "./eventos.js";
import * as estado from "./estado.js";
import { reproducir, detener } from "./audio.js";
import { VERSION, registroSW, ejecutarEvento, pedirAlmacenamientoFijo, abrirSensor, forzarLlegada, reactivarSensor, presentarLider, asignarLider, pintarInicio, modoSurface, reproducirSurface, pintarSurface, verCompendio } from "./app.js";
import * as fotos from "./fotos.js";
import * as imagenes from "./imagenes.js";
import * as gps from "./gps.js";
import { motorQR } from "./escaner.js";
import * as escena from "./escena.js";

const $ = (id) => document.getElementById(id);
let listo = false;
let ticSensor = null;
let grabando = false;

export function abrirPanel() {
  if (!listo) prepararPanel();
  $("panel").hidden = false;
  pintarNiveles();
  pintarHeroes();
  pintarFotos();
  pintarImagenes();
  revisar();
  if (modoSurface) return; // en la Surface no hay Sensor
  encenderGPSPanel();
  ticSensor = setInterval(pintarSensor, 1000);
}

function cerrarPanel() {
  detener();
  clearInterval(ticSensor);
  gps.soltar("panel");
  $("panel").hidden = true;
  pintarInicio();
}

// Con el panel abierto el GPS se enciende para ver la distancia en vivo, pero solo si ya hay
// permiso (así abrir el panel nunca hace aparecer la pregunta de Chrome).
async function encenderGPSPanel() {
  if ((await gps.permiso()) === "granted" && !$("panel").hidden) gps.pedir("panel");
  pintarSensor();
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
    if (confirm("¿Reiniciar el juego? La Piedra vuelve a dormirse y se borra el avance. Los nombres de los héroes, la ubicación del cofre y los niveles del Sensor se conservan.")) {
      estado.reiniciar();
      location.reload();
    }
  };

  // Sensor del desierto.
  $("btn-permiso-gps").onclick = async () => {
    pintar("p-permiso", "Esperando…");
    const ok = await gps.pedirPermiso();
    if (!ok) alert("Sin permiso. En Chrome: ⋮ → Configuración → Configuración de sitios → Ubicación, y permite esta página.");
    encenderGPSPanel();
  };
  $("btn-grabar-cofre").onclick = grabarCofre;
  $("btn-guardar-niveles").onclick = () => {
    const niveles = [0, 1, 2, 3].map((i) => Number($("n-" + i).value));
    const llegada = Number($("n-llegada").value);
    if (!gps.nivelesValidos(niveles, llegada)) {
      alert("Los números deben ir de mayor a menor (frío > tibio > caliente > muy caliente > llegada) y ser mayores que 0.");
      return;
    }
    gps.guardarAjustes({ niveles, llegada });
    alert("Niveles guardados.");
    pintarSensor();
  };
  $("btn-niveles-iniciales").onclick = () => {
    gps.guardarAjustes({ niveles: [...gps.NIVELES_INICIALES], llegada: gps.LLEGADA_INICIAL });
    pintarNiveles();
    pintarSensor();
  };
  $("btn-guardar-suavizado").onclick = () => {
    const suavizado = {
      lecturas: Number($("s-lecturas").value),
      margen: Number($("s-margen").value),
      sostener: Math.round(Number($("s-sostener").value) * 1000),
    };
    if ($("s-lecturas").value === "" || $("s-margen").value === "" || $("s-sostener").value === "" || !gps.suavizadoValido(suavizado)) {
      alert("Lecturas: un número entero de 1 a 5. Margen: de 0 a 5 m. Tiempo: de 0 a 5 s.");
      return;
    }
    gps.guardarAjustes({ suavizado });
    alert("Respuesta guardada. Se usa la próxima vez que se abra el Sensor.");
  };
  $("btn-suavizado-fabrica").onclick = () => {
    gps.guardarAjustes({ suavizado: { ...gps.SUAVIZADO_FABRICA } });
    pintarNiveles();
  };
  // Héroes y líderes.
  $("btn-guardar-heroes").onclick = () => {
    const nombres = [...new Set($("p-heroes").value.split("\n").map((n) => n.trim()).filter(Boolean))];
    estado.cambiar({ heroes: nombres });
    pintarHeroes();
    pintarInicio();
    revisar();
    alert(nombres.length === 1 ? "1 nombre guardado." : nombres.length + " nombres guardados.");
  };
  // Surface: número de lucecitas de los héroes en la escena del 10.
  $("btn-guardar-num-heroes").onclick = () => {
    const n = parseInt($("p-num-heroes").value, 10);
    escena.guardarNumeroHeroes(n > 0 ? n : 0);
    pintarHeroes();
    alert("La leyenda mostrará " + escena.numeroHeroes() + " lucecitas.");
  };
  // Imágenes de los personajes.
  $("btn-cargar-imagenes").onclick = () => $("p-archivos-img").click();
  $("p-archivos-img").onchange = async () => {
    const lista = [...$("p-archivos-img").files];
    $("p-archivos-img").value = "";
    if (!lista.length) return;
    const { guardadas, ignorados } = await imagenes.cargarArchivos(lista);
    pintarImagenes();
    const nombres = (cs) => cs.map((c) => imagenes.PERSONAJES.find((p) => p.clave === c).nombre).join(", ");
    alert((guardadas.length ? "Cargadas: " + nombres(guardadas) + "." : "No se cargó ninguna.") +
      (ignorados.length ? "\nNo reconocidas (revisa el nombre del archivo): " + ignorados.join(", ") : ""));
  };
  // Fotos.
  $("btn-exportar").onclick = exportar;
  $("btn-ver-compendio").onclick = () => { cerrarPanel(); verCompendio(); };
  $("btn-borrar-fotos").onclick = async () => {
    if (!fotos.total()) return;
    if (!confirm("¿Borrar TODAS las fotos (" + fotos.total() + ")? No se pueden recuperar.")) return;
    if (!confirm("¿Seguro? Si ya las exportaste, la copia en Descargas no se borra.")) return;
    await fotos.borrarTodas();
    pintarFotos();
    pintarInicio();
    revisar();
  };
  $("btn-borrar-registro").onclick = () => { gps.registro.length = 0; pintarSensor(); };
  $("btn-reactivar-sensor").onclick = () => {
    reactivarSensor({ desbloquear: true });
    alert("Sensor reactivado: el botón Sensor está visible y el cofre cuenta como no encontrado.");
    revisar();
  };
  $("btn-simular").onclick = () => { cerrarPanel(); abrirSensor({ simulacion: true }); };
  $("btn-forzar-llegada").onclick = () => {
    if (confirm("¿Forzar la llegada al cofre? Suena el hallazgo y el botón Sensor se esconde.")) {
      cerrarPanel();
      forzarLlegada();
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

  // Modo Surface: el enlace lleva al modo Piedra.
  if (modoSurface) {
    $("p-cambiar-modo").textContent = "Abrir modo Piedra (celular)";
    $("p-cambiar-modo").href = "./";
  }

  // Disparar cualquier evento a mano (por si un QR falla).
  const le = $("p-eventos");
  if (modoSurface) {
    const acciones = [
      ["Inicio: narrador y princesa (10 → 01)", () => reproducirSurface("inicio")],
      ["Código del Héroe: narrador (11)", () => reproducirSurface("codigo")],
      ["Volver a la pantalla con el botón Comenzar", () => { detener(); pintarSurface("inicio"); }],
      ["Ir a la pausa (botón El Código del Héroe)", () => { detener(); pintarSurface("pausa"); }],
    ];
    for (const [texto, fn] of acciones) {
      const b = document.createElement("button");
      b.textContent = texto;
      b.onclick = () => { cerrarPanel(); fn(); };
      le.appendChild(b);
    }
    return;
  }
  for (const [id, ev] of Object.entries(EVENTOS)) {
    const b = document.createElement("button");
    const como = [ev.qr && "QR " + ev.qr, ev.runas && "runas " + ev.runas].filter(Boolean).join(" · ");
    b.textContent = id + " — " + (ev.personaje || "") + (como ? " (" + como + ")" : "");
    b.onclick = () => { cerrarPanel(); ejecutarEvento(id, { forzar: true }); };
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
  pintarAvance(e);
  pintar("p-region", REGIONES[e.region] || e.region);
  pintar("p-desbloqueado", e.desbloqueado.length ? e.desbloqueado.join(", ") : "nada");
  pintar("p-usados", e.usados.length ? e.usados.join(", ") : "ninguno");
  pintarSensor();
  const motor = await motorQR();
  pintar("p-lector", motor === "BarcodeDetector" ? "Chrome (BarcodeDetector) ✓" : "jsQR (respaldo)");
}

// Aviso arriba del panel: si el juego tiene avance guardado, hay que reiniciar antes del evento.
function pintarAvance(e) {
  const av = $("p-avance");
  const nLideres = Object.keys(e.lideres).length;
  const hay = e.despierta || e.usados.length || e.cofreEncontrado || e.desbloqueado.length || nLideres;
  const nFotos = fotos.total();
  const avisos = [];
  if (hay) {
    const n = e.usados.length;
    const partes = [n === 1 ? "1 código usado" : n + " códigos usados", "región: " + (REGIONES[e.region] || e.region)];
    if (nLideres) partes.push(nLideres === 1 ? "1 líder" : nLideres + " líderes");
    if (e.cofreEncontrado) partes.push("cofre encontrado");
    avisos.push("⚠ Hay avance guardado: " + partes.join(" · ") + ". Antes del evento, toca «Reiniciar el juego» (abajo).");
  }
  if (nFotos) avisos.push("⚠ Hay " + (nFotos === 1 ? "1 foto guardada" : nFotos + " fotos guardadas") + ". Antes del evento, bórralas en «Fotos de la Cámara».");
  if (!e.heroes.length) avisos.push("⚠ Faltan los nombres de los héroes (sin ellos no hay líder).");
  av.className = "avance solo-piedra " + (avisos.length ? "con-avance" : "limpio");
  av.textContent = avisos.length ? avisos.join("\n") : "✓ Juego limpio: listo para empezar (" + e.heroes.length + " héroes).";
}

// ---------- Héroes y líderes ----------
function pintarHeroes() {
  const e = estado.leer();
  $("p-heroes").value = e.heroes.join("\n");
  $("p-num-heroes").value = escena.numeroHeroesGuardado() || "";
  const caja = $("p-lideres");
  caja.innerHTML = "";
  for (const region of REGIONES_CON_LIDER) {
    const fila = document.createElement("div");
    fila.className = "fila-lider";
    const nombre = document.createElement("span");
    nombre.innerHTML = `<b>${REGIONES[region]}</b>: ${e.lideres[region] ? escapar(e.lideres[region]) : "—"}`;
    const ruleta = document.createElement("button");
    ruleta.textContent = e.lideres[region] ? "Otro ↻" : "Elegir ↻";
    ruleta.disabled = !e.heroes.length;
    ruleta.onclick = () => { cerrarPanel(); presentarLider(region, { otro: true }); };
    const sel = document.createElement("select");
    sel.innerHTML = `<option value="">A mano…</option>` + e.heroes.map((h) => `<option>${escapar(h)}</option>`).join("");
    sel.disabled = !e.heroes.length;
    sel.onchange = () => {
      if (!sel.value) return;
      asignarLider(region, sel.value);
      pintarHeroes();
      revisar();
    };
    fila.append(nombre, ruleta, sel);
    caja.appendChild(fila);
  }
}

const escapar = (t) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// ---------- Imágenes de los personajes ----------
function pintarImagenes() {
  const caja = $("p-imagenes");
  caja.innerHTML = "";
  for (const p of imagenes.PERSONAJES) {
    const url = imagenes.urlDe(p.clave);
    const fila = document.createElement("div");
    fila.className = "fila-imagen";
    fila.innerHTML = (url ? `<img src="${url}" alt="">` : `<span class="sin-imagen">—</span>`) +
      `<span class="texto-imagen"><b>${p.nombre}</b><br><small>${p.clave} · ${p.donde}</small></span>` +
      `<span class="${url ? "ok" : "mal"}">${url ? "✓" : "Falta"}</span>`;
    // Elegir a mano, sin depender del nombre del archivo (WhatsApp lo cambia).
    const entrada = document.createElement("input");
    entrada.type = "file";
    entrada.accept = "image/*";
    entrada.hidden = true;
    entrada.onchange = async () => {
      const f = entrada.files[0];
      entrada.value = "";
      if (!f) return;
      try {
        await imagenes.guardarComo(f, p.clave);
        pintarImagenes();
      } catch {
        alert("No se pudo cargar esa imagen para " + p.nombre + ".");
      }
    };
    const elegir = document.createElement("button");
    elegir.className = "elegir";
    elegir.textContent = url ? "Cambiar" : "Elegir imagen";
    elegir.onclick = () => entrada.click();
    fila.append(entrada, elegir);
    if (url) {
      const quitar = document.createElement("button");
      quitar.textContent = "✕";
      quitar.setAttribute("aria-label", "Quitar imagen");
      quitar.onclick = async () => {
        if (!confirm("¿Quitar la imagen de " + p.nombre + " de este dispositivo?")) return;
        await imagenes.quitar(p.clave);
        pintarImagenes();
      };
      fila.appendChild(quitar);
    }
    caja.appendChild(fila);
  }
}

// ---------- Fotos ----------
let urlsFotos = [];
async function pintarFotos() {
  const todas = await fotos.listar();
  for (const u of urlsFotos) URL.revokeObjectURL(u);
  urlsFotos = [];
  pintar("p-total-fotos", String(todas.length));
  const caja = $("p-fotos");
  caja.innerHTML = "";
  for (const region of fotos.ORDEN_FOTOS) {
    const deRegion = todas.filter((f) => f.region === region);
    if (!deRegion.length) continue;
    const h = document.createElement("h4");
    h.textContent = `${REGIONES[region]} (${deRegion.length})`;
    const rejilla = document.createElement("div");
    rejilla.className = "rejilla-fotos";
    for (const f of deRegion) {
      const url = URL.createObjectURL(f.blob);
      urlsFotos.push(url);
      const celda = document.createElement("div");
      celda.className = "foto";
      celda.innerHTML = `<img src="${url}" alt=""><span>${new Date(f.t).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit", hour12: false })}</span>`;
      const borrar = document.createElement("button");
      borrar.textContent = "✕";
      borrar.setAttribute("aria-label", "Borrar foto");
      borrar.onclick = async () => {
        if (!confirm("¿Borrar esta foto de " + REGIONES[region] + "?")) return;
        await fotos.borrar(f.id);
        pintarFotos();
        pintarInicio();
        revisar();
      };
      celda.appendChild(borrar);
      rejilla.appendChild(celda);
    }
    caja.append(h, rejilla);
  }
}

async function exportar() {
  const b = $("btn-exportar");
  if (!fotos.total() && !(await fotos.listar()).length) { alert("Todavía no hay fotos."); return; }
  b.disabled = true;
  b.textContent = "Preparando…";
  try {
    const { blob, cuantas } = await fotos.exportarZip(estado.leer().lideres);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "Compendio_de_los_Heroes.zip";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    alert(`Listo: ${cuantas} fotos en Compendio_de_los_Heroes.zip (${(blob.size / 1048576).toFixed(1)} MB), en la carpeta Descargas.`);
  } catch (e) {
    alert("No se pudo exportar: " + e.message);
  }
  b.disabled = false;
  b.textContent = "Exportar fotos";
}

// ---------- Sensor ----------
function pintarNiveles() {
  const a = gps.ajustes();
  a.niveles.forEach((n, i) => { $("n-" + i).value = n; });
  $("n-llegada").value = a.llegada;
  $("s-lecturas").value = a.suavizado.lecturas;
  $("s-margen").value = a.suavizado.margen;
  $("s-sostener").value = a.suavizado.sostener / 1000;
}

function pintarRegistro() {
  pintar("p-lpm", String(gps.lecturasPorMinuto()));
  const m = (x) => (x === null || x === undefined ? "—" : Math.round(x) + " m");
  $("p-registro").innerHTML = [...gps.registro].reverse().map((r) =>
    `<tr class="${r.precision > gps.PRECISION_MAXIMA ? "mal" : ""}"><td>${new Date(r.t).toLocaleTimeString("es-MX", { hour12: false })}</td>` +
    `<td>${Math.round(r.precision)}</td><td>${m(r.distancia)}</td><td>${m(r.suavizada)}</td>` +
    `<td>${r.nivel === undefined || r.nivel === null ? "—" : gps.NOMBRES_NIVEL[r.nivel]}</td><td>${r.origen === "pedida" ? "pedida" : ""}</td></tr>`
  ).join("");
}

const hace = (t) => Math.round((Date.now() - t) / 1000) + " s";

async function pintarSensor() {
  if ($("panel").hidden || modoSurface) return;
  const permiso = await gps.permiso();
  const textos = { granted: "Concedido ✓", prompt: "Todavía no se ha pedido", denied: "Negado", desconocido: "—" };
  pintar("p-permiso", textos[permiso] || permiso, permiso === "granted" ? true : permiso === "denied" ? false : undefined);
  $("btn-permiso-gps").hidden = permiso === "granted";

  const g = gps.info();
  if (g.error && !g.ultima) {
    const errores = { 1: "Sin permiso", 2: "No disponible (¿la ubicación del celular está apagada?)", 3: "Tardó demasiado" };
    pintar("p-gps", errores[g.error.codigo] || g.error.mensaje, false);
  } else if (g.ultima) {
    const u = g.ultima;
    pintar("p-gps", `± ${Math.round(u.precision)} m, hace ${hace(u.t)}` + (g.activo ? "" : " (apagado)"),
      u.precision <= gps.PRECISION_MAXIMA && Date.now() - u.t < gps.LECTURA_VIEJA);
  } else {
    pintar("p-gps", g.activo ? "Buscando señal… (sin internet puede tardar unos minutos)" : "Apagado");
  }

  const a = gps.ajustes();
  if (!grabando) {
    if (a.cofre) {
      const c = a.cofre;
      pintar("p-cofre", `${c.lat.toFixed(6)}, ${c.lon.toFixed(6)} · ± ${Math.round(c.precision)} m · ${c.lecturas} lecturas · ${new Date(c.fecha).toLocaleString("es-MX")}`, true);
    } else {
      pintar("p-cofre", "Sin grabar", false);
    }
  }
  $("btn-grabar-cofre").textContent = a.cofre ? "Regrabar ubicación del cofre" : "Grabar ubicación del cofre";

  if (a.cofre && g.ultima) {
    const d = gps.distancia(g.ultima, a.cofre);
    pintar("p-distancia", `${Math.round(d)} m (${gps.NOMBRES_NIVEL[gps.nivelDe(d, a.niveles)]}${d <= a.llegada ? ", llegada" : ""})`);
  } else {
    pintar("p-distancia", "—");
  }
  pintar("p-encontrado", estado.leer().cofreEncontrado ? "Sí (el botón Sensor está escondido)" : "No");
  pintarRegistro();
}

async function grabarCofre() {
  if (grabando) return;
  if ((await gps.permiso()) !== "granted" && !(await gps.pedirPermiso())) {
    alert("La app no tiene permiso de ubicación.");
    return;
  }
  grabando = true;
  const b = $("btn-grabar-cofre");
  b.disabled = true;
  const resultado = await gps.grabarCofre(30000, ({ segundos, lecturas, precision }) => {
    pintar("p-cofre", `Grabando… ${segundos} de 30 s · ${lecturas} lecturas` + (precision ? ` · mejor ± ${Math.round(precision)} m` : ""));
  });
  grabando = false;
  b.disabled = false;
  if (!resultado) {
    alert("No llegó ninguna lectura útil del GPS. Revisa que la ubicación del celular esté encendida, espera a que el GPS se ubique y vuelve a intentarlo.");
  } else if (confirm(`Lectura: ± ${Math.round(resultado.precision)} m con ${resultado.lecturas} lecturas.` +
      (resultado.precision > 10 ? "\nOjo: la precisión es baja; conviene esperar un poco y regrabar." : "") +
      "\n¿Guardarla como la ubicación del cofre?")) {
    gps.guardarAjustes({ cofre: { lat: resultado.lat, lon: resultado.lon, precision: resultado.precision, lecturas: resultado.lecturas, fecha: Date.now() } });
    reactivarSensor(); // un cofre nuevo es una búsqueda nueva
    revisar();
  }
  pintarSensor();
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
