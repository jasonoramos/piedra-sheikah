// Runas de la Piedra Sheikah: se dibujan igual que en el códice impreso (fuentes/runes.py).
// GLIFOS y ORDEN_TECLADO salen de runes.py con random.Random(20261220):
//   GLIFOS: el reparto marco + marca de cada letra (igual que el códice).
//   ORDEN_TECLADO: el alfabeto revuelto con esa misma semilla (orden fijo del teclado).

export const GLIFOS = {
  A: ["triangle", "chevron"], B: ["square", "slash"], C: ["triangle", "ring"], D: ["triangle", "vbar"],
  E: ["triangle", "dots2"], F: ["circle", "chevron"], G: ["circle", "dots2"], H: ["square", "hbar"],
  I: ["square", "dot"], J: ["square", "cross"], K: ["square", "ring"], L: ["circle", "vbar"],
  M: ["square", "dots3"], N: ["triangle", "cross"], "Ñ": ["circle", "slash"], O: ["circle", "ring"],
  P: ["circle", "dot"], Q: ["triangle", "dots3"], R: ["circle", "cross"], S: ["square", "vbar"],
  T: ["square", "chevron"], U: ["triangle", "hbar"], V: ["triangle", "dot"], W: ["circle", "hbar"],
  X: ["triangle", "slash"], Y: ["circle", "dots3"], Z: ["square", "dots2"],
};

export const ORDEN_TECLADO = [..."OZÑNKGBURYWETPIFALHVXMJDQCS"];

// Mismo dibujo que rune_svg() de runes.py. El color lo pone el CSS (currentColor).
export function runaSVG(letra, size = 60) {
  const [marco, marca] = GLIFOS[letra];
  const w = size * 0.8, h = size;
  const sw = Math.max(1.5, size * 0.07);
  const cx = w / 2, cy = h / 2;
  const R = Math.min(w, h) * 0.40;
  const f = (n) => n.toFixed(2);
  const a = `fill="none" stroke="currentColor" stroke-width="${f(sw)}" stroke-linecap="round" stroke-linejoin="round"`;
  const partes = [];
  let icx, icy, ir;
  if (marco === "circle") {
    partes.push(`<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(R)}" ${a}/>`);
    [icx, icy, ir] = [cx, cy, R * 0.55];
  } else if (marco === "triangle") {
    const p = [[cx, cy - R * 1.05], [cx + R, cy + R * 0.75], [cx - R, cy + R * 0.75]];
    partes.push(`<polygon points="${p.map(([x, y]) => f(x) + "," + f(y)).join(" ")}" ${a}/>`);
    [icx, icy, ir] = [cx, cy + R * 0.18, R * 0.38];
  } else {
    partes.push(`<rect x="${f(cx - R * 0.9)}" y="${f(cy - R * 0.9)}" width="${f(R * 1.8)}" height="${f(R * 1.8)}" ${a}/>`);
    [icx, icy, ir] = [cx, cy, R * 0.52];
  }
  const d = sw * 0.95;
  const punto = (x, y, r) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="currentColor"/>`;
  const linea = (x1, y1, x2, y2) => `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" ${a}/>`;
  switch (marca) {
    case "dot": partes.push(punto(icx, icy, d)); break;
    case "dots2": for (const dx of [-ir * 0.6, ir * 0.6]) partes.push(punto(icx + dx, icy, d)); break;
    case "dots3":
      for (const [dx, dy] of [[0, -ir * 0.55], [-ir * 0.6, ir * 0.45], [ir * 0.6, ir * 0.45]]) partes.push(punto(icx + dx, icy + dy, d * 0.85));
      break;
    case "hbar": partes.push(linea(icx - ir, icy, icx + ir, icy)); break;
    case "vbar": partes.push(linea(icx, icy - ir, icx, icy + ir)); break;
    case "ring": partes.push(`<circle cx="${f(icx)}" cy="${f(icy)}" r="${f(ir * 0.55)}" ${a}/>`); break;
    case "chevron":
      partes.push(`<polyline points="${f(icx - ir * 0.8)},${f(icy - ir * 0.4)} ${f(icx)},${f(icy + ir * 0.45)} ${f(icx + ir * 0.8)},${f(icy - ir * 0.4)}" ${a}/>`);
      break;
    case "cross": partes.push(linea(icx - ir * 0.75, icy, icx + ir * 0.75, icy), linea(icx, icy - ir * 0.75, icx, icy + ir * 0.75)); break;
    case "slash": partes.push(linea(icx - ir * 0.7, icy + ir * 0.7, icx + ir * 0.7, icy - ir * 0.7)); break;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w.toFixed(1)} ${h.toFixed(1)}" aria-hidden="true">${partes.join("")}</svg>`;
}
