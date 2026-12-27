// CONSEILS MODE : fiches par thème, personnalisées quand le profil le permet.
import { h, toast, fill, icon } from '../ui.js';
import * as store from '../store.js';
import { COLOR } from '../data/catalog.js';
import { FACES, FACE, GROUPS, GUIDES, GUIDE } from '../data/guides.js';
import { NEED } from '../needs.js';
import { profile, paletteFor } from '../personal.js';
import { fitTips } from '../fit.js';
import { cutOf } from './bodyProfile.js';

const rows = (list) => h('div.advice', list.map(([k, v]) => h('div.adv-row', h('div.adv-k', k), h('div.small', v))));

/** Ligne tirée du profil, uniquement si l'information existe. */
export function personalLine(id, p = profile()) {
  const pal = paletteFor(p);
  if (id === 'bijoux' && pal?.metals) return `Pour vous : ${pal.metals.text.charAt(0).toLowerCase()}${pal.metals.text.slice(1)}.`;
  if (id === 'dessous' && pal?.nude) return `Pour vous : ${COLOR[pal.nude].label.toLowerCase()}.`;
  if (['rendez-vous', 'couvrant', 'bureau'].includes(id) && pal) return `Vos couleurs près du visage : ${pal.best.slice(0, 5).map(c => COLOR[c].label.toLowerCase()).join(', ')}.`;
  if (id === 'coupe') return fitTips(p.measures || {}, cutOf(), p.height)[0] || null;
  return null;
}

export function render(el, params, { setTopbar }) {
  const id = params[1];
  const draw = () => { fill(el); if (GUIDE[id]) one(el, GUIDE[id], setTopbar); else list(el, setTopbar); };
  draw();
  return store.subscribe(k => { if (['settings', 'all'].includes(k)) draw(); });
}

function list(el, setTopbar) {
  setTopbar({ title: 'Conseils', back: '#/atelier' });
  el.append(...GROUPS.map(([g, label]) => h('section.section', h('h2.eyebrow', label),
    h('nav.toc', { 'aria-label': label }, GUIDES.filter(x => x.g === g).map(x => h('button', { type: 'button', onclick: () => (location.hash = `#/atelier/conseils/${x.id}`) }, x.title, h('small', x.hint)))))));
}

function one(el, x, setTopbar) {
  setTopbar({ title: x.title, back: '#/atelier/conseils' });
  if (x.id === 'visage') { face(el); return; }
  const mine = personalLine(x.id), needs = store.settings().prefs?.needs || [];
  el.append(h('p.muted', x.hint + '.'));
  if (mine) el.append(h('p', mine));
  el.append(rows([...x.points, ['À éviter', x.avoid]]));
  if (x.need) {
    const on = needs.includes(x.need);
    el.append(h('section.section', h('p.small.muted', on ? 'Le styliste en tient déjà compte dans vos tenues.' : NEED[x.need].hint),
      h('button.btn.block' + (on ? '.secondary' : ''), { type: 'button', onclick: async () => { await store.saveSettings({ prefs: { needs: on ? needs.filter(n => n !== x.need) : [...needs, x.need] } }); toast(on ? 'Retiré de votre profil' : 'Vos prochaines tenues en tiendront compte'); } }, on ? `Ne plus appliquer « ${NEED[x.need].label} »` : `Appliquer à mes tenues : ${NEED[x.need].label.toLowerCase()}`)));
  }
  if (x.ask && store.items().length) el.append(h('section.section', h('button.btn.block', { type: 'button', onclick: () => (location.hash = `#/styliste/${encodeURIComponent(x.ask)}`) }, 'Composer avec mon dressing')));
}

function face(el) {
  const cur = FACE[profile().face], box = h('div');
  el.append(h('p.muted', 'Cheveux tirés, face au miroir : comparez la largeur du front, des pommettes et de la mâchoire, puis la hauteur.'),
    h('div.list', FACES.map(f => h('button.li', { type: 'button', 'aria-pressed': String(cur?.id === f.id), onclick: async () => { await store.saveSettings({ body: { face: f.id } }); } }, h('span.grow', h('div', f.label), h('div.small.muted', f.hint)), cur?.id === f.id ? icon('check') : null))), box);
  if (cur) box.append(h('section.section', h('div.section-head', h('h2.h2', `Visage ${cur.label.toLowerCase()}`)), rows([['Lunettes', cur.glasses], ['Encolures', cur.collar], ['Bijoux', cur.jewel], ['Chapeaux', cur.hat]]),
    h('p.tiny.muted', { style: { marginTop: '14px' } }, 'Ce sont des repères d’équilibre. Une monture que vous aimez et qui tient bien passe avant.')));
}
