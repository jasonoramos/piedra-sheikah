// Escenas animadas del narrador en la Surface: 10 (la leyenda) y 11 (el Código del Héroe).
// Todo se dibuja en código. Cada escena es una línea de tiempo de GSAP en pausa: en cada cuadro se
// pone en el tiempo del audio (currentTime), así sigue sincronizada si el audio tarda en arrancar,
// se detiene o se repite desde el panel.
// Rendimiento: sin filtros. Los brillos y la bruma son <div> con degradado radial que solo cambian
// de posición, tamaño u opacidad (los mueve la tarjeta gráfica).
import { reproductor, enCurso } from "./audio.js";
import * as estado from "./estado.js";
import { GLIFOS, ORDEN_TECLADO, runaSVG } from "./runas.js";

const gsap = self.gsap;
const CY = -30; // centro de la escena: un poco arriba para dejar abajo las barras de la voz

// Tiempos de las palabras clave, en segundos del audio final (transcritos con Whisper, ±0.2 s).
// Para afinar la sincronía basta con cambiar estos números.
export const T10 = {
  hace: 1.4, diosas: 5.8, trifuerza: 9.9, tres: 11.3,
  valor: 13.4, sabiduria: 14.4, poder: 15.6, mientras: 16.6, unidos: 17.6, reino: 18.7,
  pero: 20.6, oscuridad: 23.1, estaNoche: 25.2, regresado: 26.5, leyenda: 27.8,
  heroes: 31.5, nadie: 32.4, pequenos: 34.3, valientes: 35.4, juntos: 36.4,
  heroes2: 37.9, princesa: 39.2, finVoz: 41.2, fin: 44.8,
};
export const T11 = {
  antes: 1.6, juramento: 5.6, escuchen: 6.8, leyes: [9.6, 14.3, 19.0, 23.0, 28.1],
  juran: 32.9, firmen: 34.6, suRuna: 37.0, advertencia: 37.9, espada: 40.6, jamas: 45.9,
  ahora: 48.1, piedra: 50.1, finVoz: 51.6, fin: 55.4,
};

// Número de lucecitas del 10: una por héroe. En la Surface se escribe el número en el panel (los
// nombres viven en el celular); si no, los nombres guardados en este dispositivo; si no, 5.
const CLAVE_HEROES = "piedra-sheikah-surface-heroes";
export function numeroHeroes() {
  const n = parseInt(localStorage.getItem(CLAVE_HEROES), 10);
  if (n > 0) return Math.min(n, 20);
  return Math.min(estado.leer().heroes.length, 20) || 5;
}
export function numeroHeroesGuardado() {
  const n = parseInt(localStorage.getItem(CLAVE_HEROES), 10);
  return n > 0 ? n : null;
}
export function guardarNumeroHeroes(n) {
  if (n > 0) localStorage.setItem(CLAVE_HEROES, String(Math.min(n, 20)));
  else localStorage.removeItem(CLAVE_HEROES);
}

// ---------- Colores ----------
const C = {
  oro: "255, 214, 110", oroClaro: "255, 240, 190", cian: "70, 225, 240", naranja: "255, 150, 60",
  blanco: "235, 252, 255", bruma: "62, 30, 96", plata: "205, 230, 245",
};
const rgba = (c, a) => `rgba(${c}, ${a})`;

// ---------- Piezas ----------
const ESCENAS = { "10_narrador_inicio.mp3": crear10, "11_narrador_codigo.mp3": crear11 };
export const tiene = (audio) => audio in ESCENAS && !!gsap;

let raiz = null, lienzo = null, tl = null, audioEscena = null, siguiendo = false;

function preparar() {
  if (raiz) return;
  raiz = document.getElementById("escena");
  raiz.innerHTML = `<svg class="escena-defs" width="0" height="0" aria-hidden="true"><defs>
    <linearGradient id="esc-oro" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff4c2"/><stop offset=".45" stop-color="#f4c74f"/><stop offset="1" stop-color="#b07c1c"/></linearGradient>
    <linearGradient id="esc-bronce" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a6c45"/><stop offset="1" stop-color="#43342a"/></linearGradient>
    <linearGradient id="esc-plata" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8ea3b3"/><stop offset=".5" stop-color="#f2f7fa"/><stop offset="1" stop-color="#8ea3b3"/></linearGradient>
    <linearGradient id="esc-colina1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#132a41"/><stop offset="1" stop-color="#0c1a2a"/></linearGradient>
    <linearGradient id="esc-colina2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0e2134"/><stop offset="1" stop-color="#091320"/></linearGradient>
  </defs></svg><div class="escena-lienzo"></div>`;
  lienzo = raiz.querySelector(".escena-lienzo");
  escalar();
  addEventListener("resize", escalar);
}

// El dibujo mide 1200×1000 unidades al centro; se escala para que quepa en la pantalla.
function escalar() {
  const s = Math.min(innerWidth / 1200, innerHeight / 1000);
  lienzo.style.transform = `scale(${s})`;
}

// Un <div> posicionado por su centro en (x, y), relativo al centro de su padre.
function pieza(padre, { w = 0, h = 0, x = 0, y = 0, fondo = "", html = "", clase = "", o = 1 } = {}) {
  const d = document.createElement("div");
  d.className = "pieza" + (clase ? " " + clase : "");
  d.style.width = w + "px";
  d.style.height = h + "px";
  if (fondo) d.style.background = fondo;
  if (html) d.innerHTML = html;
  padre.appendChild(d);
  gsap.set(d, { x, y, xPercent: -50, yPercent: -50, opacity: o, force3D: true });
  return d;
}
const grupo = (padre, x = 0, y = 0, o = 1) => pieza(padre, { x, y, o });
// Brillo suave: degradado radial preparado (sin filtros).
const brillo = (padre, r, color, a, opts = {}) =>
  pieza(padre, { w: r * 2, h: (opts.alto || r) * 2, fondo: `radial-gradient(closest-side, ${rgba(color, a)}, ${rgba(color, a * 0.35)} 45%, ${rgba(color, 0)})`, ...opts });
const punto = (padre, r, color, opts = {}) =>
  pieza(padre, { w: r * 2, h: r * 2, fondo: color, clase: "redondo", ...opts });

// Generador al azar con semilla: la escena siempre sale igual.
function azar(semilla) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Tres triángulos de oro (diseño propio). Centroides relativos al centro del triángulo grande.
const TRI = [
  { nombre: "poder", x: 0, y: -104, dx: 0, dy: -1, giro: 0 },
  { nombre: "valor", x: -90, y: 52, dx: -0.866, dy: 0.5, giro: -9 },
  { nombre: "sabiduria", x: 90, y: 52, dx: 0.866, dy: 0.5, giro: 9 },
];
const PUNTOS_TRI = "0,-100 86.6,50 -86.6,50";
function triangulo(padre, t) {
  const g = grupo(padre, t.x, t.y);
  const resplandor = brillo(g, 150, C.oro, 0.55, { o: 0 });
  const svg = pieza(g, {
    w: 200, h: 220,
    html: `<svg viewBox="-100 -110 200 220" width="200" height="220"><polygon class="bronce" points="${PUNTOS_TRI}" fill="url(#esc-bronce)" stroke="#a88655" stroke-width="2" stroke-linejoin="round" opacity="0"/><polygon class="oro" points="${PUNTOS_TRI}" fill="url(#esc-oro)" stroke="#fff0b3" stroke-width="2" stroke-linejoin="round"/></svg>`,
  });
  return { g, resplandor, svg, oro: svg.querySelector(".oro"), bronce: svg.querySelector(".bronce"), ...t };
}

// Polvo de luz cian que flota toda la escena.
function polvo(padre, tl, n, dur, semilla) {
  const r = azar(semilla);
  const capa = grupo(padre);
  for (let k = 0; k < n; k++) {
    const p = punto(capa, 2 + r() * 2.5, rgba(C.cian, 0.5 + r() * 0.4), { x: (r() - 0.5) * 1500, y: (r() - 0.5) * 1000, o: 0.25 + r() * 0.5 });
    const d = 5 + r() * 6;
    tl.to(p, { y: "-=" + (30 + r() * 50), x: "+=" + (r() - 0.5) * 40, duration: d, repeat: Math.ceil(dur / d), yoyo: true }, 0);
  }
  return capa;
}

// ---------- 10: la leyenda ----------
function crear10(tl, { heroes }) {
  const T = T10;
  const r = azar(20261220);
  const fondoFrio = pieza(lienzo, { w: 3000, h: 2000, fondo: "rgba(14, 20, 52, 0.45)", o: 0 });
  const capaPolvo = polvo(lienzo, tl, 46, T.fin, 7);
  gsap.set(capaPolvo, { opacity: 0 });
  tl.to(capaPolvo, { opacity: 1, duration: 2.5 }, 0);

  // Colinas del reino con lucecitas cálidas.
  const colinas = pieza(lienzo, {
    w: 1900, h: 380, y: 340 + 260, o: 0,
    html: `<svg viewBox="0 0 1900 380" width="1900" height="380"><path d="M0,380 L0,150 C210,95 400,140 590,110 C790,78 940,130 1130,100 C1330,70 1520,125 1900,92 L1900,380 Z" fill="url(#esc-colina1)"/><path d="M0,380 L0,225 C190,185 430,235 650,196 C850,160 1010,210 1210,186 C1430,158 1610,206 1900,180 L1900,380 Z" fill="url(#esc-colina2)"/></svg>`,
  });
  const luces = [];
  for (let k = 0; k < 16; k++) {
    const x = -720 + k * 96 + (r() - 0.5) * 50;
    const l = grupo(colinas, 950 + x, 150 + r() * 60, 0); // las colinas tienen tamaño: el origen es su esquina
    brillo(l, 16, C.naranja, 0.7);
    punto(l, 2.5, "#ffd9a8");
    luces.push(l);
  }

  // Bruma morada ligera: solo desde las orillas.
  const BRUMAS = [[-760, -340, 520, 380], [780, -300, 520, 400], [-800, 300, 560, 360], [800, 340, 560, 360], [-160, -620, 700, 300], [260, 640, 700, 300]];
  const brumas = BRUMAS.map(([x, y, rx, ry]) => {
    const b = brillo(lienzo, rx, C.bruma, 0.85, { alto: ry, x: x * 1.35, y: y * 1.35, o: 0 });
    return { b, x, y };
  });
  const velo = brillo(lienzo, 380, C.bruma, 0.6, { alto: 300, y: CY, o: 0 });

  // Halo, contorno y triángulos.
  const centro = grupo(lienzo, 0, CY);
  const halo = brillo(centro, 470, C.oro, 0.4, { o: 0 });
  const contorno = pieza(centro, {
    w: 400, h: 460,
    html: `<svg viewBox="-200 -230 400 460" width="400" height="460" fill="none" stroke="#ffd86b" stroke-width="3" stroke-linejoin="round"><path class="fuera" d="M0,-208 L180,104 L-180,104 Z" stroke-dasharray="1080" stroke-dashoffset="1080"/><path class="dentro" d="M-90,-52 L90,-52 L0,104 Z" stroke-dasharray="540" stroke-dashoffset="540"/></svg>`,
  });
  const tris = TRI.map((t) => triangulo(centro, t));
  gsap.set(contorno, { opacity: 0 });
  tl.to(contorno, { opacity: 1, duration: 0.3 }, T.trifuerza);
  for (const t of tris) gsap.set(t.g, { x: t.x + t.dx * 44, y: t.y + t.dy * 44, scale: 0.4, opacity: 0 });
  const anillo = pieza(centro, { w: 420, h: 420, clase: "redondo anillo-oro", o: 0 });

  // 0–9.9: resplandor y las chispas de las diosas.
  tl.to(halo, { opacity: 0.35, duration: 4 }, T.hace);
  const VERTICES = [[0, -208], [180, 104], [-180, 104]];
  VERTICES.forEach(([x, y], k) => {
    const c = grupo(centro, x * 0.4 + (k - 1) * 220, -640, 0);
    brillo(c, 46, C.oro, 0.9);
    punto(c, 5, "#fff8dc");
    const t0 = T.diosas + k * 0.35;
    tl.to(c, { opacity: 1, duration: 0.6 }, t0)
      .to(c, { x, y, duration: T.trifuerza - 0.2 - t0, ease: "sine.inOut" }, t0)
      .to(c, { scale: 2.2, duration: 0.35, ease: "power2.out" }, T.trifuerza)
      .to(c, { scale: 0.6, opacity: 0, duration: 1.6 }, T.trifuerza + 0.35);
  });
  // 9.9: se traza el contorno.
  tl.to(contorno.querySelector(".fuera"), { attr: { "stroke-dashoffset": 0 }, duration: 2.6, ease: "power1.inOut" }, T.trifuerza)
    .to(contorno.querySelector(".dentro"), { attr: { "stroke-dashoffset": 0 }, duration: 1.6, ease: "power1.inOut" }, T.tres)
    .to(halo, { opacity: 0.55, duration: 2 }, T.trifuerza);

  // 13.4 / 14.4 / 15.6: un triángulo de oro por virtud, con destello.
  const orden = { valor: T.valor, sabiduria: T.sabiduria, poder: T.poder };
  for (const t of tris) {
    const t0 = orden[t.nombre];
    const destello = brillo(centro, 170, C.oroClaro, 1, { x: t.x + t.dx * 44, y: t.y + t.dy * 44, o: 0 });
    tl.to(t.g, { opacity: 1, scale: 1, duration: 0.8, ease: "back.out(1.7)" }, t0)
      .fromTo(destello, { opacity: 1, scale: 0.2 }, { opacity: 0, scale: 1.5, duration: 1.1, ease: "power2.out", immediateRender: false }, t0);
  }
  tl.to(contorno, { opacity: 0.25, duration: 1.5 }, T.poder);

  // 16.6–17.6: se unen; pulso y anillo de luz.
  for (const t of tris) tl.to(t.g, { x: t.x, y: t.y, duration: 1.0, ease: "power2.inOut" }, T.mientras);
  tl.to(contorno, { opacity: 0, duration: 0.8 }, T.mientras)
    .to(halo, { opacity: 1, scale: 1.15, duration: 0.5, ease: "power2.out" }, T.unidos)
    .to(halo, { opacity: 0.7, scale: 1, duration: 1.5 }, T.unidos + 0.5)
    .fromTo(anillo, { opacity: 0.9, scale: 0.6 }, { opacity: 0, scale: 2.6, duration: 2.2, ease: "power1.out", immediateRender: false }, T.unidos);

  // 18.7: el reino en paz. Suben las colinas, se encienden sus luces, los triángulos respiran.
  tl.to(colinas, { y: 340, opacity: 1, duration: 2.2, ease: "power2.out" }, T.reino);
  luces.forEach((l, k) => tl.to(l, { opacity: 1, duration: 0.6 }, T.reino + 0.6 + k * 0.08));
  tl.to(halo, { opacity: 0.85, duration: 0.9, repeat: 1, yoyo: true }, T.reino + 0.4);

  // 20.6: el brillo titila y todo se enfría.
  [0, 0.25, 0.45, 0.8, 1.1].forEach((d, k) => tl.to(halo, { opacity: k % 2 ? 0.7 : 0.3, duration: 0.15 }, T.pero + d));
  tl.to(fondoFrio, { opacity: 1, duration: 2.5 }, T.pero)
    .to(halo, { opacity: 0.4, duration: 1.5 }, T.pero + 1.3);

  // 23.1: bruma morada ligera desde las orillas; se apagan las luces del reino y el polvo.
  brumas.forEach(({ b, x, y }, k) => tl.to(b, { x, y, opacity: 0.9, duration: 3.2, ease: "sine.out" }, T.oscuridad + k * 0.15));
  luces.forEach((l, k) => tl.to(l, { opacity: 0, duration: 0.4 }, T.oscuridad + 0.3 + ((k * 7) % 16) * 0.12));
  tl.to(capaPolvo, { opacity: 0.25, duration: 2 }, T.oscuridad);

  // 25.2–26.5: la sombra alcanza los triángulos: se oscurecen a bronce y se separan.
  tl.to(velo, { opacity: 1, duration: 2.2 }, T.estaNoche)
    .to(halo, { opacity: 0.1, duration: 2 }, T.estaNoche);
  for (const t of tris) {
    tl.to(t.oro, { opacity: 0, duration: 2.2 }, T.estaNoche)
      .to(t.bronce, { opacity: 1, duration: 1.2 }, T.estaNoche)
      .to(t.g, { x: t.x + t.dx * 140, y: t.y + t.dy * 140, rotation: t.giro, duration: 3, ease: "sine.inOut" }, T.estaNoche + 0.6);
  }
  tl.to(velo, { opacity: 0.45, duration: 2 }, T.regresado + 1);

  // 27.8–31.5: los triángulos de bronce siguen a la vista y laten muy tenue.
  for (const t of tris) {
    tl.to(t.resplandor, { opacity: 0.32, duration: 1.3, repeat: 6, yoyo: true }, T.regresado);
  }

  // 31.5–36.4: una lucecita por héroe; laten (pequeños), se vuelven naranja (valientes) y se juntan.
  const lucecitas = [];
  const n = Math.max(1, heroes);
  const giro0 = r() * Math.PI * 2;
  for (let k = 0; k < n; k++) {
    const ang = giro0 + (k / n) * Math.PI * 2 + (r() - 0.5) * (Math.PI / n);
    const rad = 330 + r() * 170;
    const x = Math.cos(ang) * rad * 1.25, y = Math.min(250, CY + Math.sin(ang) * rad * 0.82);
    const l = grupo(lienzo, x, y, 0);
    const vaiven = grupo(l);
    const fria = brillo(vaiven, 70, C.blanco, 0.8);
    const calida = brillo(vaiven, 78, C.naranja, 0.95, { o: 0 });
    const nucleo = punto(vaiven, 9, "#ffffff");
    lucecitas.push({ l, vaiven, fria, calida, nucleo });
    const t0 = T.heroes + (k / n) * 2.0;
    tl.fromTo(l, { opacity: 0, scale: 0.2 }, { opacity: 1, scale: 1, duration: 0.7, ease: "back.out(2)", immediateRender: false }, t0)
      .to(vaiven, { y: -10, duration: 1.1 + r() * 0.5, repeat: 5, yoyo: true }, t0);
  }
  lucecitas.forEach(({ l }, k) => tl.to(l, { scale: 1.55, duration: 0.3, repeat: 1, yoyo: true, ease: "power1.inOut" }, T.pequenos + k * 0.04));
  lucecitas.forEach(({ calida, fria, nucleo }, k) => {
    tl.to(calida, { opacity: 1, duration: 0.6 }, T.valientes + k * 0.05)
      .to(fria, { opacity: 0.25, duration: 0.6 }, T.valientes + k * 0.05)
      .to(nucleo, { backgroundColor: "#fff1d6", duration: 0.6 }, T.valientes + k * 0.05);
  });
  lucecitas.forEach(({ l }, k) => tl.to(l, { x: 0, y: CY, scale: 0.7, duration: 1.4, ease: "power2.inOut" }, T.juntos + k * 0.06));
  // La sombra retrocede al juntarse.
  brumas.forEach(({ b, x, y }) => tl.to(b, { x: x * 1.4, y: y * 1.4, opacity: 0.2, duration: 3 }, T.juntos));
  tl.to(velo, { opacity: 0, duration: 2 }, T.juntos)
    .to(fondoFrio, { opacity: 0.3, duration: 3 }, T.juntos);

  // 37.9–41.2: el punto crece hasta un círculo de luz cian y blanca (da paso a la princesa).
  const luz = brillo(lienzo, 420, C.blanco, 0.95, { y: CY, o: 0 });
  const luzCian = brillo(lienzo, 520, C.cian, 0.45, { y: CY, o: 0 });
  const aro = pieza(lienzo, { w: 520, h: 520, y: CY, clase: "redondo anillo-cian", o: 0 });
  gsap.set([luz, luzCian], { scale: 0.08 });
  gsap.set(aro, { scale: 0.2 });
  tl.to(luz, { opacity: 1, scale: 0.25, duration: 0.8 }, T.heroes2 - 0.3)
    .to(lucecitas.map((x) => x.l), { opacity: 0, duration: 0.8 }, T.heroes2)
    .to(luz, { scale: 1, duration: 2.6, ease: "power1.inOut" }, T.princesa - 0.5)
    .to(luzCian, { opacity: 1, scale: 1.05, duration: 2.8, ease: "power1.inOut" }, T.princesa - 0.5)
    .to(aro, { opacity: 0.8, scale: 1, duration: 2.6, ease: "power2.out" }, T.princesa - 0.3)
    .to(tris.map((t) => t.g), { opacity: 0, duration: 2 }, T.princesa)
    .to(brumas.map((x) => x.b), { opacity: 0, duration: 2 }, T.princesa)
    .to(colinas, { opacity: 0, duration: 2 }, T.princesa);
  // 41.2–44.8: la luz se queda un momento y se desvanece.
  tl.to(aro, { scale: 1.12, opacity: 0.5, duration: 2 }, T.finVoz)
    .to(lienzo, { opacity: 0, duration: 2.2, ease: "power1.in" }, T.fin - 2.4);
}

// ---------- 11: el Código del Héroe ----------
function crear11(tl) {
  const T = T11;
  const capaPolvo = polvo(lienzo, tl, 30, T.fin, 11);
  gsap.set(capaPolvo, { opacity: 0 });
  tl.to(capaPolvo, { opacity: 0.6, duration: 3 }, 0);

  const centro = grupo(lienzo, 0, CY, 0);
  tl.to(centro, { opacity: 1, duration: 1.8 }, 0);

  // La Espada (opcional del guion, diseño propio: hoja plateada y guarda recta), detrás de todo.
  const espada = grupo(centro, 0, 0, 0);
  gsap.set(espada, { scale: 0.76 });
  brillo(espada, 140, C.plata, 0.35, { alto: 400 });
  pieza(espada, {
    w: 160, h: 720,
    html: `<svg viewBox="-80 -360 160 720" width="160" height="720"><circle cx="0" cy="-332" r="17" fill="url(#esc-plata)"/><rect x="-11" y="-316" width="22" height="98" rx="6" fill="#2a4660"/><path d="M-11,-292 L11,-292 M-11,-268 L11,-268 M-11,-244 L11,-244" stroke="#5f88a8" stroke-width="3"/><rect x="-80" y="-220" width="160" height="18" rx="5" fill="url(#esc-plata)"/><polygon points="-18,-202 18,-202 18,250 0,332 -18,250" fill="url(#esc-plata)"/><line x1="0" y1="-192" x2="0" y2="240" stroke="#a9bccb" stroke-width="3"/></svg>`,
  });

  // Anillo de 27 runas (orden del teclado: no forman palabras), apagadas.
  const R = 318;
  const anillo = grupo(centro);
  const runas = ORDEN_TECLADO.filter((l) => GLIFOS[l]).map((letra, k) => {
    const ang = -Math.PI / 2 + (k / 27) * Math.PI * 2;
    const x = Math.cos(ang) * R, y = Math.sin(ang) * R;
    const g = grupo(anillo, x, y);
    const luzC = brillo(g, 46, C.cian, 0.6, { o: 0 });
    const luzN = brillo(g, 50, C.naranja, 0.7, { o: 0 });
    const glifo = pieza(g, { w: 40, h: 50, html: runaSVG(letra, 50), clase: "runa-escena" });
    gsap.set(glifo, { color: "rgba(127, 163, 179, 0.4)" });
    const chispa = punto(g, 4, "#ffd9a8", { o: 0 });
    return { g, luzC, luzN, glifo, chispa, ang };
  });
  const trazo = pieza(centro, {
    w: 800, h: 800,
    html: `<svg viewBox="-400 -400 800 800" width="800" height="800"><circle r="374" fill="none" stroke="${rgba(C.cian, 0.75)}" stroke-width="2.5" stroke-dasharray="2350" stroke-dashoffset="2350" transform="rotate(-90)"/></svg>`,
  });

  // Triángulos ya unidos, girando despacio (una vuelta por minuto).
  const tri = grupo(centro, 0, 0);
  const halo = brillo(tri, 330, C.oro, 0.45, { o: 0.55 });
  const giro = grupo(tri);
  gsap.set(giro, { scale: 0.72 });
  TRI.forEach((t) => triangulo(giro, t));
  tl.to(giro, { rotation: 360 * (T.fin / 60), duration: T.fin, ease: "none" }, 0)
    .to(halo, { opacity: 0.8, duration: 2.5, repeat: Math.ceil(T.fin / 2.5), yoyo: true }, 0);

  // 5.6: se traza un círculo cian alrededor del anillo.
  tl.to(trazo.querySelector("circle"), { attr: { "stroke-dashoffset": 0 }, duration: 2.8, ease: "power1.inOut" }, T.juramento);

  // Cada ley enciende un quinto del anillo, en barrido suave; los triángulos laten.
  const tam = [6, 5, 6, 5, 5];
  let i = 0;
  T.leyes.forEach((t0, ley) => {
    for (let j = 0; j < tam[ley]; j++, i++) {
      const u = runas[i];
      tl.to(u.glifo, { color: "#46e1f0", duration: 0.7 }, t0 + j * 0.28)
        .to(u.luzC, { opacity: 1, duration: 0.7 }, t0 + j * 0.28);
    }
    tl.to(tri, { scale: 1.06, duration: 0.6, repeat: 1, yoyo: true, ease: "power1.inOut" }, t0);
  });

  // 32.9–37: el anillo se calienta a naranja; cada runa suelta una chispita (la runa de cada héroe).
  runas.forEach((u, k) => {
    const t0 = T.juran + 0.4 + k * 0.06;
    tl.to(u.glifo, { color: "#ff963c", duration: 1.2 }, t0)
      .to(u.luzC, { opacity: 0, duration: 1.2 }, t0)
      .to(u.luzN, { opacity: 1, duration: 1.2 }, t0);
    const t1 = T.suRuna + k * 0.05;
    tl.fromTo(u.chispa, { opacity: 1, x: 0, y: 0 }, { opacity: 0, x: Math.cos(u.ang) * 90, y: Math.sin(u.ang) * 90, duration: 1.4, ease: "power1.out", immediateRender: false }, t1);
  });

  // 37.9: baja la luz para la advertencia. 40.6: la Espada duerme y respira. 45.9: se apaga.
  tl.to([anillo, trazo], { opacity: 0.55, duration: 1.2 }, T.advertencia)
    .to(espada, { opacity: 0.85, duration: 1.8 }, T.espada)
    .to(espada, { opacity: 0.55, duration: 1.4, repeat: 2, yoyo: true }, T.espada + 1.8)
    .to(espada, { opacity: 0, duration: 2.2 }, T.jamas);
  // 48.1: todo vuelve a brillar.
  tl.to([anillo, trazo], { opacity: 1, duration: 1 }, T.ahora)
    .to(tri, { scale: 1.08, duration: 1 }, T.ahora);

  // 50.1–55.4: todo se contrae al centro y se vuelve el ojo de la Piedra.
  const ojo = pieza(lienzo, { w: 240, h: 240, y: CY, clase: "redondo ojo-escena", html: `<span class="pupila"></span>`, o: 0 });
  gsap.set(ojo, { scale: 0.3 });
  tl.to(anillo, { scale: 0.4, opacity: 0, duration: 2.6, ease: "power2.in" }, T.piedra)
    .to(trazo, { scale: 0.35, opacity: 0, duration: 2.4, ease: "power2.in" }, T.piedra)
    .to(tri, { scale: 0.1, opacity: 0, duration: 2.6, ease: "power2.in" }, T.piedra + 0.3)
    .to(capaPolvo, { opacity: 0.2, duration: 2 }, T.piedra)
    .to(ojo, { opacity: 1, scale: 1, duration: 1.6, ease: "back.out(1.4)" }, T.piedra + 2.2)
    .to(lienzo, { opacity: 0, duration: 1.0 }, T.fin - 1.0);
}

// ---------- Control ----------
// Arma la escena de un audio y la deja siguiendo al reproductor.
export function iniciar(audio, opciones = {}) {
  if (!tiene(audio)) return false;
  preparar();
  construir(audio, opciones);
  siguiendo = true;
  return true;
}

function construir(audio, opciones) {
  detenerSeguimiento();
  if (tl) tl.kill();
  lienzo.innerHTML = "";
  gsap.set(lienzo, { opacity: 1 });
  audioEscena = audio;
  tl = gsap.timeline({ paused: true, defaults: { ease: "sine.inOut" } });
  ESCENAS[audio](tl, { heroes: numeroHeroes(), ...opciones });
  tl.time(0);
  raiz.hidden = false;
  gsap.ticker.add(seguir);
}

// En cada cuadro: el tiempo de la escena es el del audio (si el audio cargado es el suyo).
function seguir() {
  if (!siguiendo || !tl) return;
  tl.time(enCurso() === audioEscena ? reproductor.currentTime : 0);
}

function detenerSeguimiento() {
  gsap.ticker.remove(seguir);
}

// Al terminar el audio: deja el último cuadro.
export function soltar() {
  siguiendo = false;
  detenerSeguimiento();
}

export function ocultar() {
  soltar();
  if (tl) { tl.kill(); tl = null; }
  if (raiz) { raiz.hidden = true; lienzo.innerHTML = ""; }
  audioEscena = null;
}

// Vista previa (para revisar sin audio y generar el video): pone la escena en el segundo t.
export function vista(audio, t, opciones = {}) {
  preparar();
  if (audioEscena !== audio || !tl) construir(audio, opciones);
  siguiendo = false;
  detenerSeguimiento();
  tl.time(t);
}
