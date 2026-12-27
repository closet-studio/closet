// VALISE : une capsule compacte, une tenue par jour, selon la météo réelle de la destination quand elle est prévisible.
import { h, add, icon, iconBtn, toast, openSheet, confirmSheet, fill, fmtDate, isoDate } from '../ui.js';
import * as store from '../store.js';
import { STYLES, STYLE, CAT } from '../data/catalog.js';
import { searchCity, tripForecast } from '../weather.js';
import { packSuitcase } from '../insights.js';
import { miniLook, lookCard } from '../components.js';

const addDays = (iso, n) => { const x = new Date(iso + 'T12:00:00'); x.setDate(x.getDate() + n); return isoDate(x); };
const f = { place: null, start: null, n: 4, styles: null, temp: 18, shoes: 2 };
const trips = () => store.settings().trips || [];

/** Contenu enregistré d'une valise. */
const content = (r) => ({ itemIds: r.items.map(i => i.id), under: r.under, missingUnder: r.missingUnder,
  looks: r.looks.map(l => ({ date: l.date, temp: l.temp, rain: l.rain, known: l.known, style: l.style, name: l.name || '', itemIds: l.itemIds, roles: l.roles || {}, ctx: l.ctx || null, explanation: l.explanation || [], missing: !!l.missing })) });

export async function render(el, params, { setTopbar }) {
  if (params[1]) return trip(el, params[1], setTopbar);
  setTopbar({ title: 'Valise', back: '#/atelier' });
  f.start ||= addDays(isoDate(), 7); f.styles ||= [store.settings().favoriteStyles?.[0] || 'casual-chic'];
  const box = h('div'); el.append(box);
  const draw = () => {
    const step = (key, min, max, label, unit) => h('div.row', { style: { padding: '8px 0' } }, h('span.grow', label), h('div.stepper',
      h('button.icon-btn', { type: 'button', 'aria-label': `Moins de ${unit}`, onclick: () => { f[key] = Math.max(min, f[key] - 1); draw(); } }, h('span', { style: { fontSize: '20px' } }, '−')), h('b', f[key]), h('button.icon-btn', { type: 'button', 'aria-label': `Plus de ${unit}`, onclick: () => { f[key] = Math.min(max, f[key] + 1); draw(); } }, icon('plus'))));
    fill(box,
      h('div.list', h('button.li', { type: 'button', onclick: city }, icon('pin'), h('span.grow', f.place ? f.place.name : 'Destination'), h('span.small.muted', f.place ? f.place.detail : 'Facultatif'), h('span.chev', '›'))),
      h('label.field', { style: { marginTop: '16px' } }, h('span', 'Premier jour'), h('input.input', { type: 'date', value: f.start, onchange: (e) => { if (e.target.value) f.start = e.target.value; } })),
      step('n', 1, 14, 'Nombre de jours', 'jours'), step('shoes', 1, 4, 'Paires de chaussures au maximum', 'paires'),
      h('div.field', { style: { marginTop: '12px' } }, h('span', 'Au programme'), h('div.chips.wrap', STYLES.map(s => h('button.chip' + (f.styles.includes(s.id) ? '.on' : ''), { type: 'button', 'aria-pressed': String(f.styles.includes(s.id)), onclick: () => { f.styles = f.styles.includes(s.id) ? f.styles.filter(x => x !== s.id) : [...f.styles, s.id]; draw(); } }, s.label)))),
      h('div.field', h('div.row', h('span.grow.eyebrow', 'Température si la météo n’est pas connue'), h('span.small', { id: 'tv' }, `${f.temp} °C`)), h('input.range', { type: 'range', min: -5, max: 38, value: f.temp, 'aria-label': 'Température', oninput: (e) => { f.temp = +e.target.value; box.querySelector('#tv').textContent = `${f.temp} °C`; } })),
      h('button.btn.block', { type: 'button', onclick: build }, icon('suitcase'), 'Préparer la valise'),
      trips().length ? h('section.section', h('div.section-head', h('h2.h2', 'Mes valises')), h('div.list', trips().map(t => h('button.li', { type: 'button', onclick: () => (location.hash = `#/atelier/valise/${t.id}`) }, h('span.grow', h('div', t.name), h('div.tiny.muted', `${fmtDate(t.start, { day: 'numeric', month: 'long' })}, ${t.looks.length} jour${t.looks.length > 1 ? 's' : ''}, ${t.itemIds.length} pièces`)), h('span.chev', '›'))))) : null);
  };
  function city() {
    const input = h('input.input', { type: 'search', placeholder: 'Ville', 'aria-label': 'Ville de destination' }), res = h('div.list', { style: { marginTop: '12px' } }); let t;
    openSheet({ title: 'Destination', content: (b, close) => {
      input.addEventListener('input', () => { clearTimeout(t); const q = input.value.trim(); if (q.length < 2) { fill(res); return; } t = setTimeout(async () => {
        try { const l = await searchCity(q); fill(res, l.length ? l.map(r => h('button.li', { type: 'button', onclick: () => { f.place = r; close(); draw(); } }, h('span.grow', h('div', r.name), h('div.tiny.muted', r.detail)))) : h('div.li.muted', 'Aucun résultat')); }
        catch (e) { fill(res, h('div.li.muted', navigator.onLine ? e.message : 'Hors connexion : indiquez la température à la main.')); }
      }, 300); });
      fill(b, input, res, f.place ? h('button.btn.block.ghost', { type: 'button', style: { marginTop: '14px' }, onclick: () => { f.place = null; close(); draw(); } }, 'Sans destination') : null);
      setTimeout(() => input.focus(), 250);
    } });
  }
  async function build() {
    if (!f.styles.length) { toast('Choisissez au moins un style au programme'); return; }
    toast('Composition de la valise…', 8000);
    let fc = {}, note = '';
    if (f.place) { try { fc = await tripForecast(f.place, f.start, f.n); } catch (e) { note = navigator.onLine ? e.message : 'Hors connexion.'; } }
    const plan = Array.from({ length: f.n }, (_, i) => { const date = addDays(f.start, i), w = fc[date]; return { date, temp: w ? w.temp : f.temp, rain: w ? w.rain : false, known: !!w, style: f.styles[i % f.styles.length] }; });
    const r = packSuitcase(plan, { maxShoes: f.shoes }), ok = r.looks.filter(l => !l.missing);
    if (!ok.length) { toast('Aucune tenue possible avec ces critères. Changez de style ou de température.', 4500); return; }
    const t = { id: `v${Date.now()}`, name: f.place ? f.place.name : `Voyage du ${fmtDate(f.start, { day: 'numeric', month: 'long' })}`, start: f.start, shoes: f.shoes, note, packed: [], ...content(r) };
    await store.saveSettings({ trips: [t, ...trips()].slice(0, 20) });
    toast('Valise prête'); location.hash = `#/atelier/valise/${t.id}`;
  }
  draw();
}

function trip(el, id, setTopbar) {
  const t = trips().find(x => x.id === id);
  if (!t) { setTopbar({ title: 'Valise', back: '#/atelier/valise' }); el.append(h('p.muted', 'Cette valise n’existe plus.')); return; }
  setTopbar({ title: t.name, back: '#/atelier/valise', actions: [iconBtn('trash', 'Supprimer la valise', async () => { if (await confirmSheet({ title: 'Supprimer cette valise ?', message: 'Vos vêtements et vos looks ne sont pas touchés.', confirm: 'Supprimer', danger: true })) { await store.saveSettings({ trips: trips().filter(x => x.id !== id) }); location.hash = '#/atelier/valise'; } })] });
  const its = t.itemIds.map(store.getItem).filter(Boolean), known = t.looks.filter(l => l.known).length, ok = t.looks.filter(l => !l.missing);
  const count = h('span.small.muted');
  const upd = () => { count.textContent = `${t.packed.length} / ${its.length} prêtes`; };
  upd();
  // T-shirts à porter dessous : une seule ligne, on les compte au lieu de les lister
  const under = its.filter(i => t.under?.includes(i.id));
  const listed = its.filter(i => !t.under?.includes(i.id)), at = listed.findLastIndex(i => ['outer', 'top'].includes(CAT[i.category].slot));
  listed.splice(at + 1, 0, 'under');
  const underLine = () => (under.length ? h('label.checkline',
    h('input', { type: 'checkbox', checked: under.every(i => t.packed.includes(i.id)), onchange: async (e) => { const ids = under.map(i => i.id); t.packed = e.target.checked ? [...new Set([...t.packed, ...ids])] : t.packed.filter(x => !ids.includes(x)); upd(); await store.saveSettings({ trips: trips().map(x => (x.id === id ? { ...t } : x)) }); } }),
    h('img', { src: store.photoURL(under[0]), alt: '' }), h('span.grow', h('div.small', `${under.length} t-shirt${under.length > 1 ? 's unis' : ' uni'}`), h('div.tiny.muted', 'À porter sous les pulls, un propre par jour'))) : null);
  add(el,
    h('p.muted', `${its.length} pièces pour ${ok.length} tenue${ok.length > 1 ? 's' : ''}. ${known === t.looks.length ? 'Météo réelle de la destination.' : known ? `Météo réelle sur ${known} jour${known > 1 ? 's' : ''}, température indiquée pour les autres (prévisions limitées à 16 jours).` : 'Selon la température que vous avez indiquée.'}${t.note ? ` ${t.note}` : ''}`),
    h('section.section', { style: { marginTop: '20px' } }, h('div.section-head', h('h2.h2', 'Une tenue par jour')), h('div.hscroll', t.looks.map(l => h('div', { style: { width: '168px' } },
      l.missing ? h('div.board', h('p.small.muted', { style: { padding: '40% 14px 0', textAlign: 'center' } }, `Aucune tenue ${STYLE[l.style].label.toLowerCase()} possible à ${Math.round(l.temp)} °C.`)) : miniLook(l, () => openSheet({ title: fmtDate(l.date), content: lookCard(l) })),
      h('div.small', { style: { marginTop: '8px' } }, fmtDate(l.date, { weekday: 'long', day: 'numeric' })), h('div.tiny.muted', `${STYLE[l.style].label}, ${Math.round(l.temp)} °C${l.rain ? ', pluie' : ''}`))))),
    h('section.section', h('div.section-head', h('h2.h2', 'À mettre dans la valise'), count), listed.map(i => (i === 'under' ? underLine() : h('label.checkline',
      h('input', { type: 'checkbox', checked: t.packed.includes(i.id), onchange: async (e) => { t.packed = e.target.checked ? [...new Set([...t.packed, i.id])] : t.packed.filter(x => x !== i.id); upd(); await store.saveSettings({ trips: trips().map(x => (x.id === id ? { ...t } : x)) }); } }),
      h('img', { src: store.photoURL(i), alt: '' }), h('span.grow', h('div.small', i.name), h('div.tiny.muted', ((n) => `${CAT[i.category].one}, ${n} jour${n > 1 ? 's' : ''}`)(ok.filter(l => l.itemIds.includes(i.id)).length))))))),
    t.missingUnder > 0 ? h('p.small', { style: { marginTop: '12px' } }, `Il manque ${t.missingUnder} t-shirt${t.missingUnder > 1 ? 's unis' : ' uni'} dans votre dressing pour en changer chaque jour sous les pulls.`) : null,
    h('p.tiny.muted', { style: { marginTop: '12px' } }, 'Sous-vêtements, chaussettes et trousse de toilette ne sont pas dans votre dressing : pensez-y.'),
    h('button.btn.block.secondary', { type: 'button', style: { marginTop: '14px' }, onclick: async () => {
      if (t.packed.length && !(await confirmSheet({ title: 'Recomposer cette valise ?', message: 'Les tenues changent et les cases cochées sont remises à zéro.', confirm: 'Recomposer' }))) return;
      const worn = new Set(ok.flatMap(l => l.itemIds).filter(id => CAT[store.getItem(id)?.category]?.slot === 'shoes')).size;
      const r = packSuitcase(t.looks.map(({ date, temp, rain, known, style }) => ({ date, temp, rain, known, style })), { maxShoes: t.shoes || Math.max(2, worn) });
      const next = { ...t, packed: [], ...content(r) };
      await store.saveSettings({ trips: trips().map(x => (x.id === id ? next : x)) });
      fill(el); trip(el, id, setTopbar); window.scrollTo({ top: 0 }); toast('Valise recomposée');
    } }, icon('refresh'), 'Recomposer la valise'),
    h('button.btn.block', { type: 'button', style: { marginTop: '10px' }, onclick: async () => {
      const busy = ok.filter(l => store.dayEntry(l.date));
      if (busy.length && !(await confirmSheet({ title: 'Remplacer les tenues prévues ?', message: busy.length > 1 ? `${busy.length} jours ont déjà une tenue dans le calendrier.` : 'Un jour a déjà une tenue dans le calendrier.', confirm: 'Remplacer' }))) return;
      for (const l of ok) { const s = store.findOutfitByItems(l.itemIds) || await store.saveOutfit({ name: `${t.name}, ${fmtDate(l.date, { weekday: 'long' })}`, itemIds: l.itemIds, roles: l.roles, style: l.style, ctx: l.ctx, explanation: l.explanation, source: 'valise' }); await store.planDay(l.date, { itemIds: l.itemIds, outfitId: s.id }); }
      toast('Tenues ajoutées au calendrier'); location.hash = '#/tenues/calendrier';
    } }, icon('calendar'), 'Planifier ces tenues'));
}
