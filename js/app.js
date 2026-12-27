// Point d'entrée : initialisation, routeur par hash, barre supérieure, service worker.
import * as store from './store.js';
import { requestPersistence } from './db.js';
import { h, iconBtn, closeAllSheets, toast, fill } from './ui.js';

const routes = {
  accueil: () => import('./views/home.js'),
  dressing: () => import('./views/wardrobe.js'),
  styliste: () => import('./views/stylistView.js'),
  tenues: () => import('./views/outfits.js'),
  profil: () => import('./views/profile.js'),
  atelier: () => import('./views/atelier.js'),
};
// L'atelier (studio, valise, statistiques…) se rattache à l'onglet Tenues
const TAB_OF = { atelier: 'tenues' };

const viewEl = document.getElementById('view');
const topbar = document.getElementById('topbar');
const headEl = document.getElementById('head');
let cleanup = null;
let renderToken = 0;

// Historique de navigation interne : permet au bouton Retour de revenir à l'écran précédent
// (ex. une tenue) plutôt qu'à une page fixe, et de retrouver la position de défilement.
const visits = [];
const scrollMem = new Map();
let shownHash = null;

/** Remplace l'adresse courante sans changer d'écran (ex. look ouvert dans une feuille), pour y revenir au retour arrière. */
export function replaceHash(hash) {
  if (location.hash === hash) return;
  history.replaceState(history.state, '', hash);
  if (visits.length) visits[visits.length - 1] = hash;
  shownHash = hash;
}

/** Revient à l'écran précédent s'il existe dans l'app, sinon à `fallback`. */
export function goBack(fallback = '#/accueil') {
  if (visits.length > 1) history.back();
  else location.hash = fallback;
}

/* Le grand titre occupe toute la largeur, comme un nom de rubrique. Une fois passé, il revient en petit dans la barre. */
const pen = document.createElement('canvas').getContext('2d');
function fitHead() {
  const t = headEl.firstElementChild; if (!t) return;
  const heavy = t.classList.contains('heavy'), s = t.textContent.toUpperCase(), k = heavy ? .06 : .065;
  pen.font = `${heavy ? 800 : 250} 100px "Hanken Grotesk"`;
  const em = pen.measureText(s).width / 100 - k * (s.length - 1), wide = Math.min(document.documentElement.clientWidth, 720) - 40;
  const size = wide / em, long = size < 40; // titre long : deux lignes lisibles plutôt qu'une ligne minuscule
  t.classList.toggle('wrap', long);
  t.style.fontSize = `${(long ? 40 : Math.min(size, 170)).toFixed(1)}px`;
}
const past = () => topbar.classList.toggle('past', headEl.firstElementChild ? headEl.getBoundingClientRect().bottom < topbar.offsetHeight : window.scrollY > innerHeight * .55);
window.addEventListener('scroll', past, { passive: true });
window.addEventListener('resize', fitHead);
document.fonts?.ready.then(fitHead);

/** Barre du haut et titre de la page. `bar` : ce que la barre rappelle quand la page n'a pas de grand titre. */
export function setTopbar({ title = '', eyebrow = '', bar = title, back = null, actions = [] } = {}) {
  fill(topbar, ...[
    back ? iconBtn('back', 'Retour', () => (typeof back === 'function' ? back() : goBack(back))) : null,
    h('div.grow.bar-t', h('span.bar-now', eyebrow), h('span.bar-past', { 'aria-hidden': 'true' }, bar)),
    ...actions,
  ].filter(Boolean));
  if (headEl.textContent !== title || !title) fill(headEl, title ? h(`h1${back ? '' : '.heavy'}`, title) : null);
  if (title) fitHead();
  past();
}

function parse() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  const [name = 'accueil', ...params] = parts;
  return { name: routes[name] ? name : 'accueil', params };
}

const wait = (ms) => new Promise(r => setTimeout(r, ms));
/** Pièce ouverte dans le dressing : #/dressing/<id> */
const pieceOf = (x) => { const m = /^#\/dressing\/([\w-]{8,})$/.exec(x || ''); return m && m[1] !== 'ajouter' ? m[1] : null; };
const onScreen = (e) => { const r = e.getBoundingClientRect(); return r.width && r.bottom > 80 && r.top < innerHeight - 90; };
/** La photo touchée garde sa place d'une page à l'autre. */
const carry = (id) => { const e = id && [...viewEl.querySelectorAll(`[data-piece="${id}"]`)].find(onScreen); if (e && !document.querySelector('[data-vt=piece]')) { e.style.viewTransitionName = 'piece'; e.dataset.vt = 'piece'; } };
const inMag = (x) => /^#\/accueil(\/|$)/.test(x || '');
const calm = matchMedia('(prefers-reduced-motion: reduce)');

async function render(dir) {
  const token = ++renderToken;
  const { name, params } = parse();
  const hash = location.hash;
  const from = shownHash, turning = typeof dir === 'string';
  if (shownHash && shownHash !== hash) scrollMem.set(shownHash, window.scrollY);
  // Retour arrière (bouton Retour de l'app, du navigateur ou geste iOS) : même écran que l'avant-dernier visité
  const isBack = visits.length > 1 && visits[visits.length - 2] === hash;
  if (isBack) visits.pop(); else if (visits[visits.length - 1] !== hash) visits.push(hash);
  shownHash = hash;
  closeAllSheets();
  document.querySelectorAll('#tabbar a').forEach(a => a.classList.toggle('active', a.dataset.tab === (TAB_OF[name] || name)));
  // À l'intérieur du magazine, la pièce choisie glisse d'une page à l'autre
  const soft = !!document.startViewTransition && !calm.matches && document.visibilityState === 'visible' && !!from && (turning || from !== hash);
  const glide = soft && inMag(from) && inMag(hash);
  if (soft && !turning) carry(pieceOf(hash));
  const draw = async () => { try {
    const mod = await routes[name]();
    if (token !== renderToken) return;
    if (cleanup) { try { cleanup(); } catch { /* ignore */ } cleanup = null; }
    const container = h('div');
    fill(viewEl, container);
    viewEl.style.animation = 'none'; if (!soft) { void viewEl.offsetWidth; viewEl.style.animation = ''; }
    window.scrollTo(0, 0);
    let done = null;
    cleanup = (await mod.render(container, params, { setTopbar, glide, back: isBack, ready: (p) => { done = p; } })) || null;
    if (soft && done) await Promise.race([done, wait(360)]);
    if (isBack && scrollMem.has(hash)) restoreScroll(scrollMem.get(hash), token);
    if (soft && isBack) carry(pieceOf(from));
    // Une pièce hors de l'écran ne traverse pas la page : simple fondu
    if (glide && isBack) { const r = document.querySelector('[data-vt=piece]')?.getBoundingClientRect(); if (r && (r.bottom < 80 || r.top > innerHeight - 160)) document.querySelectorAll('[data-vt]').forEach(e => { e.style.viewTransitionName = ''; }); }
  } catch (e) {
    console.error(e);
    fill(viewEl, h('div.empty', h('h2.display', 'Oups'), h('p.muted', e.message || 'Une erreur est survenue.'),
      h('button.btn', { type: 'button', onclick: () => location.reload() }, 'Recharger')));
  } };
  if (!soft) return draw();
  document.documentElement.dataset.turn = turning ? dir : isBack ? 'close' : 'open';
  const vt = document.startViewTransition(draw);
  vt.ready.catch(() => {}); vt.finished.catch(() => {}).finally(() => { if (token === renderToken) delete document.documentElement.dataset.turn; });
  await vt.updateCallbackDone.catch(() => {});
}

/** Rétablit la position de défilement, en attendant que le contenu soit assez haut. */
function restoreScroll(y, token, tries = 0) {
  if (token !== renderToken) return;
  if (document.documentElement.scrollHeight - window.innerHeight >= y - 2 || tries > 20) { window.scrollTo(0, y); return; }
  setTimeout(() => restoreScroll(y, token, tries + 1), 50);
}

/** Re-rend la vue courante (après une modification de données). */
export const rerender = (dir) => render(dir);

async function boot() {
  try {
    await store.init();
  } catch (e) {
    fill(viewEl, h('div.empty', h('h2.display', 'Stockage indisponible'),
      h('p.muted', 'Le navigateur bloque le stockage local (navigation privée ?). Ouvrez l’application dans Safari en mode normal.')));
    return;
  }
  requestPersistence();
  const backup = await import('./backup.js').catch(() => null);
  if (backup) {
    const n = await backup.autoRestore();
    if (n) setTimeout(() => toast(`Dressing restauré depuis votre dernière sauvegarde : ${n} pièces`, 5000), 600);
    await backup.guardMigration().catch(e => console.warn(e));
    backup.watchAutoBackup();
  }
  import('./measure.js').then(m => m.watchMeasures()).catch(e => console.warn(e));
  window.addEventListener('hashchange', render);
  if (!location.hash) history.replaceState(null, '', '#/accueil');
  await render();

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').then(reg => {
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        nw?.addEventListener('statechange', () => {
          if (nw.state === 'installed' && navigator.serviceWorker.controller) toast('Nouvelle version prête. Elle s’ouvrira au prochain lancement.', 4000);
        });
      });
    }).catch(err => console.warn('Service worker non enregistré :', err));
  }
  window.addEventListener('offline', () => toast('Hors connexion. Votre dressing reste disponible.'));
}

boot();
