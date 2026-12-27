// MESURES SUR PHOTO, 100 % locales et sans modèle d'IA : cadrage réel du vêtement, couleurs exactes, empreinte visuelle.
// Elles servent aux proportions des planches, aux sous-tons et à la détection de doublons. Champ `m` de la fiche.
import * as store from './store.js';
import { COLOR } from './data/catalog.js';
import { silhouette } from './silhouette.js';
import { rgbToLab, hexToRgb, labDist } from './colors.js';

export const MEASURE_VERSION = 4;
const hex2 = (v) => Math.round(v).toString(16).padStart(2, '0');

export async function measureBlob(blob, declaredId) {
  const bmp = await createImageBitmap(blob);
  const k = Math.min(1, 160 / Math.max(bmp.width, bmp.height));
  const w = Math.max(8, Math.round(bmp.width * k)), hh = Math.max(8, Math.round(bmp.height * k));
  const cv = document.createElement('canvas'); cv.width = w; cv.height = hh;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, hh); cx.drawImage(bmp, 0, 0, w, hh); bmp.close?.();
  const d = cx.getImageData(0, 0, w, hh).data;
  // Fond blanc relié aux bords
  const N = w * hh, bg = new Uint8Array(N), q = [];
  const white = (i) => d[i * 4] > 246 && d[i * 4 + 1] > 246 && d[i * 4 + 2] > 246;
  const push = (i) => { if (!bg[i] && white(i)) { bg[i] = 1; q.push(i); } };
  for (let x = 0; x < w; x++) { push(x); push((hh - 1) * w + x); }
  for (let y = 0; y < hh; y++) { push(y * w); push(y * w + w - 1); }
  while (q.length) { const i = q.pop(), x = i % w; if (x) push(i - 1); if (x < w - 1) push(i + 1); if (i >= w) push(i - w); if (i < N - w) push(i + w); }
  const rows = new Array(hh).fill(0), cols = new Array(w).fill(0), px = [];
  for (let i = 0; i < N; i++) if (!bg[i]) { rows[(i / w) | 0]++; cols[i % w]++; px.push(i); }
  const span = (arr, min) => { let a = arr.findIndex(v => v >= min), b = arr.length - 1; while (b > a && arr[b] < min) b--; return a < 0 ? [0, arr.length - 1] : [a, b]; };
  const [y0, y1] = span(rows, Math.max(1, w * 0.015)), [x0, x1] = span(cols, Math.max(1, hh * 0.015));
  let box = [x0 / w, y0 / hh, (x1 - x0 + 1) / w, (y1 - y0 + 1) / hh];
  let ar = (x1 - x0 + 1) / (y1 - y0 + 1);
  // Blanc sur fond blanc : le contour se confond avec le fond, on prend le cadrage standard des photos (marge de 4 %)
  // Silhouette : sert de référence pour reconnaître le type des prochaines photos (inutilisable si le contour se perd dans le fond)
  const shape = box[2] < 0.815 || box[3] < 0.7 ? null : silhouette(bg.map(v => 1 - v), w, x0, y0, x1, y1);
  if (box[2] < 0.815 || box[3] < 0.7) { box = [0.04, 0.04, 0.92, 0.92]; ar = w / hh; }
  // Ourlet réel au centre du vêtement (les manches pendent souvent plus bas que le corps), en part de la hauteur
  const lasts = [];
  for (let x = Math.round(x0 + (x1 - x0) * 0.36); x <= x0 + (x1 - x0) * 0.64; x++) { let y = y1; while (y > y0 && bg[y * w + x]) y--; lasts.push(y); }
  lasts.sort((a, b) => a - b);
  let hem = (lasts[lasts.length >> 1] - y0 + 1) / (y1 - y0 + 1);
  if (box[0] === 0.04 || hem < 0.7) hem = 1;
  // Fond de la photo : 255 = blanc, moins = studio gris
  const edge = []; for (let x = 0; x < w; x += 2) edge.push(d[x * 4 + 1], d[((hh - 1) * w + x) * 4 + 1]);
  edge.sort((a, b) => a - b);
  const ground = edge[edge.length >> 1];
  // Couleurs dominantes (k-moyennes déterministes dans Lab)
  const labs = px.filter((_, i) => i % Math.max(1, Math.floor(px.length / 2500)) === 0).map(i => ({ rgb: [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]], lab: rgbToLab([d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]) }));
  let palette = [];
  if (labs.length > 20) {
    const sorted = [...labs].sort((a, b) => a.lab[0] - b.lab[0]);
    let cs = [0.1, 0.35, 0.65, 0.9].map(p => sorted[Math.floor(p * (sorted.length - 1))].lab);
    let groups = [];
    for (let it = 0; it < 10; it++) {
      groups = cs.map(() => []);
      for (const p of labs) { let bi = 0, bd = Infinity; cs.forEach((c, i) => { const dd = labDist(p.lab, c); if (dd < bd) { bd = dd; bi = i; } }); groups[bi].push(p); }
      cs = cs.map((c, i) => (groups[i].length ? [0, 1, 2].map(j => groups[i].reduce((s, p) => s + p.lab[j], 0) / groups[i].length) : c));
    }
    palette = groups.filter(g => g.length).map(g => ({ share: g.length / labs.length, rgb: [0, 1, 2].map(j => g.reduce((s, p) => s + p.rgb[j], 0) / g.length) })).sort((a, b) => b.share - a.share);
  }
  // La couleur mesurée n'est retenue que si elle confirme la couleur de la fiche (reflets et ombres trompent souvent une photo)
  const ref = COLOR[declaredId] && rgbToLab(hexToRgb(COLOR[declaredId].hex));
  let main = null;
  if (ref) for (const c of palette) { const dd = labDist(rgbToLab(c.rgb), ref); if (c.share >= 0.18 && dd < 20 && (!main || dd < main.dd)) main = { dd, c }; }
  const toHex = (rgb) => '#' + rgb.map(hex2).join('');
  // Empreinte visuelle : silhouette et valeurs sur une grille 8 × 8 du vêtement recadré
  const grid = [];
  for (let gy = 0; gy < 8; gy++) for (let gx = 0; gx < 8; gx++) {
    const x = Math.min(w - 1, Math.round(x0 + (gx + 0.5) * (x1 - x0 + 1) / 8)), y = Math.min(hh - 1, Math.round(y0 + (gy + 0.5) * (y1 - y0 + 1) / 8)), i = y * w + x;
    grid.push(Math.round((d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 17).toString(16));
  }
  return {
    v: MEASURE_VERSION, ref: declaredId || null, box: box.map(v => +v.toFixed(4)), ar: +ar.toFixed(3), hem: +hem.toFixed(3), ground,
    measured: !!main, main: main ? toHex(main.c.rgb) : null, palette: palette.map(c => [toHex(c.rgb), +c.share.toFixed(2)]), print: grid.join(''), shape,
  };
}

let running = false;
/** Mesure les pièces qui ne l'ont pas encore été (nouvelle photo, couleur corrigée…). */
export async function measureAll() {
  if (running) return;
  running = true;
  try {
    for (;;) {
      const todo = store.items().filter(i => (i.thumb || i.image) && (i.m?.v !== MEASURE_VERSION || i.m.ref !== (i.colors?.[0] || null)));
      if (!todo.length) break;
      const map = new Map();
      for (const it of todo) {
        try { map.set(it.id, await measureBlob(it.thumb || it.image, it.colors?.[0])); }
        catch { map.set(it.id, { v: MEASURE_VERSION, ref: it.colors?.[0] || null, box: [0, 0, 1, 1], ar: null, measured: false, main: null, palette: [], print: '' }); }
      }
      await store.saveMeasures(map);
    }
  } finally { running = false; }
}
let timer = null;
export function watchMeasures() {
  measureAll();
  store.subscribe(k => { if (['items', 'all'].includes(k)) { clearTimeout(timer); timer = setTimeout(measureAll, 400); } });
}
