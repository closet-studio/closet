// TENUES : générateur de looks, mes looks, favoris (avec comparaison) et calendrier vestimentaire.
import { h, add, icon, toast, openSheet, pickSheet, confirmSheet, fmtDate, isoDate, cap, fill } from '../ui.js';
import * as store from '../store.js';
import { STYLES, STYLE, OCCASIONS, OCCASION, SEASONS, SEASON, FORMALITY_LABEL, CAT, COLOR, CATEGORIES, SLOT_LABEL, currentSeason } from '../data/catalog.js';
import { generateOutfits } from '../stylist.js';
import { replaceHash, rerender, goBack } from '../app.js';
import { spread } from '../compose.js';
import { outfitName } from '../words.js';
import { MOMENTS } from './today.js';
import { getWeather } from '../weather.js';
import { paletteAnalysis } from '../colors.js';
import { lookCard, lookBoard, miniLook, outfitScore, analysisSheet, itemCard, emptyState, orderedPieces, chosenGround, word, daBox } from '../components.js';
import { critique } from '../artdirector.js';

const TABS = [['looks', 'Lookbook'], ['generer', 'Composer'], ['favoris', 'Favoris'], ['calendrier', 'Calendrier']];
const gen = { style: null, occasion: '', season: null, useWeather: true, temp: 18, formality: null, results: [], shown: [] };
let calMonth = null;
let calSelected = null;

export async function render(el, params, { setTopbar }) {
  const tab = params[0] === 'numero' || TABS.some(t => t[0] === params[0]) ? params[0] : 'looks';
  // Un look ouvert est une vraie page : le retour ramène à l'endroit exact du lookbook
  if (tab === 'numero') return pastPage(el, params, setTopbar);
  if (params[1] && ['looks', 'favoris'].includes(tab)) return lookPage(el, params[1], tab, setTopbar);
  const n = store.outfits().length;
  setTopbar({ eyebrow: n ? `${n} look${n > 1 ? 's' : ''}` : '', title: 'Tenues', actions: [h('button.link', { type: 'button', 'aria-label': 'Créer un look à la main', onclick: () => builder() }, 'Créer')] });
  el.append(h('nav.rail', { 'aria-label': 'Tenues' }, TABS.map(([id, label]) =>
    h('button' + (id === tab ? '.on' : ''), { type: 'button', 'aria-current': id === tab ? 'page' : null, onclick: () => { if (id !== tab) location.hash = `#/tenues/${id}`; } }, label)), h('button', { type: 'button', onclick: () => (location.hash = '#/atelier') }, 'Outils')));
  const body = h('div');
  el.append(body);
  if (!store.items().length) {
    body.append(emptyState('Vos tenues commencent par vos vêtements.', 'Ajoutez un haut, un bas et des chaussures : les premières tenues se composent aussitôt.',
      h('button.btn', { type: 'button', onclick: () => (location.hash = '#/dressing/ajouter') }, 'Ajouter un vêtement')));
    return;
  }
  const views = { generer: generator, looks, favoris: favorites, calendrier: calendarView };
  const draw = () => { fill(body); views[tab](body); };
  draw();
  if (tab !== 'generer') return store.subscribe(k => { if (['outfits', 'calendar', 'items', 'all'].includes(k)) draw(); });
}

/* =========================== Générateur =========================== */
function generator(el) {
  if (!gen.style) gen.style = store.settings().favoriteStyles?.[0] || 'casual-chic';
  if (!gen.season) gen.season = currentSeason();
  const results = h('div', { style: { marginTop: '40px', scrollMarginTop: '110px' } });
  const tempLabel = h('span.small');
  const weatherNote = h('p.tiny.muted', { style: { margin: '4px 0 0' } });
  let weather = null;

  // La demande s'écrit comme une phrase : chaque mot souligné se change
  const FOR = { '': 'tous les jours', quotidien: 'le quotidien', travail: 'le travail', 'rdv-pro': 'un rendez-vous professionnel', diner: 'un dîner', soiree: 'une soirée', mariage: 'un mariage', weekend: 'le week-end', voyage: 'un voyage', vacances: 'les vacances', sport: 'le sport', rando: 'une randonnée' };
  const say = h('p.say');
  const drawSay = () => {
    fill(say, 'Une tenue ', word(STYLE[gen.style].label.toLowerCase(), 'Style', async () => { const v = await pickSheet('Quel style ?', STYLES.map(s => ({ value: s.id, label: s.label }))); if (v) { gen.style = v; drawSay(); } }),
      ' pour ', word(FOR[gen.occasion] || OCCASION[gen.occasion].label.toLowerCase(), 'Occasion', async () => { const v = await pickSheet('Pour quelle occasion ?', [{ value: 'tout', label: 'Toutes occasions' }, ...OCCASIONS.map(o => ({ value: o.id, label: o.label }))]); if (v) { gen.occasion = v === 'tout' ? '' : v; drawSay(); } }),
      gen.season === 'printemps' ? ', au ' : ', en ', word(SEASON[gen.season].label.toLowerCase(), 'Saison', async () => { const v = await pickSheet('Quelle saison ?', SEASONS.map(s => ({ value: s.id, label: s.label }))); if (v) { gen.season = v; drawSay(); } }), '.');
  };
  drawSay();

  const tempRange = h('input.range', { type: 'range', min: -5, max: 38, step: 1, value: gen.temp, disabled: gen.useWeather, oninput: (e) => { gen.temp = +e.target.value; tempLabel.textContent = `${gen.temp}°C`; } });
  const useW = h('input', { type: 'checkbox', checked: gen.useWeather, onchange: (e) => { gen.useWeather = e.target.checked; tempRange.disabled = gen.useWeather; syncTemp(); } });
  const syncTemp = () => {
    if (gen.useWeather && weather) { gen.temp = Math.round(weather.feels); tempRange.value = gen.temp; weatherNote.textContent = `Météo de ${weather.place} : ${weather.label.toLowerCase()}, ${Math.round(weather.feels)}°C ressentis${weather.rainSoon ? ', pluie probable' : ''}.`; }
    else if (gen.useWeather) weatherNote.textContent = store.settings().location ? 'Météo indisponible : la saison choisie sert de repère.' : 'Aucune ville configurée : la saison choisie sert de repère.';
    else weatherNote.textContent = '';
    tempLabel.textContent = gen.useWeather && !weather ? 'Selon la saison' : `${gen.temp}°C`;
  };
  getWeather().then(w => { weather = w; syncTemp(); }).catch(() => syncTemp());
  syncTemp();

  const piecesSeg = h('div.seg');
  const drawPieces = () => fill(piecesSeg, ...[[null, 'Auto'], [3, '3'], [4, '4'], [5, '5'], [6, '6'], [7, '7']].map(([n, label]) =>
    h('button' + ((gen.pieces || null) === n ? '.on' : ''), { type: 'button', 'aria-label': n ? `${n} pièces` : 'Nombre de pièces automatique', onclick: () => { gen.pieces = n; drawPieces(); } }, label)));
  drawPieces();

  const formLabel = h('span.small', gen.formality ? FORMALITY_LABEL[gen.formality] : 'Automatique');
  const formRange = h('input.range', { type: 'range', min: 0, max: 5, step: 1, value: gen.formality || 0, oninput: (e) => { gen.formality = +e.target.value || null; formLabel.textContent = gen.formality ? FORMALITY_LABEL[gen.formality] : 'Automatique'; } });

  const run = (more = false) => {
    if (!more) gen.shown = [];
    const temp = gen.useWeather ? weather?.feels ?? null : gen.temp; // sans météo, la saison choisie sert de repère
    const { outfits } = generateOutfits({
      style: gen.style, occasion: gen.occasion || null, season: gen.season, temp, rain: gen.useWeather && weather?.rainSoon,
      formality: gen.formality, pieces: gen.pieces || null, count: 3, exclude: gen.shown, seed: Date.now(),
    });
    gen.results = outfits;
    gen.shown.push(...outfits.map(o => o.key));
    drawResults();
  };
  const drawResults = () => {
    if (!gen.results.length) { fill(results, emptyState('Pas de tenue juste avec ces critères.', 'Essayez un autre style, une autre occasion, ou un autre nombre de pièces.')); return; }
    fill(results, gen.results.map((o, i) => h('div', { style: { marginTop: i ? '72px' : 0 } }, lookCard(o))),
      h('button.btn.block.secondary', { type: 'button', style: { marginTop: '48px' }, onclick: () => { run(true); results.scrollIntoView({ block: 'start', behavior: 'smooth' }); } }, 'Trois autres'));
  };

  el.append(say,
    h('button.btn.block', { type: 'button', onclick: () => { run(false); results.scrollIntoView({ block: 'start', behavior: 'smooth' }); } }, 'Composer trois tenues'),
    h('details.more-fields', { style: { marginTop: '10px' }, open: !!(gen.pieces || gen.formality || !gen.useWeather) }, h('summary', 'Préciser'),
      h('div.field', h('span.eyebrow', 'Nombre de pièces, accessoires compris'), piecesSeg),
      h('div.field', h('div.row', h('span.grow.eyebrow', 'Tenue plus ou moins habillée'), formLabel), formRange),
      h('div.field',
        h('label.row', { style: { minHeight: '48px' } }, h('span.grow', 'Suivre la météo du jour'), h('span.switch', useW, h('span'))),
        weatherNote,
        h('div.row', { style: { marginTop: '10px' } }, h('span.grow.eyebrow', 'Température'), tempLabel),
        tempRange)),
    results,
  );
  if (gen.results.length) drawResults();
}

/* =========================== Lookbook =========================== */
const noteOf = (o) => [STYLE[o.style]?.label, `${o.itemIds.filter(id => store.getItem(id)).length} pièces`].filter(Boolean).join(', ');
/** Une page pleine, puis deux côte à côte : le rythme d'un lookbook imprimé. */
function pages(list, open, number) {
  const out = [];
  for (let i = 0; i < list.length;) {
    const full = out.length % 2 === 0 || i === list.length - 1, take = full ? 1 : 2, chunk = list.slice(i, i + take);
    const page = (o, k) => spread(o, { no: full && number ? number(i + k) : null, title: o.name || 'Look', note: noteOf(o), onclick: () => open(o), fixed: !!chosenGround(o), ground: chosenGround(o) || (full || (i + k) % 2 ? '#E4E4E2' : '#FFFFFF') });
    out.push(full ? page(chunk[0], 0) : h('div.duo-looks', chunk.map(page)));
    i += take;
  }
  return out;
}
/** Tenues proposées les jours passés, tenues en mémoire par le styliste. */
const editionOf = (e) => ({ name: outfitName(e.ids.map(store.getItem).filter(Boolean)), itemIds: e.ids, roles: e.roles || {}, style: e.s, occasion: e.m });
function pastIssues() {
  const days = new Map();
  for (const e of store.settings().editions || []) if (e.d < isoDate() && MOMENTS[e.m] && e.ids.every(id => store.getItem(id))) days.set(e.d, [...(days.get(e.d) || []), e]);
  return [...days].sort((a, b) => b[0].localeCompare(a[0]));
}

function looks(el) {
  const list = store.outfits(), past = pastIssues().slice(0, 7);
  if (list.length) el.append(...pages(list, (o) => (location.hash = `#/tenues/looks/${o.id}`), (i) => String(list.length - i)));
  else el.append(emptyState('Votre lookbook est encore blanc.', 'Une tenue portée, planifiée ou mise en favori entre ici d’elle-même.', h('button.btn', { type: 'button', onclick: () => (location.hash = '#/tenues/generer') }, 'Composer une tenue')));
  if (past.length) el.append(h('section.section', h('h2.mode.long', { style: { marginBottom: '10px' } }, 'Déjà parus'), past.map(([d, es]) => h('section', { style: { marginTop: '34px' } },
    h('p.cap', { style: { margin: '0 0 12px', fontWeight: 700 } }, cap(fmtDate(d))),
    h('div.hscroll', es.map(e => h('div', { style: { width: '58vw', maxWidth: '260px' } }, h('div.pastlook', spread(editionOf(e), { title: MOMENTS[e.m], ground: '#E4E4E2', onclick: () => (location.hash = `#/tenues/numero/${d}/${e.m}`) })))))))));
}

/** Un numéro passé, rouvert. */
function pastPage(el, params, setTopbar) {
  const e = (store.settings().editions || []).findLast(x => x.d === params[1] && x.m === params[2] && x.ids.some(id => store.getItem(id)));
  if (!e) { setTopbar({ title: 'Tenues', back: '#/tenues/looks' }); el.append(emptyState('Cette page n’est plus conservée.', 'Le styliste garde environ un mois de propositions.')); return; }
  const o = editionOf(e);
  setTopbar({ eyebrow: `${MOMENTS[e.m]}, ${fmtDate(e.d)}`, bar: o.name, back: '#/tenues/looks' });
  el.append(lookCard(o, { stage: true }));
}

/** Look ouvert en pleine page : la composition, puis les pièces à plat et les actions. */
function lookPage(el, id, tab, setTopbar) {
  const list = tab === 'favoris' ? store.favorites() : store.outfits(), at = list.findIndex(o => o.id === id);
  const draw = () => {
    const o = store.getOutfit(id);
    if (!o) { setTopbar({ title: 'Tenues', back: `#/tenues/${tab}` }); fill(el, emptyState('Ce look n’est plus là.', 'Il a peut-être été supprimé.', h('button.btn', { type: 'button', onclick: () => (location.hash = '#/tenues/looks') }, 'Voir le lookbook'))); return; }
    const next = at >= 0 && list.length > 1 ? list[(at + 1) % list.length] : null;
    setTopbar({ eyebrow: noteOf(o), bar: o.name, back: `#/tenues/${tab}`, actions: next ? [h('button.link', { type: 'button', 'aria-label': `Look suivant : ${next.name}`, onclick: () => { replaceHash(`#/tenues/${tab}/${next.id}`); rerender('next'); } }, 'Suivant', h('span.arrow', { 'aria-hidden': 'true' }, '→'))] : [] });
    fill(el, lookCard(o, { stage: true, extraActions: [{ label: 'Modifier les pièces', onclick: (x) => builder(x) }, ...lookExtras()] }));
  };
  const stamp = () => { const o = store.getOutfit(id); return o ? `${o.name}|${o.itemIds.join()}` : ''; };
  let was = stamp(); draw();
  return store.subscribe(k => { if (k === 'items' || k === 'all' || (k === 'outfits' && stamp() !== was)) { was = stamp(); draw(); } });
}

function lookExtras() {
  return [
    { label: 'Renommer', onclick: async (o, rerender) => {
      const input = h('input.input', { value: o.name, maxlength: 50 });
      openSheet({ title: 'Renommer le look', content: (b, close) => b.append(h('label.field', h('span', 'Nom'), input),
        h('button.btn.block', { type: 'button', onclick: async () => { await store.saveOutfit({ ...o, name: input.value.trim() || o.name }); close(); rerender(); } }, 'Enregistrer')) });
    } },
    { label: 'Supprimer', onclick: async (o) => {
      if (!o.id) return;
      if (await confirmSheet({ title: 'Supprimer ce look ?', message: 'Les vêtements restent dans votre dressing.', confirm: 'Supprimer', danger: true })) { await store.deleteOutfit(o.id); toast('Look supprimé'); if (location.hash.endsWith(o.id)) goBack('#/tenues/looks'); }
    } },
  ];
}

/** Création manuelle d'un look : sélection des pièces par catégorie. */
export function builder(preset = {}) {
  const selected = new Set(preset.itemIds || []);
  const name = h('input.input', { value: preset.name || '', placeholder: 'Ex. Dîner du vendredi', maxlength: 50 });
  const grid = h('div');
  const summary = h('p.small.muted');
  const review = h('div'); // avis du directeur artistique, mis à jour à chaque sélection
  const groups = [
    ['Hauts', ['top']], ['Robes & costumes', ['onepiece', 'suit']], ['Vestes & manteaux', ['outer']],
    ['Bas', ['bottom']], ['Chaussures', ['shoes']], ['Accessoires', ['accessory']],
  ];
  const draw = () => {
    summary.textContent = `${selected.size} pièce${selected.size > 1 ? 's' : ''} sélectionnée${selected.size > 1 ? 's' : ''}`;
    fill(review, selected.size >= 2 ? daBox(critique([...selected].map(id => store.getItem(id)).filter(Boolean), {})) : h('p.tiny.muted', 'Sélectionnez au moins deux pièces : le directeur artistique donnera son avis.'));
    fill(grid, ...groups.map(([label, slots]) => {
      const its = store.items().filter(i => slots.includes(CAT[i.category]?.slot));
      if (!its.length) return null;
      return h('div', { style: { marginBottom: '18px' } }, h('div.eyebrow', { style: { marginBottom: '8px' } }, label),
        h('div.hscroll', its.map(i => itemCard(i, { selected: selected.has(i.id), onclick: () => { selected.has(i.id) ? selected.delete(i.id) : selected.add(i.id); draw(); } }))));
    }));
  };
  draw();
  openSheet({
    title: preset.id ? 'Modifier le look' : 'Créer un look',
    content: (b, close) => b.append(
      h('label.field', h('span', 'Nom du look'), name),
      grid, summary, review,
      h('button.btn.block', { type: 'button', onclick: async () => {
        if (selected.size < 2) { toast('Choisissez au moins deux pièces'); return; }
        const itemIds = [...selected];
        const pal = paletteAnalysis(itemIds.map(id => store.getItem(id)?.colors?.[0]));
        const explanation = [pal.classic.length ? `Accord ${pal.classic[0]}.` : pal.notes[0] ? `Palette : ${pal.notes[0]}.` : 'Composition personnelle.'];
        await store.saveOutfit({ ...preset, name: name.value.trim() || 'Mon look', itemIds, explanation, source: 'manuel' });
        toast('Look enregistré'); close();
        if (!location.hash.startsWith('#/tenues/looks')) location.hash = '#/tenues/looks';
      } }, 'Enregistrer le look'),
    ),
  });
}

/* =========================== Favoris + comparaison =========================== */
function favorites(el) {
  const favs = store.favorites();
  if (!favs.length) { el.append(emptyState('Aucun favori pour l’instant.', 'Touchez « Favori » sous une tenue : elle se range ici, prête à être comparée.', h('button.btn', { type: 'button', onclick: () => (location.hash = '#/tenues/generer') }, 'Composer une tenue'))); return; }
  let picking = false; const picked = new Set(), box = h('div'), bar = h('div');
  const draw = () => {
    fill(bar, favs.length < 2 ? null : picking ? h('div', { style: { marginBottom: '20px' } }, h('p.big', { style: { margin: '0 0 16px' } }, 'Touchez deux ou trois looks.'), h('div.row', h('button.btn.secondary', { type: 'button', onclick: () => { picking = false; picked.clear(); draw(); } }, 'Annuler'), h('button.btn.grow', { type: 'button', disabled: picked.size < 2, onclick: () => compare([...picked].map(id => store.getOutfit(id))) }, 'Comparer')))
      : h('button.text-btn', { type: 'button', style: { marginBottom: '14px' }, onclick: () => { picking = true; draw(); } }, 'Comparer des looks'));
    if (!picking) { fill(box, pages(favs, (o) => (location.hash = `#/tenues/favoris/${o.id}`))); return; }
    fill(box, h('div.look-tiles', favs.map(o => h('div.look-tile.pos-rel', miniLook(o, () => { if (picked.has(o.id)) picked.delete(o.id); else if (picked.size < 3) picked.add(o.id); else toast('Trois looks au maximum'); draw(); }), h('span.check' + (picked.has(o.id) ? '.on' : '')), h('div.h3', o.name)))));
  };
  el.append(bar, box);
  draw();
}

export function compare(list) {
  const S = list.map(o => ({ o, sc: outfitScore(o), worn: store.wornHistory().filter(e => o.itemIds.every(id => e.itemIds.includes(id))).length })).filter(x => x.sc);
  if (S.length < 2) { toast('Ces looks n’ont plus assez de pièces pour être comparés'); return; }
  const row = (label, vals, best = true) => { const nums = vals.filter(v => typeof v === 'number'), m = Math.max(...nums), tie = nums.length < 2 || nums.every(v => v === m); return [h('div.small.muted', { style: { marginTop: '12px' } }, label), h('div.cmp-row', vals.map(v => h('b' + (best && !tie && v === m ? '.win' : ''), v ?? '—')))]; };
  const ids = [...new Set(S.flatMap(x => x.sc.criteria.map(c => c.id)))];
  const ranked = [...S].sort((a, b) => b.sc.total - a.sc.total), gap = ranked[0].sc.total - ranked[1].sc.total;
  const val = (x, id) => x.sc.criteria.find(c => c.id === id);
  const diff = ids.map(id => ({ id, a: val(ranked[0], id), b: val(ranked[1], id) })).filter(d => d.a && d.b).sort((x, y) => (y.a.value - y.b.value) * y.a.weight - (x.a.value - x.b.value) * x.a.weight)[0];
  openSheet({ title: 'Comparaison', content: h('div',
    h('div.cmp-row', { style: { border: 0 } }, S.map(x => h('div', miniLook(x.o, () => analysisSheet(x.o)), h('div.small', { style: { marginTop: '6px' } }, x.o.name)))),
    h('p', gap < 2 ? 'Les deux meilleures se valent : suivez votre envie.' : `« ${ranked[0].o.name} » l’emporte de ${gap} points${diff && diff.a.value > diff.b.value ? `, surtout sur ce critère : ${diff.a.label.toLowerCase()}. ${diff.a.why[0] || ''}` : '.'}`),
    row('Note', S.map(x => x.sc.total)), ids.map(id => row(S.map(x => val(x, id)).find(Boolean).label, S.map(x => val(x, id)?.value))), row('Fois portée', S.map(x => x.worn), false),
    h('p.tiny.muted', { style: { marginTop: '14px' } }, 'Un tiret : critère sans information. Touchez une tenue pour son analyse.')) });
}

/* =========================== Calendrier =========================== */
function calendarView(el) {
  const today = isoDate();
  if (!calMonth) { const d = new Date(); calMonth = new Date(d.getFullYear(), d.getMonth(), 1); }
  if (!calSelected) calSelected = today;
  const y = calMonth.getFullYear(), m = calMonth.getMonth();
  const first = new Date(y, m, 1);
  const offset = (first.getDay() + 6) % 7; // lundi = 0
  const start = new Date(y, m, 1 - offset);
  const days = Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
  const rerender = () => { fill(el); calendarView(el); };

  add(el,
    h('div.cal-head',
      h('button.icon-btn', { type: 'button', 'aria-label': 'Mois précédent', onclick: () => { calMonth = new Date(y, m - 1, 1); rerender(); } }, icon('back')),
      h('h2', { style: { textAlign: 'center' } }, first.toLocaleDateString('fr-FR', { month: 'long' }), first.getFullYear() !== new Date().getFullYear() ? h('span', { style: { display: 'block', fontSize: '15px', letterSpacing: 0 } }, first.getFullYear()) : null),
      h('button.icon-btn', { type: 'button', 'aria-label': 'Mois suivant', style: { transform: 'scaleX(-1)' }, onclick: () => { calMonth = new Date(y, m + 1, 1); rerender(); } }, icon('back'))),
    h('div.cal',
      ['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(d => h('div.dow', d)),
      days.map(d => {
        const iso = isoDate(d);
        const e = store.dayEntry(iso);
        const main = e && orderedPieces({ itemIds: e.itemIds })[0]?.it;
        return h('button.day' + (d.getMonth() !== m ? '.out' : '') + (iso === today ? '.today' : '') + (iso === calSelected ? '.sel' : ''),
          { type: 'button', onclick: () => { calSelected = iso; rerender(); } },
          h('span', d.getDate()),
          main ? h('span.thumbs', { style: { backgroundImage: `url("${store.photoURL(main)}")` } }) : null,
          e ? h('span.mark' + (e.worn ? '.worn' : '')) : null);
      })),
    h('p.small.muted', { style: { marginTop: '14px' } }, 'Point plein : tenue portée. Cercle : tenue prévue.'),
    dayPanel(calSelected, rerender),
    history(),
  );
}

function dayPanel(date, rerender) {
  const e = store.dayEntry(date);
  const isPast = date < isoDate();
  const wrap = h('section.section', h('div.section-head', h('h2.h2', cap(fmtDate(date)))));
  if (e) {
    const o = e.outfitId && store.getOutfit(e.outfitId);
    const look = { ...(o || {}), itemIds: e.itemIds, name: o?.name || outfitName(e.itemIds.map(store.getItem).filter(Boolean)) };
    const repeat = repeatWarning(e.itemIds, date);
    wrap.append(
      h('div.card.look', lookBoard(look), h('h3', look.name), repeat ? h('p.tiny.muted', repeat) : null,
        h('label.row', { style: { marginTop: '10px' } }, h('span.grow', 'Tenue portée'),
          h('span.switch', h('input', { type: 'checkbox', checked: e.worn, onchange: async (ev) => { await store.setWorn(date, ev.target.checked); toast(ev.target.checked ? 'Noté comme porté' : 'Marque retirée'); } }), h('span'))),
        h('div.actions',
          h('button.btn.sm.secondary', { type: 'button', onclick: () => planFor(date) }, 'Changer'),
          h('button.btn.sm.ghost', { type: 'button', onclick: async () => { await store.clearDay(date); toast('Jour libéré'); } }, 'Retirer'))),
    );
  } else {
    wrap.append(h('div.card.pad',
      h('p', isPast ? 'Rien de noté ce jour-là. Vous pouvez enregistrer ce que vous avez porté.' : 'Aucune tenue prévue.'),
      h('button.btn.block', { type: 'button', onclick: () => planFor(date) }, icon('calendar'), isPast ? 'Noter la tenue portée' : 'Planifier une tenue')));
  }
  void rerender;
  return wrap;
}

function repeatWarning(itemIds, date) {
  const days = store.settings().avoidRepeatDays || 10;
  const t = new Date(date + 'T12:00:00').getTime();
  const same = store.wornHistory().find(hh => hh.date !== date && Math.abs(new Date(hh.date + 'T12:00:00').getTime() - t) < days * 864e5
    && itemIds.filter(id => hh.itemIds.includes(id)).length >= Math.min(3, itemIds.length));
  return same ? `Association très proche déjà portée le ${fmtDate(same.date, { day: 'numeric', month: 'long' })}. Pensez à varier.` : '';
}

function planFor(date) {
  openSheet({
    title: `Tenue du ${fmtDate(date, { day: 'numeric', month: 'long' })}`,
    content: (b, close) => {
      const saved = store.outfits();
      const resBox = h('div.stack');
      add(b,
        h('button.btn.block', { type: 'button', onclick: async () => {
          let w = null;
          if (date === isoDate()) w = await getWeather().catch(() => null);
          const { outfits } = generateOutfits({ temp: w?.feels ?? null, rain: w?.rainSoon, count: 3, seed: date + Date.now() });
          fill(resBox, ...outfits.map(o => h('div.stack', lookCard(o, { compact: true }), h('button.btn.block.secondary', { type: 'button', onclick: async () => { await pick(o); } }, 'Choisir cette tenue'))));
        } }, icon('wand'), 'Suggérer des tenues'),
        resBox,
        saved.length ? h('div.section', h('div.eyebrow', { style: { marginBottom: '10px' } }, 'Parmi mes looks'),
          h('div.grid', saved.slice(0, 30).map(o => h('div', miniLook(o, () => pick(o)), h('div.small', { style: { marginTop: '4px' } }, o.name, o.favorite ? ', favori' : ''))))) : null,
      );
      async function pick(o) {
        const s = o.id ? o : await store.saveOutfit({ name: o.name, itemIds: o.itemIds, roles: o.roles, style: o.style, explanation: o.explanation });
        await store.planDay(date, { itemIds: s.itemIds, outfitId: s.id });
        if (date < isoDate()) await store.setWorn(date, true);
        const warn = repeatWarning(s.itemIds, date);
        toast(warn || 'Tenue ajoutée au calendrier', warn ? 4000 : 2400);
        close();
      }
    },
  });
}

function history() {
  const hist = store.wornHistory().slice(0, 12);
  if (!hist.length) return null;
  return h('section.section', h('div.section-head', h('h2.h2', 'Derniers looks portés')),
    h('div.hscroll', hist.map(e => h('div', { style: { width: '130px' } },
      miniLook({ itemIds: e.itemIds }, () => { calSelected = e.date; const d = new Date(e.date + 'T12:00:00'); calMonth = new Date(d.getFullYear(), d.getMonth(), 1); location.hash = '#/tenues/calendrier'; window.dispatchEvent(new HashChangeEvent('hashchange')); }),
      h('div.tiny.muted', { style: { marginTop: '4px' } }, fmtDate(e.date, { weekday: 'short', day: 'numeric', month: 'short' }))))));
}

export { CATEGORIES, SLOT_LABEL, COLOR };
