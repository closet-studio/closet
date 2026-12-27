// Composants réutilisables : cartes vêtement, cartes look, météo, actions sur les looks.
import { h, icon, iconBtn, toast, openSheet, fmtDate, isoDate, fill } from './ui.js';
import { CAT, COLOR, SLOT_LABEL, STYLE } from './data/catalog.js';
import { WEATHER_ICONS } from './weather.js';
import * as store from './store.js';
import { critique } from './artdirector.js';
import { boardEl, pieceImage, applyCutout, isStudio } from './board.js';
import { scoreOutfit, contextOf } from './score.js';
import { wearingAdvice } from './advice.js';
import { tone } from './colorlab.js';
import { spread } from './compose.js';
import { REASONS, giveFeedback, feedbackFor } from './taste.js';

/** Photo recadrée sur le vêtement, posée en bas de son cadre 4:5 : toutes les pièces s'alignent. */
const fitted = (it, kind = 'thumb') => { const ar = it.m?.ar || 0.8; const el = h('span.fit' + ((tone(it)?.L ?? 0) > 88 ? '.pale' : ''), { style: { aspectRatio: String(ar), ...(ar > 0.8 ? { width: '100%' } : { height: '100%' }) } }, pieceImage(it, kind, it.name)); return isStudio(it) ? applyCutout(el, it) : el; };

export function itemCard(item, { onclick, selected, big } = {}) {
  return h('div.item-card.pos-rel' + (big ? '.big' : ''), { onkeydown: (e) => { if (e.key === 'Enter') e.currentTarget.click(); }, onclick: onclick || (() => (location.hash = `#/dressing/${item.id}`)), role: 'button', tabindex: 0, 'aria-label': item.name },
    h('div.photo', { 'data-piece': item.id }, fitted(item, big ? 'image' : 'thumb')),
    h('div.meta', h('div.h3', item.name || CAT[item.category]?.one),
      h('div.small.muted', item.brand || item.material ? (item.brand || item.material[0].toUpperCase() + item.material.slice(1)) : CAT[item.category]?.one)),
    item.resale?.status ? h('span.badge', item.resale.status === 'vendu' ? 'Vendu' : 'À vendre') : null,
    selected != null ? h('span.check' + (selected ? '.on' : '')) : null,
  );
}

const ROLE_ORDER = ['onepiece', 'suit', 'mid', 'top', 'outer', 'bottom', 'shoes', 'accessory'];
export function orderedPieces(outfit) {
  const items = outfit.itemIds.map(id => store.getItem(id)).filter(Boolean);
  const roleOf = (it) => outfit.roles?.[it.id] || CAT[it.category]?.slot;
  return items.map(it => ({ it, role: roleOf(it) })).sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role));
}

/** Mot souligné dans une phrase : il s'ouvre au toucher et passe à la ligne comme du texte. */
export const word = (text, label, fn) => h('span.word', { role: 'button', tabindex: 0, 'aria-label': `${label} : ${text}. Modifier`, onclick: fn, onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); } } }, text);

const openItem = (it) => { location.hash = `#/dressing/${it.id}`; };
/* ---------------- Fond de la tenue ---------------- */
const BACKDROPS = { blanc: ['Blanc', '#FFFFFF'], gris: ['Gris très clair', '#F4F4F3'], beige: ['Beige très clair', '#F9F6F0'] };
const bgKey = (o) => [...o.itemIds].sort().join('|');
/** Le fond est retenu pour cet ensemble de pièces, qu'il soit enregistré ou non : il suit la tenue partout. */
const backdropOf = (o) => { const id = store.settings().backdrops?.[bgKey(o)]; return BACKDROPS[id] ? id : 'blanc'; };
const setBackdrop = (o, id) => store.saveSettings({ backdrops: { [bgKey(o)]: id } }); // les réglages sont fusionnés : le blanc s'enregistre aussi
const tint = (el, o) => { el.style.background = BACKDROPS[backdropOf(o)][1]; return el; };
/** Fond choisi pour cette tenue, ou null si elle garde le blanc d'origine. */
export const chosenGround = (o) => { const id = backdropOf(o); return id === 'blanc' ? null : BACKDROPS[id][1]; };
function backdropPicker(o, board) {
  const el = h('div.fonds', { role: 'group', 'aria-label': 'Fond de la tenue' });
  const draw = () => fill(el, Object.entries(BACKDROPS).map(([id, [label, hex]]) => h('button', { type: 'button', 'aria-label': label, title: label, 'aria-pressed': String(backdropOf(o) === id),
    onclick: async () => { await setBackdrop(o, id); tint(board, o); draw(); } }, h('i', { style: { background: hex } }))));
  draw();
  return el;
}

/** Planche d'une tenue : à l'échelle réelle, ou telle que composée dans le studio. */
export function lookBoard(outfit, { onpiece = openItem } = {}) {
  return tint(boardEl(orderedPieces(outfit), { onpiece, placed: outfit.layout }), outfit);
}
export function miniLook(outfit, onclick) {
  return tint(boardEl(orderedPieces(outfit), { mini: true, onclick, placed: outfit.layout }), outfit);
}

/* ---------------- Note détaillée ---------------- */
const itemsOf = (o) => o.itemIds.map(id => store.getItem(id)).filter(Boolean);
export const outfitScore = (o) => scoreOutfit(itemsOf(o), contextOf(o));

/** Détail du calcul : chaque critère, son poids, sa note et sa raison. */
export function scoreDetails(sc) {
  return h('div.score-list',
    sc.criteria.slice().sort((a, b) => b.weight - a.weight).map(c => h('div.crit',
      h('div.row', h('span.grow', c.label), h('span.tiny.muted', `poids ${c.weight}`), h('b', c.value)),
      h('div.bar', h('i', { style: { width: `${c.value}%` } })),
      c.why.map(t => h('p.small.muted', t)))),
    sc.penalties.length ? h('div.crit', h('div.row', h('span.grow', 'Relecture du styliste'), h('b', `−${sc.penalties.reduce((s, p) => s + p.points, 0)}`)), sc.penalties.map(p => h('p.small.muted', `${p.msg} (−${p.points})`))) : null,
    sc.skipped.length ? h('p.tiny.muted', `Non pris en compte : ${sc.skipped.map(x => `${x.label.toLowerCase()} (${x.reason})`).join(' ; ')}.`) : null,
    sc.missing.length ? h('p.tiny.muted', `À compléter dans vos fiches pour une note plus précise : ${sc.missing.join(', ')}.`) : null,
    h('p.tiny.muted', `Note = moyenne des critères pondérée par leur poids (${sc.base})${sc.penalties.length ? ', moins les défauts relevés' : ''}. Mêmes pièces, même contexte : même note.`));
}

export function analysisSheet(o) {
  const its = itemsOf(o), sc = outfitScore(o);
  if (!sc) return;
  const ctx = contextOf(o), adv = wearingAdvice(its, ctx, 5);
  openSheet({ title: 'Pourquoi cette tenue', content: h('div',
    h('div.score-hero', h('div.score-num', sc.total), h('div', h('div.h2', sc.verdict), h('div.small.muted', [STYLE[ctx.style]?.label, ctx.temp != null ? `${Math.round(ctx.temp)} °C` : null, `${its.length} pièces`].filter(Boolean).join(', ')))),
    adv.length ? h('section', h('div.eyebrow', 'Comment la porter'), h('ul.plain', adv.map(t => h('li', t)))) : null,
    daBox(o.critique || critique(its, { style: ctx.style, formality: ctx.formality, season: ctx.season, temp: ctx.temp })),
    h('section', { style: { marginTop: '24px' } }, h('div.eyebrow', 'Calcul de la note'), scoreDetails(sc))) });
}

/** Retour sur une tenue. Un « pas pour moi » demande pourquoi, pour n'apprendre que ce qui est utile. */
export function feedbackSheet(outfit, { title = 'Qu’est-ce qui ne va pas ?', v = -1, done } = {}) {
  const prev = feedbackFor(outfit.itemIds), sel = new Set(prev?.v === v ? prev.reasons : []);
  let picks = prev?.v === v ? [...(prev.pieces || [])] : [];
  const wrap = h('div.chips.wrap'), which = h('div'), save = h('button.btn.block', { type: 'button', style: { marginTop: '20px' } }, 'Enregistrer');
  const its = outfit.itemIds.map(store.getItem).filter(Boolean);
  const draw = () => {
    fill(wrap, Object.entries(REASONS).map(([id, r]) => h('button.chip' + (sel.has(id) ? '.on' : ''), { type: 'button', 'aria-pressed': String(sel.has(id)), onclick: () => { sel.has(id) ? sel.delete(id) : sel.add(id); draw(); } }, r.label)));
    // Désigner la ou les pièces en cause : sans cela, toute la tenue serait pénalisée à tort
    const need = Math.max(0, ...[...sel].map(r => REASONS[r]?.pick || 0));
    if (!need) picks = [];
    if (need === 2) picks = picks.slice(-2);
    fill(which, need ? h('div', { style: { marginTop: '20px' } }, h('div.eyebrow', { style: { marginBottom: '8px' } }, need === 2 ? 'Lesquelles ? Touchez deux pièces' : 'Laquelle ?'),
      h('div.pick-row', its.map(i => h('button.pick' + (picks.includes(i.id) ? '.on' : ''), { type: 'button', 'aria-pressed': String(picks.includes(i.id)), 'aria-label': i.name, onclick: () => { picks = picks.includes(i.id) ? picks.filter(x => x !== i.id) : [...picks, i.id]; draw(); } }, h('img', { src: store.photoURL(i), alt: '' }))))) : null);
    save.disabled = need === 2 ? picks.length !== 2 : need === 1 && !picks.length;
  };
  draw();
  openSheet({ title, content: (b, close) => {
    save.onclick = async () => {
      await giveFeedback(outfit, v, [...sel], picks); close();
      toast(sel.has('accord') ? 'Noté : ces deux pièces ne seront plus proposées ensemble' : sel.has('piece') ? 'Noté : cette pièce sera proposée moins souvent' : 'Noté : cette tenue ne reviendra pas'); done?.(true);
    };
    b.append(h('p.small.muted', 'Vos réponses ajustent les prochaines propositions. Vous pouvez les revoir dans le passeport stylistique.'), wrap, which, save);
  } });
}
/** Après avoir porté une tenue. */
function wornSheet(outfit, done) {
  openSheet({ title: 'Comment était cette tenue ?', content: (b, close) => b.append(
    h('p.small.muted', 'Facultatif. Votre avis compte plus que les règles.'),
    h('div.stack',
      h('button.btn.block', { type: 'button', onclick: async () => { await giveFeedback(outfit, 1); close(); toast('Noté : à refaire'); done?.(); } }, icon('up'), 'Très bien, à refaire'),
      h('button.btn.block.secondary', { type: 'button', onclick: () => { close(); feedbackSheet(outfit, { done }); } }, icon('down'), 'Pas convaincu'),
      h('button.btn.block.ghost', { type: 'button', onclick: () => close() }, 'Plus tard'))) });
}

/** Avis du styliste : ce qui va, ce qui ne va pas, quoi changer. */
export function daBox(c) {
  if (!c || (!c.works?.length && !c.fix?.length && !c.better?.length)) return null;
  const line = (mark, t) => h('li', h('span.da-mark', mark), h('span', t));
  return h('div.da',
    h('div.row', h('span.grow.da-title', 'Ce que j’en pense'), h('span.da-verdict', c.verdict)),
    h('ul', ...(c.works || []).map(t => line('+', t)), ...(c.fix || []).map(t => line('−', t)), ...(c.better || []).map(t => line('→', t))));
}

/** Carte look complète avec actions. `outfit` peut être généré (non enregistré) ou enregistré. */
export function lookCard(outfit, { onChange, onRefuse, compact = false, bare = false, stage = false, extraActions = [] } = {}) {
  let saved = outfit.id ? store.getOutfit(outfit.id) : store.findOutfitByItems(outfit.itemIds);
  const card = h('article.card.look');
  const render = () => {
    saved = saved ? store.getOutfit(saved.id) : null;
    const o = saved || outfit;
    const missing = outfit.itemIds.length !== orderedPieces(outfit).length;
    const fb = feedbackFor(o.itemIds), view = { ...o, ctx: o.ctx || outfit.ctx };
    const act = (label, onclick, on) => h('button.act' + (on ? '.on' : ''), { type: 'button', 'aria-label': label, 'aria-pressed': on == null ? null : String(!!on), onclick }, label);
    const board = stage ? spread(o, { title: null, ground: chosenGround(o) || '#FFFFFF', fixed: true }) : lookBoard(o);
    fill(card,
      board,
      h('div.look-head',
        h('div.grow', bare ? null : h('h3', o.name || 'Look'),
          compact ? h('div.small.muted', [STYLE[o.style]?.label, `${o.itemIds.length} pièces`].filter(Boolean).join(', ')) : null),
        backdropPicker(o, board)),
      !compact && o.explanation?.length ? h('ul.plain.why', o.explanation.slice(0, 2).map(t => h('li', t))) : null,
      missing ? h('p.small.muted', 'Certaines pièces ont été supprimées du dressing.') : null,
      h('div.look-do',
        h('button.btn', { type: 'button', onclick: wear }, 'Porter aujourd’hui'),
        h('button.btn.secondary', { type: 'button', 'aria-label': 'Pourquoi cette tenue', onclick: () => analysisSheet(view) }, 'Pourquoi ?')),
      h('div.acts',
        act('Favori', fav, !!saved?.favorite),
        act('J’aime', () => rate(1), fb?.v === 1),
        act('Pas pour moi', () => rate(-1), fb?.v === -1),
        act('Planifier', plan),
        act('Plus', more)),
      stage ? h('div.credits', orderedPieces(o).map(({ it }) => h('button', { type: 'button', onclick: () => (location.hash = `#/dressing/${it.id}`) }, h('b', it.name), h('span', it.brand && !it.name.toLowerCase().includes(it.brand.toLowerCase()) ? it.brand : CAT[it.category].one)))) : null,
    );
  };
  async function rate(v) {
    const o = saved || outfit;
    if (feedbackFor(o.itemIds)?.v === v) { await giveFeedback(o, 0); toast('Avis retiré'); render(); return; }
    if (v > 0) { await giveFeedback(o, 1); toast('Noté : vous aimez'); render(); } else feedbackSheet(o, { done: () => { render(); onRefuse?.(); } });
  }
  function more() {
    const o = saved || outfit;
    openSheet({ title: o.name || 'Look', content: (b, close) => {
      const li = (ic, label, hint, fn) => h('button.li', { type: 'button', onclick: () => { close(); fn(); } }, icon(ic), h('span.grow', h('div', label), hint ? h('div.tiny.muted', hint) : null), h('span.chev', '›'));
      b.append(h('div.list',
        li('lock', 'Verrouiller et remplacer des pièces', 'Garder ce qui vous plaît, changer le reste', async () => (await import('./views/composer.js')).openComposer({ ...o, ctx: o.ctx || outfit.ctx })),
        li('layers', 'Ouvrir dans le studio', 'Déplacer et redimensionner les pièces', async () => (await import('./views/studio.js')).openStudio(o)),
        !saved ? li('check', 'Enregistrer ce look', null, save) : null,
        ...extraActions.map(a => li(a.icon || 'edit', a.label, null, () => a.onclick(saved || outfit, render)))));
    } });
  }
  const ensureSaved = async (patch = {}) => {
    if (!saved) {
      saved = await store.saveOutfit({ name: outfit.name, itemIds: outfit.itemIds, roles: outfit.roles, style: outfit.style, occasion: outfit.occasion, ctx: outfit.ctx, layout: outfit.layout, explanation: outfit.explanation, source: outfit.source || 'local', ...patch });
    } else if (Object.keys(patch).length) saved = await store.saveOutfit({ ...saved, ...patch });
    return saved;
  };
  async function fav() {
    if (!saved) { await ensureSaved({ favorite: true }); toast('Ajouté aux favoris'); }
    else { saved = await store.toggleFavorite(saved); toast(saved.favorite ? 'Ajouté aux favoris' : 'Retiré des favoris'); }
    render(); onChange?.();
  }
  async function save() { await ensureSaved(); toast('Look enregistré'); render(); onChange?.(); }
  async function plan() {
    const date = await pickDate();
    if (!date) return;
    const s = await ensureSaved();
    await store.planDay(date, { itemIds: s.itemIds, outfitId: s.id });
    toast(`Prévu pour ${fmtDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}`);
    render(); onChange?.();
  }
  async function wear() {
    const s = await ensureSaved();
    const today = isoDate();
    await store.planDay(today, { itemIds: s.itemIds, outfitId: s.id });
    await store.setWorn(today, true);
    toast('Noté comme porté aujourd’hui');
    render(); onChange?.();
    if (!feedbackFor(s.itemIds)) wornSheet(s, render);
  }
  render();
  card.wear = wear;
  return card;
}

/** Sélecteur de date simple (14 prochains jours + date libre). */
export function pickDate() {
  return new Promise(resolve => {
    let done = false;
    const days = Array.from({ length: 14 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return isoDate(d); });
    const input = h('input.input', { type: 'date', value: days[0] });
    const close = openSheet({
      title: 'Planifier ce look', onClose: () => { if (!done) resolve(null); },
      content: h('div',
        h('div.chips.wrap', { style: { marginBottom: '16px' } }, days.map((d, i) => {
          const e = store.dayEntry(d);
          return h('button.chip', { type: 'button', onclick: () => { done = true; close(); resolve(d); } },
            i === 0 ? 'Aujourd’hui' : i === 1 ? 'Demain' : fmtDate(d, { weekday: 'short', day: 'numeric' }), e ? ' •' : '');
        })),
        h('label.field', h('span', 'Autre date'), input),
        h('button.btn.block', { type: 'button', onclick: () => { if (!input.value) return; done = true; close(); resolve(input.value); } }, 'Choisir cette date'),
        h('p.tiny.muted', { style: { marginTop: '10px' } }, 'Un point (•) indique qu’une tenue est déjà prévue ce jour-là ; elle sera remplacée.'),
      ),
    });
  });
}

export function weatherIcon(name) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.innerHTML = WEATHER_ICONS[name] || WEATHER_ICONS.cloud;
  return h('div.wicon', s);
}

export function colorDot(id) {
  return h('span.dot', { style: { background: COLOR[id]?.hex || '#ccc' } });
}

export function emptyState(title, text, action) {
  return h('div.empty', h('h2', title), h('p', text), action || null);
}

export { iconBtn };

/** Choix d'une pièce du dressing : recherche + catégories. Renvoie la pièce ou null. */
export function pickItem({ title = 'Choisir une pièce', filter = () => true, hint } = {}) {
  return new Promise(resolve => {
    let done = false, cat = '', text = '';
    const plainText = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const list = store.items().filter(i => i.resale?.status !== 'vendu' && filter(i)), cats = [...new Set(list.map(i => i.category))];
    const grid = h('div.grid'), chips = h('div.chips', { style: { margin: '12px calc(-1 * var(--gutter)) 14px' } });
    const draw = () => {
      fill(chips, h('button.chip' + (cat ? '' : '.on'), { type: 'button', onclick: () => { cat = ''; draw(); } }, 'Tout'), cats.map(c => h('button.chip' + (cat === c ? '.on' : ''), { type: 'button', onclick: () => { cat = c; draw(); } }, CAT[c].label)));
      const words = plainText(text).split(/\s+/).filter(Boolean);
      const res = list.filter(i => (!cat || i.category === cat) && words.every(w => plainText([i.name, i.brand, i.material, ...(i.colors || []).map(c => COLOR[c]?.label)].join(' ')).includes(w)));
      fill(grid, res.length ? res.map(i => itemCard(i, { onclick: () => { done = true; close(); resolve(i); } })) : h('p.muted', { style: { gridColumn: '1 / -1' } }, 'Aucune pièce ne correspond.'));
    };
    const close = openSheet({ title, onClose: () => { if (!done) resolve(null); }, content: h('div', hint ? h('p.small.muted', hint) : null,
      h('div.search', icon('search'), h('input.input', { type: 'search', placeholder: 'Rechercher', 'aria-label': 'Rechercher une pièce', oninput: (e) => { text = e.target.value; draw(); } })), chips, grid) });
    draw();
  });
}
