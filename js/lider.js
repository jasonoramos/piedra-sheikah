// Líder de cada región: se elige al azar sin repetir hasta que todos hayan sido líderes (y nunca
// el mismo dos veces seguidas). La pantalla muestra una ruleta de runas mientras suena el audio 03
// y al final el nombre.
import { GLIFOS, runaSVG } from "./runas.js";

// heroes: nombres; ronda: los que ya fueron líderes en esta vuelta; ultimo: el líder anterior.
// Regresa { elegido, ronda } o null si no hay nombres.
export function elegirLider(heroes, ronda, ultimo, azar = Math.random) {
  if (!heroes.length) return null;
  let vuelta = ronda.filter((h) => heroes.includes(h));
  let disponibles = heroes.filter((h) => !vuelta.includes(h));
  if (!disponibles.length) {
    vuelta = [];
    disponibles = heroes.length > 1 ? heroes.filter((h) => h !== ultimo) : heroes;
  }
  const elegido = disponibles[Math.floor(azar() * disponibles.length)];
  return { elegido, ronda: [...vuelta, elegido] };
}

// ---------- Ruleta ----------
const $ = (id) => document.getElementById(id);
const LETRAS = Object.keys(GLIFOS);
let giro = null;

export function prepararRuleta() {
  // 8 runas alrededor del círculo.
  const aro = $("ruleta-aro");
  aro.innerHTML = "";
  for (let i = 0; i < 8; i++) {
    const s = document.createElement("span");
    s.className = "runa-aro";
    s.style.setProperty("--i", i);
    s.innerHTML = runaSVG(LETRAS[(i * 5) % LETRAS.length]);
    aro.appendChild(s);
  }
}

// Empieza a girar: la runa del centro cambia rápido.
export function girarRuleta(region) {
  detenerRuleta();
  $("lider-region").textContent = region;
  $("lider-nombre").textContent = "";
  $("pantalla-lider").classList.remove("revelado");
  $("btn-lider-continuar").hidden = true;
  let i = 0;
  const centro = $("ruleta-centro");
  giro = setInterval(() => {
    i = (i + 7) % LETRAS.length;
    centro.innerHTML = runaSVG(LETRAS[i]);
  }, 90);
}

export function detenerRuleta() {
  clearInterval(giro);
  giro = null;
}

// Muestra el nombre.
export function revelarLider(nombre) {
  detenerRuleta();
  $("lider-nombre").textContent = nombre;
  $("pantalla-lider").classList.add("revelado");
  $("btn-lider-continuar").hidden = false;
  try { navigator.vibrate && navigator.vibrate([60, 40, 120]); } catch {}
}
