// Tabla única de eventos de la Piedra Sheikah. Cada QR o palabra en runas dispara un evento.
// QR: el contenido del código es "PIEDRA-SHEIKAH:" + qr. Runas: la palabra exacta en mayúsculas.

export const PREFIJO_QR = "PIEDRA-SHEIKAH:";

export const REGIONES = {
  establo:   "Establo",
  lonlon:    "Rancho Lon Lon",
  desierto:  "Desierto Gerudo",
  bosque:    "Bosque Perdido",
  santuario: "Santuario",
  castillo:  "Castillo",
  final:     "La Espada",
};

// Regiones con líder (en este orden se cuentan para el Compendio).
export const REGIONES_CON_LIDER = ["lonlon", "desierto", "bosque", "santuario", "castillo"];

export const EVENTOS = {
  DESPERTAR: {
    audio: "02_piedra_adivinanza.mp3", personaje: "Piedra Sheikah",
    recordar: "Donde las vacas esperan una canción…\nalguien llora por sus cucos.",
  },
  CORRAL: {
    qr: "CORRAL", runas: "CUCO",
    audio: "12_nina_corral.mp3", personaje: "Niña del Rancho", region: "lonlon",
  },
  LONLON: {
    qr: "LONLON", runas: "VACA",
    audio: "04_nina_rancho.mp3", personaje: "Niña del Rancho",
  },
  DESIERTO: {
    qr: "DESIERTO", runas: "ROCA",
    audio: "05_jefa_gerudo.mp3", personaje: "Jefa Gerudo", region: "desierto",
  },
  DUNA: {
    runas: "DUNA",
    personaje: "Piedra Sheikah", desbloquea: "sensor",
    recordar: "El Sensor de la Piedra ha despertado.",
  },
  DEKU: {
    qr: "DEKU", runas: "RAIZ",
    audio: "13_arbol_deku.mp3", personaje: "Gran Árbol Deku", region: "bosque",
    recordar: "Tres números: detrás de mis blancos.\nEl cuarto: ¿cuántos Árboles Deku ven ustedes aquí?\nLa tablita junto al candado les dirá el orden.",
  },
  NAVIDAD: {
    runas: "NAVIDAD",
    audio: "14_monje_despierta.mp3", personaje: "El Monje", region: "santuario",
  },
  PEDESTAL: {
    qr: "PEDESTAL", runas: "ESFERA",
    audio: "15_monje_despedida.mp3", personaje: "El Monje",
  },
  CASTILLO: {
    qr: "CASTILLO", runas: "MURO",
    audio: "06_ganon_risa.mp3", personaje: "Ganon", region: "castillo", desbloquea: "ganon",
  },
  // El final: un adulto los dispara en orden con el botón discreto del inicio (presión larga).
  GANON_HUYE: {
    audio: "07_ganon_huye.mp3", personaje: "Ganon",
  },
  PRINCESA_FINAL: {
    audio: "08_princesa_final.mp3", personaje: "La Princesa", region: "final",
  },
  AHORA_HEROES: {
    audio: "09_ahora_heroes.mp3", personaje: "La Princesa",
  },
};

// Pasos del final, en orden: el botón del inicio muestra solo el siguiente.
export const PASOS_FINAL = [
  { id: "GANON_HUYE", texto: "Ganon huye" },
  { id: "PRINCESA_FINAL", texto: "La Princesa" },
  { id: "AHORA_HEROES", texto: "¡Ahora, héroes!" },
];

// La Surface solo se usa al inicio, en el Establo: narrador (10), princesa (01), pausa mientras
// abren el baúl y narrador del Código del Héroe (11). Todo lo demás pasa en el celular.
export const SURFACE = {
  inicio: [
    { audio: "10_narrador_inicio.mp3", personaje: "" },
    { audio: "01_princesa_inicio.mp3", personaje: "La Princesa" },
  ],
  codigo: [
    { audio: "11_narrador_codigo.mp3", personaje: "" },
  ],
};

export const MUSICA_COMPENDIO = "musica_princesa.mp3";

export const AUDIO_LIDER = "03_piedra_lider.mp3";

export const TODOS_LOS_AUDIOS = [
  "01_princesa_inicio.mp3", "02_piedra_adivinanza.mp3", "03_piedra_lider.mp3",
  "04_nina_rancho.mp3", "05_jefa_gerudo.mp3", "06_ganon_risa.mp3", "07_ganon_huye.mp3",
  "08_princesa_final.mp3", "09_ahora_heroes.mp3", "10_narrador_inicio.mp3",
  "11_narrador_codigo.mp3", "12_nina_corral.mp3", "13_arbol_deku.mp3",
  "14_monje_despierta.mp3", "15_monje_despedida.mp3", "musica_princesa.mp3",
];

export function eventoDeQR(texto) {
  const t = (texto || "").trim().toUpperCase();
  if (!t.startsWith(PREFIJO_QR)) return null;
  const clave = t.slice(PREFIJO_QR.length);
  return Object.keys(EVENTOS).find((id) => EVENTOS[id].qr === clave) || null;
}

export function eventoDeRunas(palabra) {
  const p = (palabra || "").trim().toUpperCase();
  return Object.keys(EVENTOS).find((id) => EVENTOS[id].runas === p) || null;
}
