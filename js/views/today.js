// ACCUEIL MAGAZINE : une couverture, une page par moment de la journée, puis la tenue en gros plan.
import { h, fill, isoDate, toast, cap, fmtDate } from '../ui.js';
import * as store from '../store.js';
import { CAT, COLOR, OCCASION } from '../data/catalog.js';
import { occasionLook } from '../stylist.js';
import { floating } from '../board.js';
import { compose, parts, lead, garment } from '../compose.js';
import { lookCard } from '../components.js';
import { hexToRgb, rgbToLab, labDist } from '../colors.js';
import { le, Cap } from '../words.js';
import { replaceHash, rerender } from '../app.js';

export const MOMENTS = { travail: 'Travail', weekend: 'Week-end', diner: 'Dîner', sport: 'Sport', soiree: 'Soirée', mariage: 'Mariage', voyage: 'Voyage', vacances: 'Vacances', 'rdv-pro': 'Entretien', rando: 'Randonnée' };
export const EXTRA = ['soiree', 'mariage', 'voyage', 'vacances', 'rdv-pro', 'rando'];
const order = () => ([0, 6].includes(new Date().getDay()) ? ['weekend', 'diner', 'travail', 'sport'] : ['travail', 'diner', 'weekend', 'sport']);
// Fonds de studio : on prend le premier sur lequel le vêtement ressort
export const PAPER = '#E4E4E2', BLACK = '#0E0E0E', RED = '#C3121F';
export const isMoment = (id) => !!MOMENTS[id];
const lab = (hex) => rgbToLab(hexToRgb(hex));
const lum = (hex) => { const [r, g, b] = hexToRgb(hex).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/** La barre d'état de l'iPhone prend la couleur de la page. */
export const statusBar = (bg) => document.querySelector('meta[name=theme-color]')?.setAttribute('content', bg);
export const paint = (el, bg) => { el.style.setProperty('--pbg', bg); el.style.setProperty('--pfg', lum(bg) > 0.22 ? '#141413' : '#FFFFFF'); return el; };

export function groundFor(it, f, list) {
  if (!f?.cut) return '#FFFFFF'; // photo gardée avec son fond blanc : page blanche
  const hex = it?.m?.main || COLOR[it?.colors?.[0]]?.hex;
  if (!hex) return list[0];
  const d = list.map(c => labDist(lab(c), lab(hex)));
  return list[Math.max(0, d.findIndex(x => x >= 34))];
}
const wornToday = (o) => { const e = store.dayEntry(isoDate()); return !!e?.worn && [...e.itemIds].sort().join() === [...o.itemIds].sort().join(); };

let opened = null; // dernier moment ouvert : au retour, sa pièce reprend sa place
const still = matchMedia('(prefers-reduced-motion: reduce)');
/** Les pièces se posent quand la page arrive à l'écran. */
const settle = (el) => {
  if (still.matches || !('IntersectionObserver' in window)) { el.classList.add('in'); return; }
  const io = new IntersectionObserver((e) => { if (e.some(x => x.isIntersecting)) { el.classList.add('in'); io.disconnect(); } }, { rootMargin: '0px 0px 12% 0px' });
  io.observe(el);
};

/** Couverture et pages. Les titres s'affichent tout de suite, les vêtements dès qu'ils sont prêts. */
export function magazine({ instant = false } = {}) {
  const ids = order(), el = h(`div.mag${instant ? '.instant' : ''}`), pieces = {}, used = new Set();
  // La pièce, le dégradé et le titre de la page choisie glissent vers le gros plan (et au retour)
  const mark = (id) => { for (const e of el.querySelectorAll('[data-vt]')) { e.style.viewTransitionName = ''; delete e.dataset.vt; } const set = (e, n) => { if (e) { e.style.viewTransitionName = n; e.dataset.vt = n; } }; set(pieces[id], 'piece'); set(pages[id]?.querySelector('.veil'), 'veil'); set(pages[id]?.querySelector('.page-txt, .cover-main'), 'words'); };
  const go = (id) => () => { opened = id; mark(id); location.hash = `#/accueil/${id}`; };
  const temp = h('span'), lines = h('div.cover-lines'), pages = {};
  const cover = pages[ids[0]] = paint(h('section.cover'), PAPER); statusBar(PAPER);
  const head = [h('div.cover-top', h('span', cap(fmtDate(new Date(), { weekday: 'long', day: 'numeric', month: 'long' }))), temp), h('div.masthead', { 'aria-hidden': 'true' }, 'CLOSET')];
  cover.append(...head, h('div.cover-txt', h('h2.mode', MOMENTS[ids[0]]), h('span.cap', '\u00a0'), lines));
  const kinds = ['bleed', 'duo', 'still'];
  el.append(cover, ...ids.slice(1).map((id, k) => (pages[id] = paint(h(`button.page.${kinds[k]}`, { type: 'button', onclick: go(id) }, h('span.mode', MOMENTS[id])), k ? PAPER : BLACK))));
  const text = (id, o) => h('span.page-txt', h('span.mode', MOMENTS[id]), h('span.cap', o.name), wornToday(o) ? h('span.cap', 'Porté aujourd’hui') : null);
  /** Un accessoire de la tenue, posé en travers de la page. */
  const extra = async (p, cls, ...families) => { for (const a of p.acc) if (!families.length || families.includes(a.category)) { const f = await floating(a); if (f.cut) return garment(a, f, cls); } return null; };
  const under = async (p) => { const f = p.bottom && p.bottom.category === 'short' && await floating(p.bottom); return f?.cut ? garment(p.bottom, f, 'tossed.low') : null; };
  const draw = async (id, k, o) => {
    const page = pages[id];
    if (!o) { if (k) page.remove(); else fill(cover, ...head, h('div.cover-txt', h('span.mode', MOMENTS[id]), h('span.cap', 'Pas de tenue pour ce moment avec votre dressing actuel.'), lines)); return; }
    o.itemIds.forEach(i => used.add(i));
    const p = parts(o), main = lead(p), f = main && await floating(main);
    if (!k) {
      paint(cover, f?.cut ? PAPER : '#FFFFFF'); statusBar(f?.cut ? PAPER : '#FFFFFF');
      const fig = await compose(o); pieces[id] = fig.main;
      fill(cover, ...head, h('button.cover-look', { type: 'button', 'aria-label': `Voir la tenue : ${o.name}`, onclick: go(id) }, fig.el),
        h('div.cover-txt', h('button.cover-main', { type: 'button', onclick: go(id) }, h('span.mode', MOMENTS[id]), h('span.cap', o.name), wornToday(o) ? h('span.cap', 'Porté aujourd’hui') : null), lines));
    } else {
      page.setAttribute('aria-label', `${MOMENTS[id]} : ${o.name}`);
      const line = lines.children[k - 1]; if (line && main) line.lastChild.textContent = Cap(le(main));
      if (kinds[k - 1] === 'duo') {
        const second = p.bottom || p.shoes, g = second && await floating(second), gm = garment(main, f, 'fit');
        const half = (it, pic, node, list) => it && paint(h('span.half', node), groundFor(it, pic, list));
        fill(page, h('span.halves', half(main, f, gm, [PAPER, BLACK]), half(second, g, second && garment(second, g, 'fit'), ['#FFFFFF', BLACK]), await extra(p, 'across', 'sac', 'accessoire', 'montre')), text(id, o));
        pieces[id] = gm;
      } else {
        const red = kinds[k - 1] === 'still', gm = main && garment(main, f, red ? 'wide' : 'huge');
        paint(page, groundFor(main, f, red ? [RED, PAPER, BLACK] : [BLACK, RED, PAPER]));
        fill(page, gm, h('span.veil'), red ? await extra(p, 'tossed') || await under(p) : null, text(id, o));
        pieces[id] = gm;
      }
    }
    if (opened === id && instant) mark(id);
    settle(page);
  };
  const load = async (weather) => {
    if (weather) temp.textContent = `${Math.round(weather.temp)}°`;
    const looks = [];
    for (const [k, id] of ids.entries()) { // une tenue après l'autre : la couverture passe toujours en premier
      looks[k] = await occasionLook(id, weather).catch((e) => { console.warn(e); return null; });
      if (!el.isConnected) return used;
      // Petit dressing : ni la même tenue sur deux pages, ni une tenue de ville présentée comme du sport
      const o = looks[k], same = (a, b) => [...a.itemIds].filter(i => a.roles?.[i] !== 'accessory').sort().join() === [...b.itemIds].filter(i => b.roles?.[i] !== 'accessory').sort().join();
      if (o && ((k && looks.slice(0, k).some(x => x && same(x, o))) || (id === 'sport' && o.itemIds.filter(i => store.getItem(i)?.styles?.includes('sport')).length < 2))) looks[k] = null;
      if (!k) { for (const x of ids.slice(1)) lines.append(h('button', { type: 'button', onclick: go(x) }, h('b', MOMENTS[x]), h('span', '\u00a0'))); await draw(id, 0, looks[0]); }
      else if (!looks[k]) lines.querySelectorAll('button')[k - 1].hidden = true;
      if (!el.isConnected) return used;
    }
    await Promise.all(ids.slice(1).map((id, k) => draw(id, k + 1, looks[k + 1])));
    if (!looks.some(Boolean)) { cover.classList.add('empty-cover'); fill(cover, ...head, h('div.cover-txt', h('p.cover-wait', store.items().length < 15 ? 'La première couverture attend une tenue complète.' : 'Aucune tenue ne convient aujourd’hui avec vos réglages et vos refus. Vous pouvez autoriser à nouveau certains accords dans le passeport stylistique.'))); }
    return used;
  };
  return { el, load };
}

/** Gros plan d'une tenue, puis la tenue complète en dessous. */
export async function renderMoment(el, id, getWeather, { setTopbar, ready }) {
  const list = EXTRA.includes(id) ? EXTRA : order(), next = list[(list.indexOf(id) + 1) % list.length], prev = list[(list.indexOf(id) + list.length - 1) % list.length];
  const turn = (to, dir) => { opened = to; replaceHash(`#/accueil/${to}`); rerender(dir); };
  setTopbar({ title: '', back: '#/accueil', actions: [h('button.link', { type: 'button', 'aria-label': `Page suivante : ${MOMENTS[next]}`, onclick: () => turn(next, 'next') }, MOMENTS[next], h('span.arrow', { 'aria-hidden': 'true' }, '→'))] });
  const body = document.body, off = () => body.classList.remove('poster-on');
  const first = ['diner', 'soiree'].includes(id) ? BLACK : PAPER;
  const poster = paint(h('section.poster'), first), below = h('section.section');
  paint(body, first); statusBar(first); body.classList.add('poster-on');
  el.append(poster, below);
  // Tourner la page d'un geste. Les bords restent au geste « retour » de l'iPhone.
  let t0 = null;
  poster.addEventListener('touchstart', (e) => { const t = e.touches[0]; t0 = e.touches.length === 1 && t.clientX > 30 && t.clientX < innerWidth - 30 ? [t.clientX, t.clientY] : null; }, { passive: true });
  poster.addEventListener('touchend', (e) => { if (!t0) return; const t = e.changedTouches[0], dx = t.clientX - t0[0], dy = t.clientY - t0[1]; t0 = null; if (Math.abs(dx) > 56 && Math.abs(dx) > 1.8 * Math.abs(dy)) turn(dx < 0 ? next : prev, dx < 0 ? 'next' : 'prev'); }, { passive: true });
  let last = null, weather = null;
  const show = async (force) => {
    const o = await occasionLook(id, weather, force);
    if (!el.isConnected) return;
    if (!o) { off(); poster.remove(); fill(below, h('h2.mode', { class: MOMENTS[id].length > 8 ? 'long' : '' }, MOMENTS[id]), h('p.cap', `Pas de tenue possible pour « ${OCCASION[id].label} » avec votre dressing actuel.`)); return; }
    // Le gros plan demande une belle photo : pièce nette et détourée d'abord
    const p = parts(o), pool = [p.outer, p.whole, p.top].filter(Boolean), pics = [];
    for (const x of pool) { pics.push(await floating(x)); if (pics.at(-1).cut && pics.at(-1).src >= 500) break; }
    const good = pics.findIndex(f => f.cut && f.src >= 500), k = good >= 0 ? good : Math.max(0, pics.findIndex(f => f.cut)), it = pool[k], f = pics[k];
    const bg = groundFor(it, f, first === BLACK ? [BLACK, RED, PAPER] : [PAPER, BLACK]); paint(poster, bg); paint(body, bg); statusBar(bg);
    const other = async (e) => { if (e) e.currentTarget.disabled = true; poster.classList.add('leaving'); await show(true); poster.classList.remove('leaving'); window.scrollTo({ top: 0, behavior: still.matches ? 'auto' : 'smooth' }); };
    const card = lookCard(o, { onChange: () => draw(false), onRefuse: () => other() });
    const draw = (fresh) => {
      const g = it && garment(it, f, 'hero-g'); if (g) { g.style.viewTransitionName = 'piece'; if (fresh && force) g.classList.add('arrive'); }
      fill(poster, g, h('div.veil'), h('div.poster-txt',
        h('p.cap.over', MOMENTS[id]),
        h('h2.mode', { class: it && /\S{8,}/.test(le(it)) ? 'long' : '' }, it ? le(it) : o.name), h('p.cap', o.name),
        h('div.poster-do',
          wornToday(o) ? h('button.done', { type: 'button', disabled: true }, 'C’est noté') : h('button', { type: 'button', onclick: () => card.wear() }, 'Je la porte'),
          h('button', { type: 'button', onclick: other }, 'Une autre')),
        h('button.poster-more', { type: 'button', onclick: () => below.scrollIntoView({ behavior: still.matches ? 'auto' : 'smooth' }) }, 'Voir toute la tenue')));
    };
    draw(true); fill(below, card);
    if (force && last === o.key) toast('Pas d’autre tenue pour ce moment avec votre dressing.');
    last = o.key;
  };
  ready((async () => { weather = await getWeather(); await show(false); })().catch(e => { off(); fill(below, h('p.muted', e.message)); }));
  return () => { off(); statusBar('#FFFFFF'); };
}
