// Compendio de los Héroes: presentación de las fotos en el celular, para verla al cierre.
// Portada con los nombres, cada foto en su marco con la región y el líder, y un cierre.
// Avanza sola; tocar el lado derecho adelanta y el izquierdo regresa. Música de la princesa de fondo.
import * as fotos from "./fotos.js";
import { REGIONES, MUSICA_COMPENDIO } from "./eventos.js";
import * as estado from "./estado.js";

const $ = (id) => document.getElementById(id);
const DURACION = 6000;          // ms por diapositiva
const VOLUMEN_MUSICA = 0.55;

let diapos = [];
let i = 0;
let timer = null;
let urls = [];
let musica = null;
let abierto = false;

const escapar = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

export function prepararCompendio({ alSalir }) {
  $("compendio-atras").addEventListener("click", () => { mover(-1); });
  $("compendio-adelante").addEventListener("click", () => { mover(1); });
  $("btn-compendio-salir").addEventListener("click", alSalir);
}

export async function abrirCompendio() {
  abierto = true;
  const e = estado.leer();
  const todas = await fotos.listar();
  if (!abierto) return;
  liberar();
  diapos = [{ tipo: "portada", heroes: e.heroes }];
  for (const f of todas) {
    const url = URL.createObjectURL(f.blob);
    urls.push(url);
    diapos.push({ tipo: "foto", url, region: f.region, lider: e.lideres[f.region] || null });
  }
  if (!todas.length) diapos.push({ tipo: "vacio" });
  diapos.push({ tipo: "cierre", heroes: e.heroes });
  i = 0;
  pintar();
  iniciarMusica();
}

export function cerrarCompendio() {
  abierto = false;
  clearTimeout(timer);
  timer = null;
  if (musica) { musica.pause(); URL.revokeObjectURL(musica.src); musica = null; }
  liberar();
  $("compendio-diapo").innerHTML = "";
}

function liberar() {
  for (const u of urls) URL.revokeObjectURL(u);
  urls = [];
}

function mover(paso) {
  const j = Math.max(0, Math.min(diapos.length - 1, i + paso));
  if (j === i) return;
  i = j;
  pintar();
}

function pintar() {
  clearTimeout(timer);
  const d = diapos[i];
  const caja = $("compendio-diapo");
  const nueva = document.createElement("div");
  nueva.className = "diapo diapo-" + d.tipo;
  const nombres = (d.heroes || []).map(escapar).join('<span class="punto">·</span>');

  if (d.tipo === "portada") {
    nueva.innerHTML = `<div class="compendio-ojo"><span class="ojo"><span class="pupila"></span></span></div>
      <div class="compendio-titulo">Compendio<br><small>de los Héroes</small></div>
      ${nombres ? `<div class="compendio-nombres">${nombres}</div>` : ""}`;
  } else if (d.tipo === "foto") {
    nueva.innerHTML = `<div class="marco">
        <div class="marco-region">${escapar(REGIONES[d.region] || d.region)}</div>
        <div class="marco-foto"><img src="${d.url}" alt=""></div>
        <div class="marco-lider">${d.lider ? "Líder: " + escapar(d.lider) : "&nbsp;"}</div>
      </div>`;
  } else if (d.tipo === "vacio") {
    nueva.innerHTML = `<div class="compendio-titulo"><small>Todavía no hay fotos</small></div>`;
  } else {
    nueva.innerHTML = `<div class="compendio-ojo encendido"><span class="ojo"><span class="pupila"></span></span></div>
      <div class="compendio-titulo">Fin</div>
      ${nombres ? `<div class="compendio-nombres">${nombres}</div>` : ""}`;
  }
  caja.replaceChildren(nueva);
  $("compendio-progreso").textContent = d.tipo === "foto" ? `${diapos.slice(0, i + 1).filter((x) => x.tipo === "foto").length} / ${urls.length}` : "";
  // Avanza sola hasta el cierre, que se queda en pantalla.
  if (i < diapos.length - 1) timer = setTimeout(() => mover(1), DURACION);
}

async function iniciarMusica() {
  try {
    const r = await fetch("audio/" + MUSICA_COMPENDIO);
    if (!r.ok || !abierto) return;
    const url = URL.createObjectURL(await r.blob());
    if (!abierto) { URL.revokeObjectURL(url); return; }
    musica = new Audio(url);
    musica.loop = true;
    musica.volume = VOLUMEN_MUSICA;
    await musica.play();
  } catch { /* sin música: la presentación sigue igual */ }
}
