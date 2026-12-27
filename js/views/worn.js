// JOURNAL : tenues réellement portées, avec vos avis.
import { h, icon, openSheet, fill, fmtDate, cap } from '../ui.js';
import * as store from '../store.js';
import { miniLook, lookCard, emptyState } from '../components.js';
import { feedbackFor, REASONS } from '../taste.js';

export async function render(el, _p, { setTopbar }) {
  setTopbar({ title: 'Portées', back: '#/atelier' });
  const draw = () => {
    const hist = store.wornHistory().filter(e => e.itemIds.some(store.getItem));
    if (!hist.length) { fill(el, emptyState('Le journal commence avec votre prochaine tenue.', 'Touchez « Porter aujourd’hui » sur une tenue, ou notez un jour passé dans le calendrier.', h('button.btn', { type: 'button', onclick: () => (location.hash = '#/tenues/calendrier') }, icon('calendar'), 'Ouvrir le calendrier'))); return; }
    const months = new Map(); hist.forEach(e => { const k = e.date.slice(0, 7); months.set(k, [...(months.get(k) || []), e]); });
    fill(el, [...months].map(([k, list]) => h('section.section', h('div.section-head', h('h2.h2', cap(fmtDate(`${k}-01`, { month: 'long', year: 'numeric' }))), h('span.small.muted', `${list.length} tenue${list.length > 1 ? 's' : ''}`)),
      h('div.look-tiles', list.map(e => {
        const o = (e.outfitId && store.getOutfit(e.outfitId)) || { itemIds: e.itemIds, name: 'Tenue portée' }, look = { ...o, itemIds: e.itemIds }, fb = feedbackFor(e.itemIds);
        return h('div.look-tile', miniLook(look, () => openSheet({ title: cap(fmtDate(e.date)), content: lookCard(look, { onChange: draw }) })), h('div.h3', cap(fmtDate(e.date, { weekday: 'long', day: 'numeric' }))),
          h('div.tiny.muted', fb ? (fb.v > 0 ? 'Vous avez aimé' : `Pas convaincu${fb.reasons.length ? ` : ${fb.reasons.map(r => REASONS[r]?.label.toLowerCase()).filter(Boolean).join(', ')}` : ''}`) : 'Sans avis'));
      })))));
  };
  draw();
  return store.subscribe(k => { if (['calendar', 'items', 'all'].includes(k)) draw(); });
}
