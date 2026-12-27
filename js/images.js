// Traitement local des photos : décodage, compression, détourage (suppression de l'arrière-plan),
// extraction des couleurs dominantes et indices visuels. Tout s'exécute sur l'appareil.
import { silhouette } from './silhouette.js';
import { rgbToLab, labDist, nearestColor } from './colors.js';

const MAX_SIDE = 1200;     // photo principale
const THUMB_SIDE = 440;    // miniature des grilles
const WORK_SIDE = 480;     // résolution de calcul du masque

export async function decode(file) {
  // <img> d'abord : Safari iOS y applique toujours l'orientation EXIF des photos de l'appareil.
  try {
    return await new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('decode')); };
      img.src = url;
    });
  } catch {
    if ('createImageBitmap' in window) {
      try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* ci-dessous */ }
    }
    throw new Error('Image illisible. Essayez une photo JPEG ou PNG.');
  }
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
}
const ctx2d = (c) => c.getContext('2d', { willReadFrequently: true });

function fit(w, h, max) {
  const s = Math.min(1, max / Math.max(w, h));
  return [Math.round(w * s), Math.round(h * s)];
}

export function toBlob(c, type = 'image/jpeg', q = 0.84) {
  return new Promise((resolve, reject) => c.toBlob(b => (b ? resolve(b) : reject(new Error('Compression impossible'))), type, q));
}

/* ---------- k-means simple en Lab ---------- */
function kmeans(points, k, iters = 8) {
  if (points.length <= k) return points.map(p => ({ c: p, n: 1 }));
  let cents = [];
  for (let i = 0; i < k; i++) cents.push(points[Math.floor((i + 0.5) * points.length / k)].slice());
  let assign = new Array(points.length).fill(0);
  for (let it = 0; it < iters; it++) {
    for (let i = 0; i < points.length; i++) {
      let bd = Infinity, bj = 0;
      for (let j = 0; j < k; j++) { const d = labDist(points[i], cents[j]); if (d < bd) { bd = d; bj = j; } }
      assign[i] = bj;
    }
    const sums = cents.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < points.length; i++) { const s = sums[assign[i]]; const p = points[i]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++; }
    cents = sums.map((s, j) => (s[3] ? [s[0] / s[3], s[1] / s[3], s[2] / s[3]] : cents[j]));
  }
  const counts = cents.map(() => 0);
  assign.forEach(a => counts[a]++);
  return cents.map((c, j) => ({ c, n: counts[j] })).sort((a, b) => b.n - a.n);
}

/* ---------- Masque d'arrière-plan par propagation depuis les bords ---------- */
function computeMask(data, w, h, strict = false) {
  const N = w * h;
  // Lab en tableaux typés (rapide, sans allocation par pixel)
  const L = new Float32Array(N), A = new Float32Array(N), B = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const lab = rgbToLab([data[i * 4], data[i * 4 + 1], data[i * 4 + 2]]);
    L[i] = lab[0]; A[i] = lab[1]; B[i] = lab[2];
  }
  const border = [];
  for (let x = 0; x < w; x++) border.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) border.push(y * w, y * w + w - 1);
  const borderLab = border.map(i => [L[i], A[i], B[i]]);
  const bg = kmeans(borderLab, 2).filter(c => c.n > borderLab.length * 0.15).map(c => c.c);

  // Distance de chaque pixel à la couleur de fond la plus proche (calculée une seule fois)
  const near = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    let m = Infinity;
    for (const b of bg) { const d = Math.hypot(L[i] - b[0], A[i] - b[1], B[i] - b[2]); if (d < m) m = d; }
    near[i] = m;
  }
  // Uniformité des bords : si le fond est trop chargé, on renonce au détourage.
  let spread = 0;
  for (const i of border) spread += near[i];
  spread /= border.length;
  // Mode strict : seuil serré et pas de propagation par dégradé (vêtement clair sur fond clair).
  const T = strict ? Math.min(6, Math.max(3.5, spread * 1.5 + 2.5)) : Math.min(28, Math.max(4.5, spread * 3 + 4));

  const isBg = new Uint8Array(N);
  const queue = new Int32Array(N);
  let qh = 0, qt = 0;
  for (const i of border) if (!isBg[i] && near[i] < T * 1.2) { isBg[i] = 1; queue[qt++] = i; }
  // Un fond se traverse par petits pas ; un contour ou une texture (semelle translucide,
  // maille claire) crée un saut de couleur qui arrête la propagation même si la teinte est proche du fond.
  const STEP = strict ? 3.5 : Math.max(5, spread * 2 + 4);
  const visit = (i, j) => {
    if (isBg[j]) return;
    const dStep = Math.hypot(L[j] - L[i], A[j] - A[i], B[j] - B[i]);
    if (dStep > STEP) return;
    // Accepte les dégradés doux (ombres légères) mais s'arrête sur les contours nets.
    if (near[j] < T || (!strict && dStep < 3 && near[j] < T * 1.7)) { isBg[j] = 1; queue[qt++] = j; }
  };
  while (qh < qt) {
    const i = queue[qh++];
    const x = i % w;
    if (x > 0) visit(i, i - 1);
    if (x < w - 1) visit(i, i + 1);
    if (i >= w) visit(i, i - w);
    if (i < N - w) visit(i, i + w);
  }
  return { isBg, spread, near, T };
}

/**
 * Compacité du masque : part du premier plan dans son « enveloppe orthogonale »
 * (pixels compris à la fois dans l'étendue de leur ligne et de leur colonne).
 * Un vêtement entier est compact (> 0,8) ; un masque « troué » par le fond tombe nettement plus bas.
 * L'écart entre deux jambes de pantalon ou deux chaussures reste hors de l'enveloppe.
 */
function solidity(fg, w, h) {
  const rx0 = new Int32Array(h).fill(w), rx1 = new Int32Array(h).fill(-1);
  const cy0 = new Int32Array(w).fill(h), cy1 = new Int32Array(w).fill(-1);
  let n = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (fg[y * w + x]) {
    n++;
    if (x < rx0[y]) rx0[y] = x; if (x > rx1[y]) rx1[y] = x;
    if (y < cy0[x]) cy0[x] = y; if (y > cy1[x]) cy1[x] = y;
  }
  if (!n) return 0;
  let hull = 0;
  for (let y = 0; y < h; y++) for (let x = rx0[y]; x <= rx1[y]; x++) if (y >= cy0[x] && y <= cy1[x]) hull++;
  return n / Math.max(1, hull);
}

/** Supprime les petites taches isolées (poussière, ombre, reflet) : garde les régions d'au moins 2 % de la plus grande. */
function dropSpecks(fg, w, h) {
  const N = w * h, label = new Int32Array(N), sizes = [0], stack = new Int32Array(N);
  for (let i = 0; i < N; i++) {
    if (!fg[i] || label[i]) continue;
    const id = sizes.length; let sp = 0, n = 0;
    stack[sp++] = i; label[i] = id;
    while (sp) {
      const k = stack[--sp]; n++;
      const x = k % w;
      if (x > 0 && fg[k - 1] && !label[k - 1]) { label[k - 1] = id; stack[sp++] = k - 1; }
      if (x < w - 1 && fg[k + 1] && !label[k + 1]) { label[k + 1] = id; stack[sp++] = k + 1; }
      if (k >= w && fg[k - w] && !label[k - w]) { label[k - w] = id; stack[sp++] = k - w; }
      if (k < N - w && fg[k + w] && !label[k + w]) { label[k + w] = id; stack[sp++] = k + w; }
    }
    sizes.push(n);
  }
  const min = Math.max(...sizes) * 0.02;
  for (let i = 0; i < N; i++) if (fg[i] && sizes[label[i]] < min) fg[i] = 0;
  return fg;
}

/** Lissage du masque (fermeture morphologique légère) pour supprimer le bruit. */
function smoothMask(isBg, w, h) {
  const out = new Uint8Array(isBg.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0, n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
      s += isBg[yy * w + xx] ? 0 : 1; n++;
    }
    out[y * w + x] = s / n >= 0.5 ? 1 : 0; // 1 = premier plan
  }
  return out;
}

/** Analyse des couleurs et de la texture du premier plan. */
function analyse(data, w, h, fgMask) {
  const pts = [];
  let gradSum = 0, gradN = 0, lumSum = 0, lumSq = 0;
  const lum = (i) => 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    if (!fgMask[i]) continue;
    if ((x + y) % 2 === 0) pts.push(rgbToLab([data[i * 4], data[i * 4 + 1], data[i * 4 + 2]]));
    if (fgMask[i - 1] && fgMask[i + 1] && fgMask[i - w] && fgMask[i + w]) {
      const gx = lum(i + 1) - lum(i - 1), gy = lum(i + w) - lum(i - w);
      gradSum += Math.hypot(gx, gy); gradN++;
      const L = lum(i); lumSum += L; lumSq += L * L;
    }
  }
  const clusters = kmeans(pts, 4, 10).filter(c => c.n >= pts.length * 0.08);
  const named = [];
  for (const c of clusters) {
    const rgb = labToRgb(c.c);
    const id = nearestColor(rgb);
    const share = c.n / pts.length;
    const ex = named.find(n => n.id === id);
    if (ex) ex.share += share; else named.push({ id, share, rgb });
  }
  named.sort((a, b) => b.share - a.share);
  const gradient = gradN ? gradSum / gradN : 0;
  const lumStd = gradN ? Math.sqrt(Math.max(0, lumSq / gradN - (lumSum / gradN) ** 2)) : 0;
  return { colors: named, gradient, lumStd };
}

function labToRgb([L, a, b]) {
  let y = (L + 16) / 116, x = a / 500 + y, z = y - b / 200;
  const f = (t) => (t ** 3 > 0.008856 ? t ** 3 : (t - 16 / 116) / 7.787);
  x = 0.95047 * f(x); y = f(y); z = 1.08883 * f(z);
  let r = x * 3.2406 + y * -1.5372 + z * -0.4986;
  let g = x * -0.9689 + y * 1.8758 + z * 0.0415;
  let bb = x * 0.0557 + y * -0.204 + z * 1.057;
  const gm = (c) => 255 * Math.min(1, Math.max(0, c > 0.0031308 ? 1.055 * c ** (1 / 2.4) - 0.055 : 12.92 * c));
  return [gm(r), gm(g), gm(bb)];
}

/**
 * Traite une photo importée.
 * @returns {Promise<{image:Blob, thumb:Blob, original:Blob, analysis:object}>}
 */
export async function processPhoto(file, { removeBackground = true, ai = false } = {}) {
  const src = await decode(file);
  const [W, H] = fit(src.naturalWidth || src.width, src.naturalHeight || src.height, MAX_SIDE);
  const full = canvas(W, H);
  ctx2d(full).drawImage(src, 0, 0, W, H);
  if (src.close) src.close();
  const original = await toBlob(full, 'image/jpeg', 0.84);
  return finalize(full, original, removeBackground, ai);
}

/** Retraite un vêtement existant (ex. activer/désactiver le détourage). */
export async function reprocess(originalBlob, removeBackground, ai = false) {
  const src = await decode(originalBlob);
  const full = canvas(src.naturalWidth || src.width, src.naturalHeight || src.height);
  ctx2d(full).drawImage(src, 0, 0);
  if (src.close) src.close();
  return finalize(full, originalBlob, removeBackground, ai);
}

async function finalize(full, original, removeBackground, ai = false) {
  const W = full.width, H = full.height;
  const [w, h] = fit(W, H, WORK_SIDE);
  const small = canvas(w, h);
  const sctx = ctx2d(small);
  sctx.drawImage(full, 0, 0, w, h);
  const { data } = sctx.getImageData(0, 0, w, h);

  // Détourage IA (facultatif) ; en cas d'échec (hors connexion avant le 1er téléchargement…), méthode classique.
  if (removeBackground && ai) {
    try {
      const r = await aiCutout(full, original, data, w, h);
      if (r) return r;
    } catch (e) { console.warn('Détourage IA indisponible :', e); }
  }

  let m = computeMask(data, w, h);
  let fg = dropSpecks(smoothMask(m.isBg, w, h), w, h);
  let sol = solidity(fg, w, h);
  // Masque troué (vêtement proche de la couleur du fond) : nouvel essai en mode strict.
  if (sol < 0.8) {
    const m2 = computeMask(data, w, h, true);
    const fg2 = dropSpecks(smoothMask(m2.isBg, w, h), w, h);
    const sol2 = solidity(fg2, w, h);
    if (sol2 > sol + 0.03) { m = { ...m2, T: m.T }; fg = fg2; sol = sol2; }
  }
  let fgCount = 0; for (const v of fg) fgCount += v;
  const ratio = fgCount / fg.length;
  const usable = ratio > 0.04 && ratio < 0.93 && m.spread < 14 && sol >= 0.85;

  // Masque d'analyse : détouré si possible, sinon zone centrale.
  let aMask = fg;
  if (!usable) {
    // Zone centrale, en excluant les pixels proches de la couleur du fond quand c'est possible.
    aMask = new Uint8Array(w * h);
    let kept = 0;
    for (let y = Math.floor(h * 0.15); y < h * 0.85; y++) for (let x = Math.floor(w * 0.15); x < w * 0.85; x++) {
      const i = y * w + x;
      if (m.near[i] > m.T * 0.6) { aMask[i] = 1; kept++; }
    }
    if (kept < w * h * 0.03) for (let y = Math.floor(h * 0.25); y < h * 0.75; y++) for (let x = Math.floor(w * 0.25); x < w * 0.75; x++) aMask[y * w + x] = 1;
  }
  const a = analyse(data, w, h, aMask);

  // Boîte englobante du vêtement
  let minX = w, minY = h, maxX = 0, maxY = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (fg[y * w + x]) {
    if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
  }
  const aspect = usable ? (maxY - minY + 1) / Math.max(1, maxX - minX + 1) : H / W;
  const shape = ratio > 0.02 && ratio < 0.95 ? silhouette(fg, w, minX, minY, maxX, maxY) : null;

  let out = full;
  const bgRemoved = removeBackground && usable;
  if (bgRemoved) {
    // Masque haute résolution adouci (interpolation bilinéaire = bords lissés).
    const mc = canvas(w, h);
    const mctx = ctx2d(mc);
    const md = mctx.createImageData(w, h);
    for (let i = 0; i < fg.length; i++) { md.data[i * 4 + 3] = fg[i] ? 255 : 0; }
    mctx.putImageData(md, 0, 0);
    const cut = canvas(W, H);
    const cctx = ctx2d(cut);
    cctx.drawImage(full, 0, 0);
    cctx.globalCompositeOperation = 'destination-in';
    cctx.imageSmoothingEnabled = true;
    cctx.imageSmoothingQuality = 'high';
    // Bord légèrement fondu : évite l'effet « découpé aux ciseaux » (ignoré si le navigateur ne gère pas filter)
    cctx.filter = `blur(${Math.max(0.6, (W / w) * 0.5).toFixed(2)}px)`;
    cctx.drawImage(mc, 0, 0, W, H);
    cctx.filter = 'none';

    const sx = W / w, sy = H / h;
    const bw = (maxX - minX + 1) * sx, bh = (maxY - minY + 1) * sy;
    // Recadrage serré sur le vêtement (marge 4 %) : un pantalon reste haut et étroit,
    // ce qui lui permet d'occuper toute sa place dans les planches de looks.
    const pad = Math.max(bw, bh) * 0.04;
    const ow = bw + pad * 2, oh = bh + pad * 2;
    const scale = Math.min(1, MAX_SIDE / Math.max(ow, oh));
    const cw = Math.round(ow * scale), ch = Math.round(oh * scale);
    out = canvas(cw, ch);
    const octx = ctx2d(out);
    octx.fillStyle = '#FFFFFF';
    octx.fillRect(0, 0, cw, ch);
    octx.imageSmoothingQuality = 'high';
    octx.drawImage(cut, (pad - minX * sx) * scale, (pad - minY * sy) * scale, W * scale, H * scale);
  } else if (removeBackground && m.spread < 6) {
    // Détourage impossible (ex. vêtement blanc sur fond blanc) mais fond uni et clair :
    // on ramène le fond au blanc pur pour que la pièce se fonde dans les planches de looks.
    let r = 0, g = 0, b = 0, n = 0;
    for (let x = 0; x < w; x++) for (const y of [0, h - 1]) { const i = (y * w + x) * 4; r += data[i]; g += data[i + 1]; b += data[i + 2]; n++; }
    for (let y = 0; y < h; y++) for (const x of [0, w - 1]) { const i = (y * w + x) * 4; r += data[i]; g += data[i + 1]; b += data[i + 2]; n++; }
    r /= n; g /= n; b /= n;
    if (Math.min(r, g, b) > 200 && Math.max(r, g, b) < 254) {
      out = canvas(W, H);
      const octx = ctx2d(out);
      octx.drawImage(full, 0, 0);
      const img = octx.getImageData(0, 0, W, H);
      const d = img.data, kr = 255 / r, kg = 255 / g, kb = 255 / b;
      for (let i = 0; i < d.length; i += 4) { d[i] = Math.min(255, d[i] * kr); d[i + 1] = Math.min(255, d[i + 1] * kg); d[i + 2] = Math.min(255, d[i + 2] * kb); }
      octx.putImageData(img, 0, 0);
      // Recadrage sur ce qui se distingue du fond (contours, ombres), si la zone est plausible.
      let x0 = w, y0 = h, x1 = -1, y1 = -1;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m.near[y * w + x] > 3.5) {
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
      const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
      if (x1 > 0 && bw * bh > w * h * 0.05 && bw * bh < w * h * 0.9) {
        const sx = W / w, sy = H / h, pad = Math.max(bw * sx, bh * sy) * 0.04;
        const cx0 = Math.max(0, x0 * sx - pad), cy0 = Math.max(0, y0 * sy - pad);
        const cw = Math.min(W, (x1 + 1) * sx + pad) - cx0, ch = Math.min(H, (y1 + 1) * sy + pad) - cy0;
        const crop = canvas(Math.round(cw), Math.round(ch));
        ctx2d(crop).drawImage(out, cx0, cy0, cw, ch, 0, 0, crop.width, crop.height);
        out = crop;
      }
    }
  }

  return pack(out, full, original, { colors: a.colors, gradient: a.gradient, lumStd: a.lumStd, aspect, bgRemoved, bgDetectable: usable, coverage: ratio, solidity: Math.round(sol * 100) / 100, shape });
}

/** Image finale + miniature. */
async function pack(out, full, original, analysis) {
  const image = out === full ? original : await toBlob(out, 'image/jpeg', 0.86);
  const [tw, th] = fit(out.width, out.height, THUMB_SIDE);
  const tc = canvas(tw, th);
  const tctx = ctx2d(tc);
  tctx.imageSmoothingQuality = 'high';
  tctx.drawImage(out, 0, 0, tw, th);
  const thumb = await toBlob(tc, 'image/jpeg', 0.8);
  return { image, thumb, original, analysis, canvas: out };
}

/** Détourage par le modèle IA local : masque doux, nettoyé, puis composition sur fond blanc et recadrage. */
async function aiCutout(full, original, data, w, h) {
  const { segment } = await import('./segment.js');
  const W = full.width, H = full.height;
  const alpha = await segment(full);
  // Contraste du masque : supprime les voiles semi-transparents, garde les bords doux.
  for (let i = 0; i < alpha.length; i++) alpha[i] = Math.max(0, Math.min(255, Math.round((alpha[i] - 50) * 255 / 160)));
  // Bouche les trous intérieurs (points blancs sur un vêtement sombre, logo brillant…) :
  // tout ce qui n'est pas relié au bord de l'image par du « fond » devient opaque.
  {
    const N = W * H, outside = new Uint8Array(N), q = new Int32Array(N);
    let qh = 0, qt = 0;
    const seed = (i) => { if (!outside[i] && alpha[i] < 200) { outside[i] = 1; q[qt++] = i; } };
    for (let x = 0; x < W; x++) { seed(x); seed((H - 1) * W + x); }
    for (let y = 0; y < H; y++) { seed(y * W); seed(y * W + W - 1); }
    while (qh < qt) {
      const i = q[qh++], x = i % W;
      if (x > 0) seed(i - 1); if (x < W - 1) seed(i + 1); if (i >= W) seed(i - W); if (i < N - W) seed(i + W);
    }
    for (let i = 0; i < N; i++) if (!outside[i]) alpha[i] = 255;
  }
  // Masque de travail (basse résolution) : taches isolées retirées, boîte englobante, analyse des couleurs.
  const sx = W / w, sy = H / h;
  let fg = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) fg[y * w + x] = alpha[Math.min(H - 1, Math.floor((y + 0.5) * sy)) * W + Math.min(W - 1, Math.floor((x + 0.5) * sx))] > 127 ? 1 : 0;
  fg = dropSpecks(fg, w, h);
  let n = 0, minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (fg[y * w + x]) {
    n++; if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
  }
  const ratio = n / (w * h);
  if (ratio < 0.02 || ratio > 0.97) return null; // rien de net trouvé : méthode classique
  // Efface du masque fin ce qui est loin de toute région conservée (taches retirées).
  const keep = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (fg[y * w + x])
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h) keep[yy * w + xx] = 1; }
  const cctx = ctx2d(full);
  const img = cctx.getImageData(0, 0, W, H);
  const d = img.data;
  for (let y = 0; y < H; y++) {
    const wy = Math.min(h - 1, Math.floor(y / sy));
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const a = keep[wy * w + Math.min(w - 1, Math.floor(x / sx))] ? alpha[i] / 255 : 0;
      const k = i * 4;
      d[k] = d[k] * a + 255 * (1 - a); d[k + 1] = d[k + 1] * a + 255 * (1 - a); d[k + 2] = d[k + 2] * a + 255 * (1 - a);
    }
  }
  const comp = canvas(W, H);
  ctx2d(comp).putImageData(img, 0, 0);
  const bw = (maxX - minX + 1) * sx, bh = (maxY - minY + 1) * sy;
  const pad = Math.max(bw, bh) * 0.04;
  const x0 = Math.max(0, minX * sx - pad), y0 = Math.max(0, minY * sy - pad);
  const cw = Math.min(W, (maxX + 1) * sx + pad) - x0, ch = Math.min(H, (maxY + 1) * sy + pad) - y0;
  const out = canvas(Math.round(cw), Math.round(ch));
  const octx = ctx2d(out);
  octx.fillStyle = '#FFFFFF';
  octx.fillRect(0, 0, out.width, out.height);
  octx.drawImage(comp, x0, y0, cw, ch, 0, 0, out.width, out.height);
  const a = analyse(data, w, h, fg);
  return pack(out, full, original, {
    colors: a.colors, gradient: a.gradient, lumStd: a.lumStd, aspect: (maxY - minY + 1) / Math.max(1, maxX - minX + 1),
    bgRemoved: true, bgDetectable: true, coverage: ratio, solidity: Math.round(solidity(fg, w, h) * 100) / 100, cutout: 'ia', shape: silhouette(fg, w, minX, minY, maxX, maxY),
  });
}

/** Taille lisible d'un Blob. */
export const humanSize = (n) => (n > 1e6 ? (n / 1e6).toFixed(1) + ' Mo' : Math.max(1, Math.round(n / 1e3)) + ' Ko');

export function blobToDataURL(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}
export async function dataURLToBlob(url) {
  const res = await fetch(url);
  return res.blob();
}
