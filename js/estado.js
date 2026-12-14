// Estado del juego, guardado en el celular: si la app se cierra, sigue donde iba.
const CLAVE = "piedra-sheikah-estado";

function inicial() {
  return {
    despierta: false,
    region: "establo",
    desbloqueado: [],      // "sensor", "ganon"
    cofreEncontrado: false, // el Sensor ya llegó al cofre del desierto: se esconde
    ultimoEvento: null,    // para el botón Repetir
    usados: [],            // eventos ya disparados: si se repiten, solo suena su audio
    heroes: [],            // nombres (se escriben en el panel; solo viven en el celular)
    lideres: {},           // región → nombre
    rondaLideres: [],      // quiénes ya fueron líderes en esta vuelta
    ultimoLider: null,
    regionFoto: null,      // región elegida a mano en la Cámara (p. ej. "final"); se borra al cambiar de región
  };
}

let estado = cargar();

function cargar() {
  try {
    const s = JSON.parse(localStorage.getItem(CLAVE));
    return s ? { ...inicial(), ...s } : inicial();
  } catch {
    return inicial();
  }
}

export function leer() {
  return estado;
}

export function cambiar(cambios) {
  estado = { ...estado, ...cambios };
  localStorage.setItem(CLAVE, JSON.stringify(estado));
  return estado;
}

export function desbloquear(cosa) {
  if (!estado.desbloqueado.includes(cosa)) cambiar({ desbloqueado: [...estado.desbloqueado, cosa] });
}

// Reinicia el juego pero conserva los nombres de los héroes.
export function reiniciar() {
  const heroes = estado.heroes;
  estado = { ...inicial(), heroes };
  localStorage.setItem(CLAVE, JSON.stringify(estado));
  return estado;
}
