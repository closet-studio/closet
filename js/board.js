// PLANCHE ÉDITORIALE : place les vêtements à leur échelle réelle (en centimètres), accessoires en retrait.
// Un manteau est plus long qu'un pull, une montre reste petite : la planche se lit comme une vraie tenue posée à plat.
import { h } from './ui.js';
import { CAT, COLOR } from './data/catalog.js';
import { accessoryType } from './quality.js';
import * as store from './store.js';
import { tone } from './colorlab.js';

/** Encombrement maximal d'une pièce posée à plat, en cm : [largeur, hauteur]. */
const SIZE = {
  tshirt: [70, 70], polo: [70, 72], chemise: [74, 78], pull: [74, 70], sweat: [76, 72], robe: [60, 112], top: [54, 58], blouse: [70, 70], combinaison: [58, 138], escarpins: [30, 28], ballerines: [28, 24], sandales: [30, 28], veste: [80, 74], manteau: [82, 90],
  pantalon: [50, 104], jean: [50, 104], short: [52, 50], jupe: [50, 60], costume: [74, 104], chaussures: [33, 32], baskets: [35, 34], bottes: [33, 36],
};
const ACC = { montre: [17, 24], lunettes: [19, 12], ceinture: [28, 16], echarpe: [30, 46], 'couvre-chef': [26, 24], sac: [33, 34], cravate: [10, 50], gants: [22, 24], collier: [20, 24], boucles: [13, 13], bracelet: [15, 13], bague: [10, 10], bijou: [15, 15] };
const ORDER = ['echarpe', 'sac', 'couvre-chef', 'cravate', 'gants', 'ceinture', 'montre', 'lunettes', 'collier', 'boucles', 'bracelet', 'bague', 'bijou'];

function sizeOf(it) {
  const acc = CAT[it.category]?.slot === 'accessory';
  const [mw, mh] = (acc ? ACC[accessoryType(it)] : SIZE[it.category]) || [24, 24];
  const ar = it.m?.ar || mw / mh;
  return ar > mw / mh ? [mw, mw / ar] : [mh * ar, mh];
}

const GAP = 5;
const isPale = (it) => (tone(it)?.L ?? 100) > 92; // un blanc pur ne se détoure pas proprement : on ne le superpose jamais

/** Range les accessoires sur des lignes d'une largeur donnée. */
function rows(list, width) {
  const out = []; let row = [], w = 0;
  for (const p of list) { if (row.length && w + GAP + p.w > width) { out.push(row); row = []; w = 0; } row.push(p); w += (row.length > 1 ? GAP : 0) + p.w; }
  if (row.length) out.push(row);
  return out;
}

/**
 * LA POSE : toujours la même. À gauche la silhouette, comme portée : la pièce du dessus couvre la taille du pantalon.
 * À droite, ce qui se porte dessous dépasse de derrière ; les accessoires suivent la jambe, les chaussures sont au pied du pantalon.
 * Positions en % de la planche 4:5 ; z = ordre d'empilement, cut = pièce à détourer car elle en touche une autre.
 */
export function layout(pieces) {
  const all = pieces.map(({ it, role }) => { const [w, hh] = sizeOf(it); return { it, role, w, h: hh }; });
  const of = (...r) => all.filter(p => r.includes(p.role));
  const tops = [...of('mid'), ...of('top')], bodies = [...of('outer'), ...of('onepiece', 'suit'), ...tops], bottom = of('bottom'), shoes = of('shoes');
  const acc = of('accessory').sort((x, y) => ORDER.indexOf(accessoryType(x.it)) - ORDER.indexOf(accessoryType(y.it)));
  const out = [], put = (p, x, y, z) => { out.push({ ...p, x, y, z }); return y + p.h; };
  const main = bodies.shift();
  let hem = 0, leg = 0, chest = 0;
  if (main) { hem = put(main, -main.w / 2, 0, 5); chest = main.w / 2; leg = chest; }
  for (const p of bottom) {
    // Le haut couvre la ceinture ; un manteau long couvre aussi la cuisse
    const edge = main ? main.h * (main.it.m?.hem || 1) : 0, over = !main ? 0 : isPale(main.it) ? -2 : Math.max(5, edge - 72);
    hem = Math.max(hem, put(p, -p.w / 2, edge - over, 2)); leg = p.w / 2;
  }
  // Pièces portées dessous : elles dépassent de derrière, décalées vers la droite
  let x = chest, y = 6, side = 0;
  bodies.forEach((p, i) => {
    const tuck = i === 0 ? (isPale(main.it) ? -3 : 13) : isPale(bodies[i - 1].it) || isPale(p.it) ? -4 : 0;
    if (i === 0) { put(p, x - tuck, y, 4); side = y + p.h; }
    else { const top = tuck < 0 ? side + 4 : y + 30; put(p, x - 6, top, 3); side = Math.max(side, top + p.h); }
  });
  // Chaussures au pied de la jambe
  const alone = !main && !bottom.length;
  for (const p of shoes) { const yy = alone ? 0 : Math.max(hem - p.h, bodies.length ? side + 4 : 0); put(p, alone ? -p.w / 2 : leg + 4, yy, 3); hem = Math.max(hem, yy + p.h); }
  // Accessoires le long de la jambe, entre les pièces du haut et les chaussures
  if (acc.length) {
    const floor = shoes.length && !alone ? Math.min(...out.filter(p => p.role === 'shoes').map(p => p.y)) - GAP : hem;
    const beside = bodies.length ? 0 : Math.min(main?.h || 0, 74), x0 = bodies.length || beside === 0 ? leg + 6 : leg + 6;
    let ceil = bodies.length ? side + GAP : beside * 0.75, list = rows(acc, bodies.length ? 58 : 46);
    const tall = (l) => l.reduce((n, q) => n + Math.max(...q.map(p => p.h)) + GAP, -GAP);
    if (tall(list) > floor - ceil && !bodies.length) ceil = 0;
    if (tall(list) > floor - ceil) list = rows(acc, 74);
    const free = Math.max(0, floor - ceil - tall(list)), step = Math.min(14, free / (list.length + 1));
    let yy = tall(list) > floor - ceil ? hem + GAP : ceil + (free - step * (list.length - 1)) / 2;
    const below = yy > hem;
    for (const q of list) {
      const rh = Math.max(...q.map(p => p.h));
      let xx = below ? -(q.reduce((n, p) => n + p.w + GAP, -GAP)) / 2 : ceil < beside && yy < beside ? chest + GAP : x0;
      for (const p of q) { put(p, xx, yy + (rh - p.h) / 2, 3); xx += p.w + GAP; }
      yy += rh + GAP + step;
    }
  }
  // Échelle unique : l'ensemble tient dans le cadre, centré
  const x0 = Math.min(...out.map(p => p.x)), x1 = Math.max(...out.map(p => p.x + p.w)), y0 = Math.min(...out.map(p => p.y)), y1 = Math.max(...out.map(p => p.y + p.h));
  const BW = 100, BH = 125, k = Math.min(BW * 0.9 / (x1 - x0), BH * 0.95 / (y1 - y0)), ox = (BW - (x1 - x0) * k) / 2, oy = (BH - (y1 - y0) * k) / 2;
  const hit = (p) => out.some(q => q !== p && q.z < p.z && p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h);
  return out.map(p => ({ it: p.it, role: p.role, z: p.z, cut: hit(p), x: (p.x - x0) * k + ox, y: ((p.y - y0) * k + oy) / BH * 100, w: p.w * k, h: p.h * k / BH * 100 })).sort((p, q) => p.z - q.z);
}

/** Image recadrée sur le vêtement (les marges blanches de la photo ne comptent pas dans les proportions). */
export function pieceImage(it, kind = 'image', alt = '') {
  // Pièce sans photo (achat envisagé) : aplat de sa couleur, sans faire semblant d'avoir une image
  if (!it.image && !it.thumb) return h('span.pc-crop', { role: 'img', 'aria-label': `${it.name}, sans photo`, style: { background: COLOR[it.colors?.[0]]?.hex || '#ccc', borderRadius: '0' } }, h('span.nophoto', { style: { color: (tone(it)?.L ?? 50) > 60 ? '#1B1B1A' : '#fff' } }, it.name));
  const [bx, by, bw, bh] = it.m?.box || [0, 0, 1, 1];
  return h('span.pc-crop', h('img', { src: store.photoURL(it, kind), alt, loading: 'lazy', decoding: 'async', draggable: 'false',
    style: { width: `${100 / bw}%`, height: `${100 / bh}%`, left: `${-bx / bw * 100}%`, top: `${-by / bh * 100}%` } }));
}

/**
 * Photo sans son fond blanc, pour superposer les pièces. Le blanc est retiré depuis les bords, jamais à l'intérieur.
 * Vêtement clair sur fond blanc : la limite est invisible, on garde la photo telle quelle (null).
 */
/** Photo prise sur un fond gris : son fond est éclairci à l'affichage, sinon elle traîne un rectangle. */
export const isStudio = (it) => (it.m?.ground ?? 255) < 243;
const cuts = new Map();
export function cutout(it) {
  const key = `${it.id}:${it.updatedAt || ''}`;
  if (!cuts.has(key)) cuts.set(key, (async () => {
    const t = tone(it), studio = isStudio(it); if (!(it.image || it.thumb) || !t || (t.L > 92 && !studio)) return null;
    const cutAt = t.L > 80 ? 243 : 236; // pièce claire : seuil plus strict, pour ne pas entamer le tissu
    const bmp = await createImageBitmap(it.image || it.thumb), k = Math.min(1, 700 / Math.max(bmp.width, bmp.height)), W = Math.round(bmp.width * k), H = Math.round(bmp.height * k);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(bmp, 0, 0, W, H); bmp.close?.();
    const im = x.getImageData(0, 0, W, H), d = im.data;
    if (studio) { // fond gris : on éclaircit l'image jusqu'à ce que son fond soit blanc, sans rien découper
      const at = (cx, cy) => { let n = 0, v = 0; for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { v += d[((cy ? H - 1 - j : j) * W + (cx ? W - 1 - i : i)) * 4 + 1]; n++; } return v / n; };
      const [a, b, e, f] = [at(0, 0), at(1, 0), at(0, 1), at(1, 1)];
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const u = i / W, v = j / H, g = 257 / ((a * (1 - u) + b * u) * (1 - v) + (e * (1 - u) + f * u) * v), o = (j * W + i) * 4; for (let n = 0; n < 3; n++) d[o + n] = Math.min(255, d[o + n] * g); }
      x.putImageData(im, 0, 0);
      return new Promise(ok => c.toBlob(bl => ok(bl ? URL.createObjectURL(bl) : null), 'image/jpeg', 0.9));
    }
    const low = (i) => Math.min(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]), seen = new Uint8Array(W * H), q = [];
    const flat = (i) => Math.max(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) - low(i) <= 14;
    // Fond blanc ; pour une pièce colorée, l'ombre grise portée sur le fond part aussi
    const shade = t.C > 11 && t.L < 78 ? 165 : 256;
    const ground = (i) => low(i) >= cutAt || (low(i) >= shade && flat(i));
    const push = (i) => { if (!seen[i] && ground(i)) { seen[i] = 1; q.push(i); } };
    for (let i = 0; i < W; i++) { push(i); push((H - 1) * W + i); } for (let j = 0; j < H; j++) { push(j * W); push(j * W + W - 1); }
    while (q.length) { const i = q.pop(), px = i % W; if (px) push(i - 1); if (px < W - 1) push(i + 1); if (i >= W) push(i - W); if (i < W * (H - 1)) push(i + W); }
    let n = 0; for (let i = 0; i < W * H; i++) if (seen[i]) { d[i * 4 + 3] = 0; n++; }
    // Lisière : la couleur vient du tissu juste à l'intérieur, seule la transparence suit le contour. Ni crénelage, ni liseré blanc.
    const near = (i, f) => { const px = i % W; if (px) f(i - 1); if (px < W - 1) f(i + 1); if (i >= W) f(i - W); if (i < W * (H - 1)) f(i + W); };
    const rank = new Uint8Array(W * H), rings = [[], [], [], []];
    for (let i = 0; i < W * H; i++) if (!seen[i]) near(i, j => { if (seen[j] && !rank[i]) { rank[i] = 1; rings[1].push(i); } });
    for (const k of [1, 2]) for (const i of rings[k]) near(i, j => { if (!seen[j] && !rank[j]) { rank[j] = k + 1; rings[k + 1].push(j); } });
    const from = new Int32Array(W * H).fill(-1); for (const i of rings[3]) from[i] = i;
    for (const k of [2, 1]) for (const i of rings[k]) near(i, j => { if (from[i] < 0 && rank[j] === k + 1) from[i] = from[j]; });
    for (const k of [1, 2]) for (const i of rings[k]) {
      const s = from[i]; if (s < 0) continue; // détail très fin (cordon, tirette) : laissé tel quel
      const a = t.L > 80 ? (k === 1 ? 0.5 : 1) : Math.max(k === 1 ? 0.15 : 0.6, Math.min(1, (255 - low(i)) / Math.max(40, 255 - low(s))));
      for (let c2 = 0; c2 < 3; c2++) d[i * 4 + c2] = d[s * 4 + c2];
      d[i * 4 + 3] = Math.round(a * 255);
    }
    if (n < W * H * 0.05) return null; // photo sans fond blanc
    x.putImageData(im, 0, 0);
    return new Promise(ok => c.toBlob(bl => ok(bl ? URL.createObjectURL(bl) : null), 'image/png'));
  })().catch(() => null));
  return cuts.get(key);
}
/** Pièce posée sur une couleur : { url, cut, w, h, src }. `cut` est faux si le fond de la photo n'a pas pu être retiré. */
const floats = new Map();
// Les détourages sont gardés sur l'appareil : l'accueil s'ouvre sans les recalculer.
export const CUTS = 'mca-cuts';
let shelf = null, swept = false;
const cuts2 = () => (shelf ||= 'caches' in window ? caches.open(CUTS).catch(() => null) : Promise.resolve(null));
const cutURL = (key) => `/mca-cut/1/${encodeURIComponent(key)}`;
async function readCut(key) {
  const r = await (await cuts2())?.match(cutURL(key)); if (!r) return null;
  const meta = JSON.parse(r.headers.get('x-meta')); return meta.cut ? { ...meta, url: URL.createObjectURL(await r.blob()) } : meta;
}
async function keepCut(key, meta, blob) {
  const c = await cuts2(); if (!c) return;
  await c.put(cutURL(key), new Response(blob || '', { headers: { 'x-meta': JSON.stringify(meta), 'content-type': 'image/png' } }));
  if (swept) return; swept = true; // pièces supprimées ou modifiées : leur détourage part aussi
  for (const q of await c.keys()) { const [id, stamp] = decodeURIComponent(new URL(q.url).pathname.split('/').pop()).split(':'), it = store.getItem(id); if (!it || String(it.updatedAt || '') !== stamp) c.delete(q); }
}
export function floating(it) {
  const key = `${it.id}:${it.updatedAt || ''}`;
  if (!floats.has(key)) floats.set(key, (async () => {
    let plain = { url: store.photoURL(it, 'image'), cut: false, w: 1, h: 1, src: 0 };
    if (!(it.image || it.thumb)) return plain;
    const kept = await readCut(key).catch(() => null); if (kept) return kept.cut ? kept : plain;
    const asIs = () => { keepCut(key, { cut: false }).catch(() => {}); return plain; };
    const url = await cutout(it), raw = await createImageBitmap(it.image || it.thumb), src = Math.max(raw.width, raw.height), done = url && !isStudio(it);
    const bmp = url ? await createImageBitmap(await (await fetch(url)).blob()) : raw, k = Math.min(1, 700 / Math.max(bmp.width, bmp.height)), W = Math.round(bmp.width * k), H = Math.round(bmp.height * k);
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(bmp, 0, 0, W, H);
    const im = x.getImageData(0, 0, W, H), d = im.data;
    if (!done) { // pièce blanche ou photo de studio : seul le blanc pur relié aux bords est retiré
      const seen = new Uint8Array(W * H), q = [];
      const push = (i) => { if (!seen[i] && Math.min(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) >= 251) { seen[i] = 1; q.push(i); } };
      for (let i = 0; i < W; i++) { push(i); push((H - 1) * W + i); } for (let j = 0; j < H; j++) { push(j * W); push(j * W + W - 1); }
      while (q.length) { const i = q.pop(), p = i % W; if (p) push(i - 1); if (p < W - 1) push(i + 1); if (i >= W) push(i - W); if (i < W * (H - 1)) push(i + W); }
      let n = 0; for (let i = 0; i < W * H; i++) if (seen[i]) { d[i * 4 + 3] = 0; n++; }
      if (n < W * H * 0.08) return asIs();
    }
    // Fond resté enfermé (sous un bras, entre deux jambes) : blanc parfaitement uni, donc du papier et pas du tissu
    if (done) {
      const mark = new Uint8Array(W * H);
      for (let s = 0; s < W * H; s++) {
        const pure = (i) => !mark[i] && d[i * 4 + 3] > 200 && Math.min(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) >= 248;
        if (!pure(s)) continue;
        const reg = [s]; mark[s] = 1;
        for (let k = 0; k < reg.length; k++) { const i = reg[k], p = i % W; for (const j of [p ? i - 1 : -1, p < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < W * H && pure(j)) { mark[j] = 1; reg.push(j); } }
        if (reg.length < W * H * 0.0012) continue;
        for (const i of reg) d[i * 4 + 3] = 0;
      }
    }
    // Bord adouci : les points isolés et les dents de scie disparaissent
    let m = new Float32Array(W * H); for (let i = 0; i < W * H; i++) m[i] = d[i * 4 + 3] / 255;
    for (const step of [1, W]) { const o = new Float32Array(W * H); for (let i = 0; i < W * H; i++) { let v = 0; for (let r = -3; r <= 3; r++) v += m[i + r * step] ?? 0; o[i] = v / 7; } m = o; }
    const [bx, by, bw, bh] = it.m?.box || [0, 0, 1, 1]; let full = 0;
    for (let i = 0; i < W * H; i++) { const v = Math.min(d[i * 4 + 3], Math.max(0, Math.min(1, (m[i] - 0.45) * 3.2)) * 255); d[i * 4 + 3] = v; if (v > 128) full++; }
    const share = full / (bw * W * bh * H); // part du cadre encore remplie : trop faible, le tissu a été entamé
    if (share < 0.3 || (!done && CAT[it.category]?.slot !== 'shoes' && share < 0.63)) return asIs();
    x.putImageData(im, 0, 0);
    const blob = await new Promise(ok => c.toBlob(ok, 'image/png'));
    if (blob) keepCut(key, { cut: true, w: W, h: H, src, share }, blob).catch(() => {});
    return blob ? { url: URL.createObjectURL(blob), cut: true, w: W, h: H, src, share } : plain;
  })().catch(() => ({ url: store.photoURL(it, 'image'), cut: false, w: 1, h: 1, src: 0 })));
  return floats.get(key);
}
/** Remplace l'image d'une pièce posée par sa version détourée dès qu'elle est prête. */
export function applyCutout(node, it) { cutout(it).then(url => { const img = node.querySelector('img'); if (url && img) { img.src = url; if (!isStudio(it)) node.classList.add('cut'); } }); return node; }

/** Rapport largeur / hauteur affiché dans le studio (planche 4:5) pour une pièce ajoutée : taille naturelle en %. */
export function naturalSize(it) { const [w, hh] = sizeOf(it); return { w: w * 0.55, h: hh * 0.55 / 125 * 100 }; }

/** Élément « planche ». `placed` : positions libres enregistrées par le studio. */
export function boardEl(pieces, { mini = false, onclick, onpiece, placed } = {}) {
  const free = placed && pieces.every(p => placed[p.it.id]);
  const spots = free ? pieces.map(p => ({ it: p.it, role: p.role, ...placed[p.it.id] })).sort((a, b) => (a.z || 0) - (b.z || 0)) : layout(pieces);
  const el = h('div.board' + (mini ? '.mini' : ''), onclick ? { onclick, role: 'button', tabindex: 0, 'aria-label': `Ouvrir la tenue : ${pieces.map(p => p.it.name).join(', ')}`, onkeydown: (e) => { if (e.key === 'Enter') onclick(e); } } : {}, spots.map((s, i) => h(onpiece ? 'button.pc' : 'div.pc', {
    ...(onpiece ? { type: 'button', 'aria-label': s.it.name, onclick: (e) => { e.stopPropagation(); onpiece(s.it); } } : {}),
    style: { left: `${s.x}%`, top: `${s.y}%`, width: `${s.w}%`, height: `${s.h}%`, animationDelay: `${i * 45}ms` },
  }, pieceImage(s.it, mini ? 'thumb' : 'image', mini ? '' : s.it.name))));
  // Une pièce posée sur une autre doit être opaque
  [...el.children].forEach((n, i) => { if (free || spots[i].cut || isStudio(spots[i].it)) applyCutout(n, spots[i].it); });
  return el;
}
