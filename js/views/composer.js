// COMPOSEUR : une tenue autour d'une ou plusieurs pièces verrouillées, remplacement pièce par pièce, note en direct.
import { h, icon, iconBtn, toast, openSheet, fill } from '../ui.js';
import * as store from '../store.js';
import { STYLES, STYLE, CAT, SLOT_LABEL, currentSeason, seasonFromTemp } from '../data/catalog.js';
import { generateOutfits, alternatives } from '../stylist.js';
import { scoreOutfit } from '../score.js';
import { lookBoard, orderedPieces, analysisSheet, pickItem } from '../components.js';
import { getWeather } from '../weather.js';

const st = { ids: [], locked: new Set(), style: null, temp: undefined, rain: false, seen: [], roles: {}, undo: [] };

/** Ouvre le composeur avec une tenue existante (rien n'est verrouillé au départ) ou une pièce imposée. */
export function openComposer(o, lockedIds = []) {
  Object.assign(st, { ids: o.itemIds.filter(id => store.getItem(id)), locked: new Set(lockedIds), style: o.style || store.settings().favoriteStyles?.[0] || 'casual-chic', temp: o.ctx?.temp ?? undefined, rain: !!o.ctx?.rain, seen: [], roles: o.roles || {}, undo: [] });
  location.hash = '#/atelier/composer';
}

export async function render(el, params, { setTopbar }) {
  setTopbar({ title: 'Composer', back: '#/atelier', actions: [iconBtn('refresh', 'Recommencer', () => { Object.assign(st, { ids: [], locked: new Set(), seen: [], roles: {}, undo: [] }); draw(); })] });
  // Pièce demandée par l'adresse (#/atelier/composer/<id>)
  if (params[1] && store.getItem(params[1]) && !st.locked.has(params[1])) { Object.assign(st, { ids: [params[1]], locked: new Set([params[1]]), seen: [], roles: {}, undo: [] }); st.style = store.getItem(params[1]).styles?.[0] || st.style; }
  st.style ||= store.settings().favoriteStyles?.[0] || 'casual-chic';
  st.ids = st.ids.filter(id => store.getItem(id)); st.locked = new Set([...st.locked].filter(id => store.getItem(id)));
  const box = h('div'); el.append(box);
  if (st.temp === undefined) { const w = await getWeather().catch(() => null); st.temp = w?.feels ?? null; st.rain = !!w?.rainSoon; }

  const items = () => st.ids.map(store.getItem).filter(Boolean);
  const ctx = () => ({ style: st.style, formality: STYLE[st.style]?.formality, temp: st.temp, rain: st.rain, season: st.temp != null ? seasonFromTemp(st.temp) : currentSeason() });
  const outfit = () => ({ name: STYLE[st.style]?.label, itemIds: st.ids, roles: st.roles, style: st.style, ctx: ctx() });
  const remember = () => { st.undo.push({ ids: [...st.ids], roles: { ...st.roles } }); if (st.undo.length > 20) st.undo.shift(); };

  function complete(quiet = false) {
    const { outfits } = generateOutfits({ locked: [...st.locked], style: st.style, temp: st.temp, rain: st.rain, count: 5, exclude: st.seen, seed: st.seen.length + 1 });
    const cur = [...st.ids].sort().join(), o = outfits.find(x => !st.seen.includes(x.key) && [...x.itemIds].sort().join() !== cur) || outfits.find(x => [...x.itemIds].sort().join() !== cur);
    if (!o) { if (!quiet) toast(st.locked.size ? 'Aucune autre tenue cohérente avec ces pièces verrouillées. Déverrouillez-en une ou changez de style.' : 'Aucune tenue cohérente dans ce style.', 4000); return; }
    if (st.ids.length) remember();
    st.seen.push(o.key); st.ids = o.itemIds; st.roles = o.roles;
  }

  function draw() {
    const its = items();
    if (!its.length) {
      fill(box, h('p.muted', 'Choisissez une pièce que vous avez envie de porter : le reste de la tenue se construit autour.'),
        h('div.stack', h('button.btn.block', { type: 'button', onclick: async () => { const i = await pickItem({ title: 'Partir de quelle pièce ?' }); if (i) { st.ids = [i.id]; st.locked = new Set([i.id]); st.style = i.styles?.includes(st.style) ? st.style : i.styles?.[0] || st.style; complete(); draw(); } } }, icon('search'), 'Choisir une pièce'),
          h('button.btn.block.secondary', { type: 'button', onclick: () => { complete(); draw(); } }, icon('wand'), 'Proposer une première tenue')));
      return;
    }
    const sc = scoreOutfit(its, ctx());
    const chips = h('div.chips', STYLES.map(s => h('button.chip' + (s.id === st.style ? '.on' : ''), { type: 'button', onclick: () => { st.style = s.id; st.seen = []; draw(); } }, s.label)));
    const slots = orderedPieces(outfit()).map(({ it, role }) => h('div.slot',
      h('button.ph', { type: 'button', style: { border: 0, cursor: 'pointer' }, 'aria-label': `Voir ${it.name}`, onclick: () => (location.hash = `#/dressing/${it.id}`) }, h('img', { src: store.photoURL(it), alt: '' })),
      h('div.grow', h('div.small', it.name), h('div.tiny.muted', SLOT_LABEL[role] || CAT[it.category].one)),
      h('button.icon-btn' + (st.locked.has(it.id) ? '.on' : ''), { type: 'button', 'aria-label': `${st.locked.has(it.id) ? 'Déverrouiller' : 'Verrouiller'} ${it.name}`, 'aria-pressed': String(st.locked.has(it.id)), onclick: () => { st.locked.has(it.id) ? st.locked.delete(it.id) : st.locked.add(it.id); draw(); } }, icon(st.locked.has(it.id) ? 'lock' : 'unlock')),
      iconBtn('refresh', `Remplacer ${it.name}`, () => replace(it))));
    const free = its.length - its.filter(i => st.locked.has(i.id)).length;
    fill(box, chips, h('div.card.look', { style: { marginTop: '14px' } }, lookBoard(outfit(), { onpiece: replace }),
      h('div.look-head', h('div.grow', h('h3', STYLE[st.style]?.label), h('div.tiny.muted', [st.temp != null ? `${Math.round(st.temp)} °C` : 'sans météo', `${its.length} pièces`].join(' · '))),
        h('button.score-pill', { type: 'button', 'aria-label': 'Voir l’analyse', onclick: () => analysisSheet(outfit()) }, h('b', sc?.total ?? '—'), h('span', sc?.verdict || '')))),
      h('p.small.muted', { style: { margin: '16px 0 8px' } }, 'Verrouillez ce qui vous plaît, puis changez le reste. Touchez une pièce pour la remplacer.'),
      h('div.slots', slots),
      h('div.row', { style: { margin: '6px 0 18px' } }, h('button.link', { type: 'button', onclick: add }, 'Ajouter une pièce'), h('span.grow'), st.undo.length ? h('button.link', { type: 'button', onclick: () => { const u = st.undo.pop(); st.ids = u.ids.filter(id => store.getItem(id)); st.roles = u.roles; draw(); } }, 'Annuler') : null),
      h('div.stack',
        h('button.btn.block', { type: 'button', disabled: !free, onclick: () => { complete(); draw(); } }, icon('wand'), free ? (st.locked.size ? 'Changer le reste' : 'Autre tenue') : 'Tout est verrouillé'),
        h('button.btn.block.secondary', { type: 'button', onclick: save }, icon('check'), 'Enregistrer ce look')));
  }
  async function add() {
    const have = new Set(st.ids);
    const i = await pickItem({ title: 'Ajouter une pièce', filter: x => !have.has(x.id) });
    if (!i) return;
    remember();
    // Une seule pièce par emplacement, sauf hauts superposés et accessoires
    const sl = CAT[i.category].slot;
    if (!['top', 'accessory'].includes(sl)) st.ids = st.ids.filter(id => CAT[store.getItem(id).category].slot !== sl);
    st.ids = [...st.ids, i.id]; st.locked.add(i.id); draw();
  }
  function replace(it) {
    const alts = alternatives(items(), it.id, ctx());
    openSheet({ title: 'Remplacer', content: (b, close) => fill(b,
      h('p.small.muted', `${it.name}. Classé par la note de la tenue obtenue.`),
      alts.length ? h('div.slots', alts.map(a => h('button.slot', { type: 'button', onclick: () => {
        remember(); st.ids = st.ids.map(id => (id === it.id ? a.item.id : id)); st.roles = { ...st.roles, [a.item.id]: st.roles[it.id] || CAT[a.item.category].slot }; st.locked.delete(it.id); close(); draw();
      } }, h('span.ph', h('img', { src: store.photoURL(a.item), alt: '' })), h('span.grow.small', a.item.name), h('span.delta', `${a.score}`), h('span.tiny.muted', { style: { width: '34px', textAlign: 'right' } }, a.delta > 0 ? `+${a.delta}` : a.delta === 0 ? '=' : `−${-a.delta}`)))) : h('p.muted', 'Aucune autre pièce de ce type dans votre dressing.'),
      st.ids.length > 2 ? h('button.btn.block.ghost', { type: 'button', style: { marginTop: '16px' }, onclick: () => { remember(); st.ids = st.ids.filter(id => id !== it.id); st.locked.delete(it.id); close(); draw(); } }, 'Retirer de la tenue') : null) });
  }
  async function save() {
    if (st.ids.length < 2) { toast('Il faut au moins deux pièces'); return; }
    const known = store.findOutfitByItems(st.ids);
    if (known) { toast('Ce look est déjà enregistré'); location.hash = `#/tenues/looks/${known.id}`; return; }
    const { wearingAdvice } = await import('../advice.js');
    const o = await store.saveOutfit({ ...outfit(), explanation: wearingAdvice(items(), ctx(), 4), source: 'compose' });
    toast('Look enregistré'); location.hash = `#/tenues/looks/${o.id}`;
  }
  if (st.ids.length === 1 && st.locked.size) complete(true);
  draw();
}
