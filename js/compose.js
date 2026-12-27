// COMPOSITION : une tenue disposée comme sur une page de mode (décalages, superpositions, légères rotations, ombres).
// Seules les pièces de la tenue sont montrées : rien n'est ajouté pour faire joli.
import { h } from './ui.js';
import * as store from './store.js';
import { CAT } from './data/catalog.js';
import { floating } from './board.js';
import { tone } from './colorlab.js';

const has = (it, re) => re.test((it.name || '').toLowerCase());
/** Famille d'un accessoire : elle décide de sa taille et de sa place. */
export const family = (it) => it.category === 'sac' ? 'bag' : it.category === 'montre' ? 'watch' : has(it, /lunettes/) ? 'eyes' : has(it, /ceinture/) ? 'belt'
  : has(it, /bonnet|casquette|chapeau|bob\b/) ? 'hat' : has(it, /écharpe|echarpe|foulard|étole/) ? 'scarf' : 'small';

export function parts(o) {
  const its = o.itemIds.map(store.getItem).filter(Boolean), role = (i) => o.roles?.[i.id] || CAT[i.category]?.slot;
  const by = (...s) => its.find(i => s.includes(role(i)));
  const mid = by('mid'), top = by('top');
  return { outer: by('outer'), top: mid || top, under: mid && top, whole: by('onepiece', 'suit'), bottom: by('bottom'), shoes: by('shoes'), acc: its.filter(i => role(i) === 'accessory') };
}
export const lead = (p) => p.outer || p.whole || p.top;

export const ratio = (it, f) => { const [, , bw, bh] = f.cut ? it.m?.box || [0, 0, 1, 1] : [0, 0, 1, 1]; return (bh * f.h) / (bw * f.w); };
/** Vêtement recadré sur lui-même, sans son fond. */
export function garment(it, f, cls) {
  // Pièce blanche gardée avec son fond : ses plis sont renforcés à l'affichage. Une photo ordinaire reste telle quelle.
  if (!f.cut) return h(`div.gphoto.${cls}${(tone(it)?.L ?? 0) > 86 && it.bgRemoved !== false ? '' : '.raw'}`, h('img', { src: f.url, alt: '', decoding: 'async' }));
  const [bx, by, bw, bh] = it.m?.box || [0, 0, 1, 1];
  return h(`div.gcut.${cls}`, { style: { aspectRatio: String((bw * f.w) / (bh * f.h)) } },
    h('img', { src: f.url, alt: '', decoding: 'async', style: { width: `${100 / bw}%`, height: `${100 / bh}%`, left: `${-bx / bw * 100}%`, top: `${-by / bh * 100}%` } }));
}

const hash = (s) => { let n = 7; for (const c of s) n = (n * 31 + c.charCodeAt(0)) >>> 0; return n; };
const SIZE = { bag: 34, watch: 15, eyes: 27, belt: 28, hat: 27, scarf: 27, small: 16 };

/** Place chaque pièce sur une page de 100 de large. x = centre, y = haut, r = degrés. */
function arrange(p, H, active) {
  const out = [], put = (it, w, x, y, r, z) => { if (it) out.push({ it, w, x, y, r, z, h: H(it) * w }); return it ? H(it) * w : 0; };
  const short = p.bottom && (p.bottom.category === 'short' || H(p.bottom) < 1.35);
  const fam = Object.fromEntries(p.acc.map(a => [family(a), a]));
  const acc = (k, x, y, r, z, w = SIZE[k]) => { put(fam[k], w, x, y, r, z); delete fam[k]; };
  if (p.outer) { // Tenue d'hiver : le manteau domine, la maille dépasse derrière, le pantalon file en diagonale
    const c = put(p.outer, 68, 43, 0, -3, 3), inner = p.whole || p.top;
    if (inner) put(inner, p.whole ? 40 : 52, 75, c * (p.whole ? .3 : .2), 7, 0);
    const pt = c * .7, ph = p.whole ? c * .5 : put(p.bottom, short ? 44 : 35, 57, pt, -3, 1), end = pt + ph;
    const sh = p.shoes ? H(p.shoes) * 36 : 0;
    put(p.shoes, 36, 27, end - sh * 1.02, 4, 4);
    if (fam.bag) fam.scarf ? acc('watch', 13, c * 1.02, -10, 5) : acc('watch', 88, c * .5, 11, 5); // jamais posée sur le sac
    acc('hat', 86, c * .02, 10, 5); acc('scarf', 86, c * .5, 5, 4);
    acc('bag', 85, c * .84, 5, 5); acc('eyes', 84, c * .92, -8, 6); acc('belt', 19, c * 1.03, -11, 5); acc('watch', 85, end - 27, 12, 5); acc('small', 84, end - 48, -6, 5);
  } else if (p.whole) { // Robe, combinaison, costume : une diagonale, les accessoires en contrepoint
    const c = put(p.whole, 56, 42, 0, -4, 2);
    put(p.shoes, 40, 74, c - H(p.shoes || p.whole) * 30, 6, 4);
    acc('bag', 80, c * .4, 6, 3); acc('eyes', 80, c * .08, -8, 4); acc('hat', 80, c * .02, 9, 3); acc('scarf', 82, c * .15, 6, 1); acc('watch', 80, c * .28, 10, 4); acc('belt', 17, c * .8, -10, 4); acc('small', 80, c * .2, 0, 4);
  } else if (active) { // Sport : tout penche, les chaussures passent devant
    const c = put(p.top, 70, 40, 0, -7, 2), bt = c * .74, bh = put(p.bottom, short ? 50 : 38, 66, bt, 7, 1);
    put(p.shoes, 56, 34, bt + bh - (p.shoes ? H(p.shoes) * 40 : 0), -9, 4);
    acc('eyes', 85, c * .16, 12, 5, 32); acc('hat', 86, c * .02, 10, 5); acc('watch', 88, c * .5, 10, 5); acc('bag', 86, c * .5, 5, 3); acc('small', 86, c * .6, 0, 5);
  } else if (short) { // Été : peu de pièces, donc de plus grands gestes
    const c = put(p.top, 70, 39, 0, -6, 2), bt = c * .72, bh = put(p.bottom, 52, 66, bt, 5, 3), end = bt + bh;
    put(p.shoes, 50, 28, end - (p.shoes ? H(p.shoes) * 43 : 0), -8, 4);
    acc('eyes', 83, c * .1, 11, 5, 34); acc('hat', 84, 0, 9, 5, 32); acc('watch', 87, c * .4, 13, 5, 18); acc('bag', 86, c * .34, 5, 1); acc('belt', 15, c * .98, -12, 5); acc('scarf', 86, c * .1, 6, 1); acc('small', 86, c * .55, 0, 5);
  } else { // Mi-saison sans veste
    const c = put(p.top, 68, 41, 0, -4, 3), bt = c * .74, bh = put(p.bottom, 36, 60, bt, -3, 1), end = bt + bh;
    put(p.shoes, 40, 28, end - (p.shoes ? H(p.shoes) * 41 : 0), 5, 4);
    acc('eyes', 84, c * .1, 11, 5, 32); acc('hat', 84, 0, 9, 5); acc('scarf', 86, c * .12, 6, 1); acc('bag', 84, c * .86, 5, 5); acc('belt', 18, c * 1.04, -11, 5); acc('watch', 86, c * .52, 12, 5, 17); acc('small', 86, c * .7, 0, 5);
  }
  return out;
}

/** La tenue composée. `o` : tenue du styliste. Renvoie { el, main } où `main` est la pièce principale. */
export async function compose(o) {
  const p = parts(o), first = lead(p), list = [p.outer, p.whole, p.top, p.bottom, p.shoes, ...p.acc].filter(Boolean);
  const pics = new Map(await Promise.all(list.map(async it => [it, await floating(it)])));
  const active = ['sport', 'rando'].includes(o.style) || ['sport', 'rando'].includes(o.occasion);
  // Une photo gardée avec son fond blanc ne se superpose pas proprement : elle n'est montrée que si elle est indispensable
  if (p.outer && p.top && !pics.get(p.top).cut) p.top = null;
  p.acc = p.acc.filter(a => pics.get(a).cut);
  const list2 = arrange(p, (it) => ratio(it, pics.get(it)), active), flip = hash(o.itemIds.join()) % 2 ? -1 : 1;
  for (const a of list2) { a.x = 50 + (a.x - 50) * flip; a.r *= flip; if (!pics.get(a.it).cut) { a.r = 0; if (a.it === first) a.z = 0; } }
  const L = Math.min(...list2.map(a => a.x - a.w / 2)), R = Math.max(...list2.map(a => a.x + a.w / 2)), T = Math.min(...list2.map(a => a.y)), B = Math.max(...list2.map(a => a.y + a.h));
  const W = R - L, H = B - T; let main = null;
  const el = h('div.figure', { style: { '--ar': String(W / H) } }, list2.sort((a, b) => a.z - b.z).map((a, i) => {
    const g = garment(a.it, pics.get(a.it), 'piece');
    Object.assign(g.style, { width: `${a.w / W * 100}%`, left: `${(a.x - a.w / 2 - L) / W * 100}%`, top: `${(a.y - T) / H * 100}%`, zIndex: a.z });
    if (!pics.get(a.it).cut) g.style.aspectRatio = '1';
    g.style.setProperty('--r', `${a.r}deg`); g.style.setProperty('--i', i);
    if (a.it === first) main = g;
    return g;
  }));
  el.style.setProperty('--ar', W / H);
  if (first && !pics.get(first).cut) el.classList.add('flat');
  return { el, main, raw: list2.some(a => !pics.get(a.it).cut) };
}

/** Une page de lookbook : la tenue composée sur un fond de studio, dessinée quand elle approche de l'écran. */
export function spread(o, { no, title = o.name, note, onclick, ground = '#E4E4E2', label, fixed = false } = {}) {
  const stage = h('span.stage');
  const el = h(onclick ? 'button.spread' : 'div.spread', onclick ? { type: 'button', onclick, 'aria-label': label || `Ouvrir ${title}` } : { style: { cursor: 'auto' } },
    no ? h('span.no', { 'aria-hidden': 'true' }, no) : null, stage, title || note ? h('span.t', title ? h('b', title) : null, note ? h('span', note) : null) : null);
  el.style.setProperty('--pbg', ground);
  const draw = () => compose(o).then(f => { if (!f.el.childElementCount) return; if (f.raw && !fixed) el.style.setProperty('--pbg', '#FFFFFF'); stage.replaceChildren(f.el); }).catch(e => console.warn(e));
  if (!('IntersectionObserver' in window)) draw();
  else { const io = new IntersectionObserver((e) => { if (e.some(x => x.isIntersecting)) { io.disconnect(); draw(); } }, { rootMargin: '500px 0px' }); io.observe(el); }
  return el;
}
