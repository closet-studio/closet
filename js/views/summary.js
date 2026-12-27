// SOMMAIRE : le bas de l'accueil, mis en page comme les dernières pages d'un magazine.
import { h, fill, isoDate, toast } from '../ui.js';
import * as store from '../store.js';
import { CAT, currentSeason } from '../data/catalog.js';
import { floating } from '../board.js';
import { garment, ratio } from '../compose.js';
import { miniLook } from '../components.js';
import { needsBackup } from '../backup.js';
import { le, de } from '../words.js';
import { EXTRA, MOMENTS } from './today.js';

const go = (to) => () => (location.hash = to);
const slot = (i) => CAT[i.category]?.slot;

/** « Le numéro de Léa, à Lyon. » : le prénom s'écrit dans la phrase, la ville s'y choisit. */
function owner(refresh) {
  const s = store.settings(), line = h('p.som-owner');
  const input = h('input', { type: 'text', value: s.name || '', placeholder: 'votre prénom', 'aria-label': 'Votre prénom', maxlength: 24, autocomplete: 'given-name', enterkeyhint: 'done', spellcheck: 'false' });
  const before = h('span');
  const pen = document.createElement('canvas').getContext('2d');
  const fit = () => { const v = input.value.trim(); before.textContent = /^[aeiouyhàâéèêëîïôûü]/i.test(v) ? 'd’' : 'de '; pen.font = getComputedStyle(input).font; input.style.width = `${Math.ceil(pen.measureText(v || input.placeholder).width - .022 * parseFloat(getComputedStyle(input).fontSize) * (v || input.placeholder).length) + 2}px`; };
  const save = async () => { const v = input.value.trim(); if (v === (store.settings().name || '')) return; await store.saveSettings({ name: v }); fit(); if (v) toast(`Ce magazine est à votre nom, ${v}.`); };
  input.addEventListener('input', fit); input.addEventListener('blur', save); input.addEventListener('change', save);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { save(); input.blur(); } });
  requestAnimationFrame(fit); document.fonts?.ready.then(fit);
  line.append('Le numéro ', h('span.tie', before, input, ','), ' à ', h('button', { type: 'button', onclick: async () => (await import('./profile.js')).locationSheet(refresh) }, s.location ? (s.location.name === 'Ma position' ? 'ma position' : s.location.name) : 'votre ville'), '.');
  return line;
}

/** Pièces à mettre en page : nettes, de saison, absentes des tenues du jour. Le choix change chaque jour. */
async function picks(slots, n, used, min = 420) {
  const season = currentSeason(), day = Math.floor(Date.now() / 864e5), out = [];
  const pool = store.items().filter(i => slots.includes(slot(i)) && !used.has(i.id) && i.resale?.status !== 'vendu' && (i.image || i.thumb) && (!i.seasons?.length || i.seasons.includes(season)));
  for (let k = 0; k < Math.min(pool.length, 9) && out.length < n; k++) {
    const it = pool[(day * 3 + k) % pool.length], f = await floating(it);
    if (f.cut && f.src >= min) { out.push([it, f]); used.add(it.id); }
  }
  return out;
}

// Images déjà choisies aujourd'hui : au retour, la page garde sa hauteur et sa place
let kept = null;
const alive = (k) => k && k.day === isoDate() && [k.hero].filter(Boolean).every(([it]) => store.getItem(it.id) === it);

export function summary({ weather, refresh }) {
  const feat = h('button.feat', { type: 'button', onclick: go('#/atelier/composer') }, h('span.mode', 'Composez votre tenue'), h('span.cap', 'Choisissez une pièce, le reste se construit autour.'));
  const tmr = new Date(); tmr.setDate(tmr.getDate() + 1);
  const planned = store.dayEntry(isoDate(tmr));
  const row = (label, to, note) => h('button', { type: 'button', onclick: typeof to === 'function' ? to : go(to) }, h('span', label), note ? h('small', note) : null);

  // Court : ce qui sert aujourd'hui, puis trois portes. Le reste vit dans son onglet.
  const el = h('div.som',
    h('header.som-head', h('h2.som-title', 'Sommaire'), owner(refresh)),
    weather,
    planned ? h('section.som-plan', h('h3.som-h', 'Demain'), miniLook({ itemIds: planned.itemIds }, go('#/tenues/calendrier'))) : null,
    h('section.rdv', h('h3.cap', 'Et si vous sortiez ?'), EXTRA.map(id => h('button', { type: 'button', onclick: go(`#/accueil/${id}`) }, MOMENTS[id]))),
    feat,
    h('nav.index', { 'aria-label': 'Autres rubriques' },
      row('Faire sa valise', '#/atelier/valise'), row('Avant d’acheter', '#/atelier/achat'), row('Tous les outils', '#/atelier'),
      needsBackup() ? row('Exporter une copie', async () => { await (await import('./profile.js')).exportData(); refresh(); }, 'Vos pièces ne sont gardées que sur cet appareil.') : null));

  // Images : après la couverture, pour ne jamais la retarder
  const place = ({ hero }) => {
    if (hero) {
      const [it, f] = hero;
      const next = h('button.feat.has', { type: 'button', onclick: go(`#/atelier/composer/${it.id}`) }, garment(it, f, 'feat-g'), h('span.feat-t', h('span.mode', { class: /\S{8,}/.test(le(it)) ? 'long' : '' }, `Partez ${de(it)}`), h('span.cap', 'Gardez cette pièce, le reste se construit autour.')));
      next.style.setProperty('--h', ratio(it, f)); feat.replaceWith(next);
    }
  };
  const load = async (usedIds) => {
    if (!usedIds.size) { for (const e of el.querySelectorAll('.feat, .rdv')) e.remove(); return; } // aucune tenue possible : pas de porte vers une page vide
    if (alive(kept)) return;
    const [hero] = await picks(['outer', 'top'], 1, new Set(usedIds));
    kept = { day: isoDate(), hero }; if (el.isConnected) place(kept);
  };
  if (alive(kept)) place(kept);
  return { el, load };
}
