// ANALYSE FINE DES COULEURS : luminosité, saturation, sous-ton et contraste, dans l'espace perceptuel CIE Lab.
// Source : la couleur mesurée sur la photo quand elle confirme la couleur de la fiche, sinon la couleur de la fiche.
import { COLOR } from './data/catalog.js';
import { hexToRgb, rgbToLab } from './colors.js';

const cache = new Map();
function lch(hex) {
  if (!cache.has(hex)) {
    const [L, a, b] = rgbToLab(hexToRgb(hex));
    let hue = Math.atan2(b, a) * 180 / Math.PI; if (hue < 0) hue += 360;
    cache.set(hex, { hex, L, a, b, C: Math.hypot(a, b), h: hue });
  }
  return cache.get(hex);
}
export const labOf = lch;

/** Sous-ton d'une couleur : chaud (tire vers le jaune), froid (tire vers le bleu) ou neutre. */
export function undertone({ C, h, b }) {
  if (C < 4) return 'neutre';
  if (C < 11) return b > 3 ? 'chaud' : b < -2 ? 'froid' : 'neutre';
  if (h >= 22 && h <= 118) return 'chaud';
  if (h > 165 && h < 345) return 'froid';
  return 'neutre'; // verts moyens, rouges francs
}
export const depthLabel = (L) => (L < 25 ? 'très foncé' : L < 45 ? 'foncé' : L < 65 ? 'moyen' : L < 85 ? 'clair' : 'très clair');
export const chromaLabel = (C) => (C < 8 ? 'quasi neutre' : C < 24 ? 'sourde' : C < 45 ? 'franche' : 'vive');

/** Profil couleur d'une pièce : { hex, L, C, h, undertone, depth, chroma, measured }. */
const ACHROMATIC = ['noir', 'blanc', 'anthracite', 'gris-clair', 'gris-moyen', 'gris-perle', 'argent'];
export function tone(it) {
  const declared = COLOR[it?.colors?.[0]]?.hex || null;
  const hex = it?.m?.measured ? it.m.main : declared;
  if (!hex) return null;
  const c = lch(hex);
  return { ...c, undertone: ACHROMATIC.includes(it.colors?.[0]) ? 'neutre' : undertone(c), depth: depthLabel(c.L), chroma: chromaLabel(c.C), measured: !!it?.m?.measured };
}
export const deltaE = (a, b) => Math.hypot(a.L - b.L, a.a - b.a, a.b - b.b);
