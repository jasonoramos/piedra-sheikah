// Teclado de runas: 27 runas en orden revuelto pero fijo. Sin botón de enviar: la palabra se
// reconoce sola en cuanto coincide con un código. Es "equivocado" si llega a 7 runas sin
// coincidir o si pasan 6 s sin tocar (el tiempo corre desde la primera runa).
import { ORDEN_TECLADO, runaSVG } from "./runas.js";
import { eventoDeRunas } from "./eventos.js";

const $ = (id) => document.getElementById(id);
const MAXIMO = 7;          // NAVIDAD, la más larga
const ESPERA = 6000;       // ms sin tocar

let escrito = [];
let reloj = null;
let bloqueado = false;
let alReconocer = null;

export function prepararTeclado(fn) {
  alReconocer = fn;
  const rejilla = $("rejilla-runas");
  for (const letra of ORDEN_TECLADO) {
    const b = document.createElement("button");
    b.className = "tecla";
    b.innerHTML = runaSVG(letra);
    b.addEventListener("click", () => tocar(letra));
    rejilla.appendChild(b);
  }
  const borrar = document.createElement("button");
  borrar.className = "tecla borrar";
  borrar.setAttribute("aria-label", "Borrar");
  borrar.textContent = "⌫";
  borrar.addEventListener("click", borrarUna);
  rejilla.appendChild(borrar);
}

// Vacía la línea y detiene el reloj (al abrir o salir del teclado).
export function limpiarTeclado() {
  clearTimeout(reloj);
  reloj = null;
  bloqueado = false;
  escrito = [];
  pintar();
  $("pantalla-teclado").classList.remove("apagada");
  $("linea-runas").classList.remove("error", "acierto");
}

function pintar() {
  $("linea-runas").innerHTML = escrito.map((l) => `<span class="runa">${runaSVG(l)}</span>`).join("");
}

function reiniciarReloj() {
  clearTimeout(reloj);
  reloj = escrito.length ? setTimeout(equivocado, ESPERA) : null;
}

function tocar(letra) {
  if (bloqueado) return;
  vibrar(12);
  escrito.push(letra);
  pintar();
  const id = eventoDeRunas(escrito.join(""));
  if (id) {
    clearTimeout(reloj);
    bloqueado = true;
    $("linea-runas").classList.add("acierto");
    setTimeout(() => { limpiarTeclado(); alReconocer && alReconocer(id); }, 700);
  } else if (escrito.length >= MAXIMO) {
    equivocado();
  } else {
    reiniciarReloj();
  }
}

function borrarUna() {
  if (bloqueado || !escrito.length) return;
  vibrar(12);
  escrito.pop();
  pintar();
  reiniciarReloj();
}

function equivocado() {
  clearTimeout(reloj);
  reloj = null;
  bloqueado = true;
  sonidoNo();
  vibrar([60, 40, 60]);
  $("linea-runas").classList.add("error");
  $("pantalla-teclado").classList.add("apagada");
  setTimeout(limpiarTeclado, 700);
}

function vibrar(p) {
  try { navigator.vibrate && navigator.vibrate(p); } catch {}
}

// Sonido suave de "no": dos notas que bajan, generadas en el momento (no necesita archivo).
let ctxAudio = null;
function sonidoNo() {
  try {
    ctxAudio = ctxAudio || new AudioContext();
    if (ctxAudio.state === "suspended") ctxAudio.resume();
    const t0 = ctxAudio.currentTime + 0.02;
    [[330, 0], [247, 0.18]].forEach(([frec, desfase]) => {
      const osc = ctxAudio.createOscillator();
      const vol = ctxAudio.createGain();
      osc.type = "triangle";
      osc.frequency.value = frec;
      const t = t0 + desfase;
      vol.gain.setValueAtTime(0, t);
      vol.gain.linearRampToValueAtTime(0.35, t + 0.02);
      vol.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
      osc.connect(vol).connect(ctxAudio.destination);
      osc.start(t);
      osc.stop(t + 0.35);
    });
  } catch {}
}
