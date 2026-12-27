// RECONNAISSANCE PAR LA FORME : règles générales sur la silhouette, puis comparaison avec les vêtements déjà rangés.
// Tout se calcule sur l'appareil. `shape` = { grid: 144 chiffres (12 × 12, part de vêtement par case), ar: hauteur / largeur }.
const LIGHT = ['blanc', 'ecru', 'ivoire', 'gris-clair', 'gris-perle'], DENIM = ['denim', 'bleu-ardoise', 'bleu'];

const GRID = 12;
/** Réduit un masque (1 = vêtement) à sa silhouette, dans la boîte x0..x1, y0..y1. */
export function silhouette(fg, w, x0, y0, x1, y1) {
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  if (bw < GRID || bh < GRID) return null;
  let grid = '';
  for (let gy = 0; gy < GRID; gy++) for (let gx = 0; gx < GRID; gx++) {
    let n = 0, t = 0;
    for (let y = y0 + Math.floor(gy * bh / GRID); y < y0 + Math.floor((gy + 1) * bh / GRID); y++) for (let x = x0 + Math.floor(gx * bw / GRID); x < x0 + Math.floor((gx + 1) * bw / GRID); x++) { t++; n += fg[y * w + x]; }
    grid += Math.min(9, Math.floor(n / t * 10));
  }
  return { grid, ar: Math.round(bh / bw * 100) / 100 };
}

function read(shape) {
  const g = (x, y) => (+shape.grid[y * 12 + x] + +shape.grid[y * 12 + 11 - x]) / 18;
  const box = (x0, x1, y0, y1) => { let s = 0, n = 0; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { s += g(x, y); n++; } return s / n; };
  return {
    ar: shape.ar, fill: box(0, 11, 0, 11), top: box(0, 11, 0, 2), bot: box(0, 11, 9, 11), neck: box(5, 5, 0, 0), mid: box(5, 5, 4, 7),
    legs: box(2, 3, 9, 11) - box(5, 5, 9, 11),   // vide entre les jambes
    shoulder: box(0, 1, 0, 3), cuff: box(0, 1, 8, 10), // bord bas : rempli par une manche longue, vide sous une manche courte
  };
}

/** Type d'après la forme seule. Renvoie null si rien de net. */
export function byShape(shape, { color, gradient = 0, contrast = 0 } = {}) {
  if (!shape) return null;
  const f = read(shape), r = (category, confidence) => ({ category, confidence });
  if (f.ar >= 1.5 && f.legs > 0.25) return r(DENIM.includes(color) ? 'jean' : 'pantalon', 0.85);
  if (f.ar >= 1.55 && f.shoulder < 0.6 && f.cuff < 0.4 && f.fill < 0.8) return r('montre', 0.5);
  if (f.ar >= 1.9) return f.fill > 0.8 ? r('pantalon', 0.45) : r('accessoire', 0.4);
  // Chaussures : plus larges que hautes, le poids en bas, rien en haut au centre
  if (f.ar < 1 && f.neck < 0.5 && f.bot > f.top + 0.12) {
    if (f.ar >= 0.66 && f.fill < 0.68) return r('bottes', 0.5);
    return r(['marron', 'camel', 'cognac', 'chocolat', 'bordeaux'].includes(color) && gradient < 16 ? 'chaussures' : 'baskets', 0.6);
  }
  if (f.ar < 0.65) return r('accessoire', 0.6); // ceinture, lunettes
  if (f.ar <= 1.45 && f.legs > 0.08 && f.neck > 0.9 && f.top > 0.6 && f.mid > 0.9) return r('short', 0.75);
  if (f.cuff < 0.2 && f.mid > 0.9 && f.neck > 0.5 && f.ar < 1.5) return f.top > 0.55 ? r('tshirt', 0.75) : r('robe', 0.35);
  if (f.cuff > 0.7 && f.mid > 0.9 && f.ar >= 0.85) {
    if (f.neck > 0.95 && f.top > 0.85 && f.fill > 0.9) return r('sac', 0.35);
    if (f.ar >= 1.38 && contrast > 30) return r('manteau', 0.4);
    if (contrast > 32) return r('veste', 0.45);
    if ([...LIGHT, 'bleu-ciel', 'bleu-glacier'].includes(color) && f.ar > 1.24 && gradient < 12) return r('chemise', 0.4);
    return r('pull', 0.45);
  }
  if (f.ar >= 1.5 && f.bot > f.top) return r('robe', 0.4);
  if (f.ar > 0.8 && f.neck > 0.9 && f.bot > f.top + 0.05) return r('jupe', 0.35);
  return null;
}

function distance(a, b) {
  let s = 0;
  for (let y = 0; y < 12; y++) for (let x = 0; x < 6; x++) { const i = y * 12 + x, j = y * 12 + 11 - x; s += ((+a.grid[i] + +a.grid[j] - +b.grid[i] - +b.grid[j]) / 18) ** 2; }
  return Math.sqrt(s / 72) + 0.3 * Math.abs(Math.log(a.ar / b.ar));
}

/** Combine les règles et les pièces du dressing les plus proches par la forme. refs : [{ category, shape }]. */
export function guessType(shape, look = {}, refs = []) {
  const rule = byShape(shape, look);
  if (!shape) return null;
  const near = refs.filter(r => r.shape).map(r => ({ c: r.category, d: distance(shape, r.shape) })).filter(r => r.d < 0.3).sort((a, b) => a.d - b.d).slice(0, 4);
  const votes = {};
  for (const n of near) votes[n.c] = (votes[n.c] || 0) + 0.045 / (n.d + 0.045);
  if (rule) votes[rule.category] = (votes[rule.category] || 0) + rule.confidence;
  const ranked = Object.entries(votes).sort((a, b) => b[1] - a[1]);
  if (!ranked.length) return null;
  const total = ranked.reduce((s, v) => s + v[1], 0);
  return { category: ranked[0][0], confidence: Math.min(0.95, ranked[0][1] / (total + 0.25)), others: ranked.slice(1, 3).map(r => r[0]) };
}
