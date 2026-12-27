// Science des couleurs : conversion, plus proche couleur nommée, harmonie entre pièces.
import { COLORS, COLOR } from './data/catalog.js';

export function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToLab([r, g, b]) {
  const f = (c) => { c /= 255; return c > 0.04045 ? ((c + 0.055) / 1.055) ** 2.4 : c / 12.92; };
  const R = f(r), G = f(g), B = f(b);
  let x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  let y = (R * 0.2126 + G * 0.7152 + B * 0.0722);
  let z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const g3 = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  x = g3(x); y = g3(y); z = g3(z);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

export function rgbToHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
  }
  return [h, s, l];
}

export const labDist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

const PALETTE_LAB = COLORS.map(c => ({ ...c, lab: rgbToLab(hexToRgb(c.hex)) }));

/** Couleur nommée la plus proche d'un RGB mesuré. */
export function nearestColor(rgb) {
  const lab = rgbToLab(rgb);
  let best = PALETTE_LAB[0], bd = Infinity;
  for (const c of PALETTE_LAB) {
    // Le denim se reconnaît mieux avec une tolérance légèrement plus large.
    const d = labDist(lab, c.lab) * (c.id === 'denim' ? 0.92 : 1);
    if (d < bd) { bd = d; best = c; }
  }
  return best.id;
}

const hueOf = (id) => rgbToHsl(hexToRgb(COLOR[id]?.hex || '#808080'))[0];
const satOf = (id) => rgbToHsl(hexToRgb(COLOR[id]?.hex || '#808080'))[1];
const isNeutral = (id) => (COLOR[id]?.neutral || 0) >= 1;
const isAbsNeutral = (id) => (COLOR[id]?.neutral || 0) === 2;

/** Associations classiques reconnues par les stylistes (bonus). */
const CLASSIC_PAIRS = [
  ['marine', 'beige'], ['marine', 'blanc'], ['marine', 'camel'], ['marine', 'gris-clair'], ['marine', 'ecru'],
  ['noir', 'blanc'], ['noir', 'camel'], ['noir', 'gris-clair'], ['camel', 'blanc'], ['camel', 'ecru'],
  ['denim', 'blanc'], ['denim', 'marine'], ['denim', 'camel'], ['denim', 'ecru'], ['olive', 'ecru'], ['olive', 'beige'],
  ['kaki', 'blanc'], ['marron', 'bleu-ciel'], ['marron', 'ecru'], ['bordeaux', 'gris-clair'], ['bordeaux', 'marine'],
  ['bleu-ciel', 'beige'], ['bleu-ciel', 'marine'], ['anthracite', 'bleu-ciel'], ['anthracite', 'blanc'], ['vert', 'beige'],
  ['rose', 'marine'], ['rose', 'gris-clair'], ['jaune', 'marine'], ['orange', 'marine'], ['beige', 'blanc'], ['marron', 'beige'],
];
const pairKey = (a, b) => [a, b].sort().join('+');
const CLASSIC = new Set(CLASSIC_PAIRS.map(([a, b]) => pairKey(a, b)));

/** Score d'harmonie entre deux couleurs, de -2 (heurt) à +2 (classique). */
export function pairScore(a, b) {
  if (!a || !b) return 0;
  if (a === b) return isNeutral(a) ? 0.6 : 0.2; // ton sur ton
  if (CLASSIC.has(pairKey(a, b))) return 2;
  if (isAbsNeutral(a) || isAbsNeutral(b)) return 1.2;
  if (isNeutral(a) && isNeutral(b)) return 0.9;
  if (isNeutral(a) || isNeutral(b)) return 0.7;
  const d = Math.abs(hueOf(a) - hueOf(b)) % 360;
  const hd = Math.min(d, 360 - d);
  if (hd < 35) return 0.6;                // analogues
  if (hd > 150 && hd < 210) return 0.3;  // complémentaires : audacieux
  return satOf(a) > 0.45 && satOf(b) > 0.45 ? -2 : -0.8; // deux couleurs vives sans lien
}

/** Analyse la palette complète d'une tenue. Renvoie { score, notes[] }. */
export function paletteAnalysis(colorIds) {
  const cols = colorIds.filter(Boolean);
  const uniq = [...new Set(cols)];
  const accents = uniq.filter(c => !isNeutral(c));
  let score = 0, n = 0;
  for (let i = 0; i < uniq.length; i++) for (let j = i + 1; j < uniq.length; j++) { score += pairScore(uniq[i], uniq[j]); n++; }
  score = n ? score / n : 0.5;
  const notes = [];
  if (accents.length > 2) { score -= 1.2; notes.push('trop de couleurs vives'); }
  if (accents.length === 1) { score += 0.3; notes.push(`une seule touche de ${COLOR[accents[0]].label.toLowerCase()}`); }
  if (accents.length === 0 && uniq.length <= 3) { score += 0.2; notes.push('que des neutres'); }
  if (uniq.length === 1 && cols.length >= 3) notes.push('une seule couleur');
  const classic = [];
  for (let i = 0; i < uniq.length; i++) for (let j = i + 1; j < uniq.length; j++)
    if (CLASSIC.has(pairKey(uniq[i], uniq[j]))) classic.push(`${COLOR[uniq[i]].label.toLowerCase()} et ${COLOR[uniq[j]].label.toLowerCase()}`);
  return { score, notes, classic, accents };
}

/** Conseils de couleur pour le chat. */
export function colorAdvice(id) {
  const c = COLOR[id];
  if (!c) return null;
  const good = COLORS.filter(o => o.id !== id).map(o => ({ o, s: pairScore(id, o.id) })).filter(x => x.s >= 1.2).sort((a, b) => b.s - a.s).slice(0, 6).map(x => x.o.label.toLowerCase());
  const bad = COLORS.filter(o => o.id !== id && pairScore(id, o.id) <= -0.8).map(o => o.label.toLowerCase());
  return { label: c.label, good, bad };
}
