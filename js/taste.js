// VOS GOÛTS : ce que l'app apprend de vos retours (j'aime / pas pour moi), favoris et tenues portées.
// Calcul transparent : chaque signal ajoute ou retire des points à des caractéristiques, sans modèle opaque.
import * as store from './store.js';
import { COLOR, CAT, colorFamily } from './data/catalog.js';
import { pairKey } from './data/rules.js';

export const REASONS = {
  couleurs: { label: 'Les couleurs', only: ['color', 'colorPair'] },
  matieres: { label: 'Les matières', only: ['material', 'matPair'] },
  coupe: { label: 'La coupe ou les volumes', only: ['fit'] },
  piece: { label: 'Une pièce en particulier', only: ['item'], pick: 1 },
  accord: { label: 'Deux pièces ne vont pas ensemble', only: [], pick: 2 },
  habille: { label: 'Trop habillé', only: ['formal'] },
  decontracte: { label: 'Trop décontracté', only: ['casual'] },
  chaud: { label: 'Trop chaud', only: [] },
  froid: { label: 'Trop froid', only: [] },
  confort: { label: 'Pas confortable', only: ['item'], pick: 1 },
  ensemble: { label: 'L’ensemble', only: null },
};
export const MIN_SIGNALS = 3;

const isCore = (i) => CAT[i.category]?.slot !== 'accessory';
function features(items) {
  const core = items.filter(isCore), f = [];
  const cols = [...new Set(core.map(i => colorFamily(i.colors?.[0])).filter(Boolean))], mats = [...new Set(core.map(i => i.material).filter(Boolean))];
  cols.forEach(c => f.push(['color', c]));
  mats.forEach(m => f.push(['material', m]));
  for (let i = 0; i < cols.length; i++) for (let j = i + 1; j < cols.length; j++) f.push(['colorPair', pairKey(cols[i], cols[j])]);
  for (let i = 0; i < mats.length; i++) for (let j = i + 1; j < mats.length; j++) f.push(['matPair', pairKey(mats[i], mats[j])]);
  core.forEach(i => { if (i.fit) f.push(['fit', `${i.category}:${i.fit}`]); });
  items.forEach(i => f.push(['item', i.id]));
  return f;
}

const coreKey = (items) => items.filter(isCore).map(i => i.id).sort().join('|');
/** Vrai si la tenue (pièces principales) a déjà été refusée. */
export const isRefused = (items) => model().refused.has(coreKey(items));
/** Vrai si la liste contient deux pièces que l'utilisateur ne veut plus voir ensemble. */
export const hasBannedPair = (items) => model().pairs.some(([a, b]) => items.some(i => i.id === a) && items.some(i => i.id === b));
/** Accords refusés, pour les afficher et pouvoir les autoriser à nouveau. */
export const bannedPairs = () => model().pairs.map(p => p.map(store.getItem)).filter(p => p.every(Boolean));
export async function allowPair(a, b) {
  const same = (f) => f.reasons?.includes('accord') && f.pieces?.length === 2 && f.pieces.includes(a) && f.pieces.includes(b);
  const list = (store.settings().feedback || []).map(f => (same(f) ? { ...f, reasons: f.reasons.filter(r => r !== 'accord') } : f)).filter(f => f.v > 0 || f.reasons.length || !same(f));
  await store.saveSettings({ feedback: list.filter(f => !(f.v < 0 && !f.reasons.length && f.pieces?.includes(a) && f.pieces?.includes(b))) });
}

let memo = null;
store.subscribe((k) => { if (k !== 'measures') memo = null; });

/** Modèle de goûts : Map « type|valeur » → { s: total, n: nombre de signaux }. */
export function model() {
  if (memo) return memo;
  const map = new Map();
  let n = 0, formal = 0, warm = 0;
  const named = new Map(), pairs = [], refused = new Set(); // refus explicites : ils comptent dès la première fois
  const add = (items, v, reasons, pieces = []) => {
    if (!items.length) return;
    n++;
    const only = (reasons || []).map(r => REASONS[r]?.only).filter(Boolean).flat();
    if (v < 0) {
      if (reasons?.includes('habille')) formal -= 1;
      if (reasons?.includes('decontracte')) formal += 1;
      if (reasons?.includes('froid')) warm += 1;
      if (reasons?.includes('chaud')) warm -= 1;
      // Une tenue refusée ne revient pas, sauf si seule la température posait problème
      if (!reasons?.length || !reasons.every(r => ['chaud', 'froid'].includes(r))) refused.add(coreKey(items));
      if (reasons?.includes('accord') && pieces.length === 2) pairs.push(pieces);
      if (reasons?.some(r => r === 'piece' || r === 'confort')) pieces.forEach(id => named.set(id, (named.get(id) || 0) + 1));
      if (reasons?.length && !only.length && !reasons.includes('ensemble')) return;
    }
    for (const [t, val] of features(items)) {
      if (v < 0 && only.length && !reasons.includes('ensemble') && !only.includes(t)) continue;
      // Seule la pièce désignée est concernée, pas toute la tenue
      if (v < 0 && t === 'item' && only.includes('item') && !pieces.includes(val)) continue;
      const k = `${t}|${val}`, e = map.get(k) || { s: 0, n: 0 };
      e.s += v; e.n++; map.set(k, e);
    }
  };
  const get = (ids) => ids.map(store.getItem).filter(Boolean);
  for (const f of store.settings().feedback || []) add(get(f.itemIds), f.v > 0 ? 1.5 : -2, f.reasons, f.pieces);
  for (const o of store.favorites()) add(get(o.itemIds), 1);
  for (const c of store.wornHistory()) add(get(c.itemIds), 0.5);
  // Un cran de formalité ou de chaleur : il faut deux avis dans le même sens pour la formalité, un seul pour la chaleur
  memo = { map, n, named, pairs, refused, formalShift: Math.abs(formal) >= 2 ? Math.sign(formal) : 0, warmShift: Math.max(-3, Math.min(3, warm)) };
  return memo;
}
const val = (m, t, v) => { const e = m.map.get(`${t}|${v}`); return e ? e.s / (e.n + 2) : 0; }; // lissage : un seul avis pèse peu

/** Affinité d'une pièce seule, de -1 à 1 environ (0 sans données). */
export function itemTaste(it) {
  const m = model(), named = -1.2 * Math.min(3, m.named.get(it.id) || 0); // pièce désignée par vous : effet immédiat
  if (m.n < MIN_SIGNALS) return named;
  return named + val(m, 'item', it.id) * 0.6 + val(m, 'color', colorFamily(it.colors?.[0])) * 0.25 + val(m, 'material', it.material) * 0.15;
}

/** Affinité d'une tenue : null si trop peu de retours. */
export function outfitTaste(items) {
  const m = model();
  if (m.n < MIN_SIGNALS) return null;
  const W = { color: 0.6, material: 0.5, colorPair: 1, matPair: 0.8, fit: 0.6, item: 1 };
  let s = 0, w = 0; const hits = [];
  for (const [t, v] of features(items)) { const x = val(m, t, v); if (m.map.has(`${t}|${v}`)) { s += x * W[t]; w += W[t]; hits.push([t, v, x]); } }
  if (!w) return { value: 0.0, n: m.n, hits: [] };
  return { value: Math.max(-1, Math.min(1, s / w)), n: m.n, hits: hits.sort((a, b) => Math.abs(b[2]) - Math.abs(a[2])) };
}

const cname = (c) => (COLOR[c]?.label || c).toLowerCase();
export function describeFeature(t, v) {
  if (t === 'color') return `la couleur ${cname(v)}`;
  if (t === 'colorPair') return `l’accord ${v.split('+').map(cname).join(' et ')}`;
  if (t === 'material') return `la matière ${v}`;
  if (t === 'matPair') return `l’accord ${v.split('+').join(' et ')}`;
  if (t === 'fit') { const [c, f] = v.split(':'); return `${CAT[c]?.one.toLowerCase()} coupe ${f}`; }
  return `« ${store.getItem(v)?.name || 'pièce supprimée'} »`;
}
/** Ce que l'app a retenu, pour l'afficher à l'utilisateur. */
export function learned() {
  const m = model();
  const rows = [...m.map].map(([k, e]) => { const [t, ...v] = k.split('|'); return { t, v: v.join('|'), x: e.s / (e.n + 2), n: e.n }; }).filter(r => r.n >= 2 && (r.t !== 'item' || store.getItem(r.v)));
  return { n: m.n, liked: rows.filter(r => r.x > 0.35).sort((a, b) => b.x - a.x).slice(0, 8), disliked: rows.filter(r => r.x < -0.35).sort((a, b) => a.x - b.x).slice(0, 8), formalShift: m.formalShift };
}

export async function giveFeedback(outfit, v, reasons = [], pieces = []) {
  const key = [...outfit.itemIds].sort().join('|');
  const rest = (store.settings().feedback || []).filter(f => [...f.itemIds].sort().join('|') !== key);
  await store.saveSettings({ feedback: v ? [...rest, { t: Date.now(), itemIds: outfit.itemIds, style: outfit.style || null, v, reasons, ...(pieces.length ? { pieces } : {}) }].slice(-300) : rest });
}
export function feedbackFor(itemIds) {
  const key = [...itemIds].sort().join('|');
  return (store.settings().feedback || []).find(f => [...f.itemIds].sort().join('|') === key) || null;
}
