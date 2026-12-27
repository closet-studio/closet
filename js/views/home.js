// ACCUEIL : tenue du jour, météo, derniers ajouts, favoris, accès rapide au styliste.
import { h, icon, fmtDate, cap, toast, isoDate, fill } from '../ui.js';
import * as store from '../store.js';
import { getWeather, weatherAdvice } from '../weather.js';
import { dailyOutfit } from '../stylist.js';
import { lookCard, miniLook, weatherIcon } from '../components.js';
import { CAT } from '../data/catalog.js';
import { profile, tipOfTheDay, COLOR_SEASONS } from '../personal.js';
import { needsBackup } from '../backup.js';
import { TOOLS } from './atelier.js';
import { isMoment, magazine, renderMoment } from './today.js';
import { summary } from './summary.js';
import { rerender } from '../app.js';

export async function render(el, params, { setTopbar, glide = false, ready = () => {} }) {
  if (isMoment(params[0]) && store.items().length) return renderMoment(el, params[0], () => quickWeather(), { setTopbar, ready });
  const colour = store.settings().homeStyle !== 'classique';
  setTopbar({
    title: cap(fmtDate(new Date(), { weekday: 'long', day: 'numeric', month: 'long' })),
    actions: store.items().length && !colour ? [h('button.link', { type: 'button', id: 'autre-tenue' }, 'Autre tenue')] : [],
  });

  const items = store.items();
  if (!items.length) {
    document.body.classList.add('cover-on');
    el.append(h('div.mag', h('section.cover.first', { style: { '--x': 1 } },
      h('div.cover-top', h('span', cap(fmtDate(new Date(), { weekday: 'long', day: 'numeric', month: 'long' })))), h('div.masthead', { 'aria-hidden': 'true' }, 'CLOSET'),
      h('div.cover-txt',
        h('h2.mode', 'Premier numéro'),
        h('p.cap', 'Un haut, un bas et des chaussures suffisent pour la première couverture. Tout reste sur votre appareil.'),
        onIphone() && !installed() ? h('p.cap', h('b', 'Installez d’abord l’application.'), ' Ce que vous ajoutez dans le navigateur n’apparaîtra pas dans l’application installée. ', h('button.under', { type: 'button', onclick: async () => (await import('./profile.js')).installGuide() }, 'Voir comment')) : null,
        h('div.first-do', h('button.fill', { type: 'button', onclick: basics }, 'Cocher mes basiques, sans photo'), h('button', { type: 'button', onclick: () => (location.hash = '#/dressing/ajouter') }, 'Ajouter mes photos')),
        h('div.first-more', h('button.under', { type: 'button', onclick: async () => (await import('./profile.js')).importData() }, 'Restaurer une sauvegarde'), h('button.under', { type: 'button', onclick: loadDemo }, 'Voir un exemple'))))));
    return () => document.body.classList.remove('cover-on');
  }

  // Tenue du jour (calculée après la météo)
  if (colour) {
    const mag = magazine({ instant: glide }), weather = weatherSection(), sum = summary({ weather, refresh: () => rerender() }), more = nextStep(items);
    document.body.classList.add('cover-on');
    try { localStorage.setItem('mca-cover', '1'); } catch { /* facultatif */ }
    el.append(...[mag.el, more, sum.el].filter(Boolean));
    ready(quickWeather().then(w => mag.load(w)).then(used => { sum.load(used); }).catch(e => console.error(e)));
    return () => { document.body.classList.remove('cover-on'); document.querySelector('meta[name=theme-color]')?.setAttribute('content', '#FFFFFF'); };
  } else {
  const daily = h('section.section', { style: { marginTop: '0' } }, h('div.skeleton', { style: { height: '440px' }, 'aria-label': 'Composition de la tenue du jour' }));
  el.append(weatherSection(async (w) => renderDaily(daily, w)), daily);
  }
  const next = nextStep(items); if (next) el.append(next);

  // Personnalisation manquante : prénom et ville, en un geste
  const s = store.settings(), todo = [];
  if (!s.name) todo.push(['Ajouter mon prénom', async () => (await import('./profile.js')).editName(() => (location.reload()))]);
  if (!s.location) todo.push(['Choisir ma ville', () => (location.hash = '#/profil/lieu')]);
  if (todo.length) el.append(h('div.chips.wrap', { style: { marginTop: '24px' } }, todo.map(([l, f]) => h('button.chip', { type: 'button', onclick: f }, l))));

  // Actions rapides
  el.append(h('section.section', h('div.section-head', h('h2.h2', 'Outils'), h('button.link', { type: 'button', onclick: () => (location.hash = '#/atelier') }, 'Tout voir')),
    h('div.tools', TOOLS.filter(t => t.home).map(t => h('button', { type: 'button', onclick: () => (location.hash = t.to) }, icon(t.icon), t.label)))));

  // Rappel de sauvegarde : le dressing ne vit que sur l'appareil
  if (needsBackup()) {
    el.append(h('section.section', h('div.card.pad.row', { style: { gap: '12px', alignItems: 'center' } },
      h('div.grow', h('div.h3', 'Sauvegardez votre dressing'), h('div.tiny.muted', `${items.length} pièces stockées uniquement sur cet appareil. Un export vous protège en cas de perte.`)),
      h('button.btn.sm', { type: 'button', onclick: async () => { const { exportData } = await import('./profile.js'); await exportData(); location.reload(); } }, 'Exporter'))));
  }
  // Conseil personnalisé du jour (ou invitation à compléter le profil)
  const prof = profile();
  const tip = prof.any ? tipOfTheDay(prof) : null;
  el.append(h('section.section',
    h('button.card.pad.tip-card', { type: 'button', style: { width: '100%', textAlign: 'left', border: 0, cursor: 'pointer' }, onclick: () => (location.hash = '#/profil/style') },
      h('div.eyebrow', tip ? `Conseil pour vous${prof.season ? ' · ' + COLOR_SEASONS[prof.season].label : ''}` : 'Conseils personnalisés'),
      h('p', { style: { margin: '8px 0 6px', font: '400 17px/1.4 var(--font-display)' } }, tip || 'Découvrez les couleurs qui vous vont, les coupes adaptées à votre morphologie et les pièces à ajouter.'),
      h('span.small.muted', tip ? 'Voir mon guide de style' : 'Faire le test, deux minutes'))));

  // Inspiration : tenue prévue demain
  const tmr = new Date(); tmr.setDate(tmr.getDate() + 1);
  const planned = store.dayEntry(isoDate(tmr));
  if (planned) {
    el.append(h('section.section', h('div.section-head', h('h2.h2', 'Prévu demain')),
      miniLook({ itemIds: planned.itemIds }, () => (location.hash = '#/tenues/calendrier'))));
  }
}

const onIphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const basics = async () => (await import('./basics.js')).basicsSheet(() => window.dispatchEvent(new HashChangeEvent('hashchange')));

/** Petit dressing : ce qui manque pour composer, tant qu'il y a moins de 15 pièces. */
function nextStep(items) {
  if (items.length >= 15) return null;
  const n = (s) => items.filter(i => CAT[i.category]?.slot === s).length;
  const dressed = n('onepiece') || n('suit');
  const miss = [!n('top') && !n('onepiece') && 'un haut', !n('bottom') && !dressed && 'un bas', !n('shoes') && 'des chaussures'].filter(Boolean);
  const text = miss.length ? `Il manque ${miss.join(' et ').replace(/ et (?=.* et )/, ', ')} pour composer une tenue.` : !n('outer') ? 'Ajoutez une veste ou un manteau pour les jours frais.' : 'Quelques pièces de plus, et vos tenues varieront davantage.';
  return h('section.section', h('div.next-step', h('div.som-h', `${items.length} pièce${items.length > 1 ? 's' : ''} dans votre dressing`), h('p.small.muted', { style: { margin: '4px 0 14px' } }, text),
    h('div.row', { style: { gap: '10px' } }, h('button.btn.sm.grow', { type: 'button', onclick: basics }, 'Cocher des basiques'), h('button.btn.sm.secondary.grow', { type: 'button', onclick: () => (location.hash = '#/dressing/ajouter') }, 'Ajouter des photos'))));
}

async function renderDaily(container, weather) {
  try {
    const d = await dailyOutfit(weather);
    if (!d) {
      fill(container, h('div.card.pad', h('p.muted', { style: { margin: 0 } }, store.items().length < 15 ? 'Ajoutez au moins un haut, un bas et des chaussures pour recevoir une tenue du jour.' : 'Aucune tenue ne convient aujourd’hui avec vos réglages et vos refus. Vous pouvez autoriser à nouveau certains accords dans le passeport stylistique.')));
      return;
    }
    const again = document.getElementById('autre-tenue');
    if (again) again.onclick = async () => { const nd = await dailyOutfit(weather, true); if (nd) renderDaily(container, weather); };
    fill(container, lookCard(d, { onRefuse: async () => { await dailyOutfit(weather, true); renderDaily(container, weather); window.scrollTo({ top: 0, behavior: 'smooth' }); } }),
      !weather && !store.settings().location ? h('p.small.muted', { style: { marginTop: '14px' } }, 'Tenue choisie selon la saison. Ajoutez votre ville pour tenir compte du temps qu’il fait.') : null);
  } catch (e) {
    fill(container, h('p.muted', e.message));
  }
}

/** Météo pour choisir la tenue, sans faire attendre l'accueil si le réseau est lent. */
const quickWeather = () => Promise.race([getWeather().catch(() => null), new Promise(r => setTimeout(() => r(null), 2500))]);

function weatherSection(onWeather) {
  const sec = h('section.section');
  const loc = store.settings().location;
  if (!loc) {
    sec.style.display = 'none';
    onWeather?.(null);
    return sec;
  }
  sec.style.marginTop = '4px';
  sec.append(h('div.skeleton', { style: { height: '64px' }, 'aria-label': 'Chargement de la météo' }));
  getWeather().then(w => {
    if (!w) { sec.style.display = 'none'; onWeather?.(null); return; }
    const more = h('div.sky-more', { hidden: true },
      h('div.forecast', w.hours.map(x => h('div', h('div.h', x.time), h('div', `${Math.round(x.temp)}°`), h('div.h', `${x.pop ?? 0} %`)))),
      h('p.tiny.muted', { style: { margin: '10px 0 0' } }, `Min ${Math.round(w.min)}°, max ${Math.round(w.max)}°, vent ${Math.round(w.wind)} km/h, pluie ${w.dayPop ?? 0} %.${w.stale ? ` Hors connexion : relevé du ${new Date(w.fetchedAt).toLocaleString('fr-FR', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' })}.` : ''}`));
    const bar = h('button.sky', { type: 'button', 'aria-expanded': 'false', onclick: () => { more.hidden = !more.hidden; bar.setAttribute('aria-expanded', String(!more.hidden)); } },
      weatherIcon(w.icon), h('span.t', `${Math.round(w.temp)}°`),
      h('span.grow', h('div.small', `${w.place}, ${w.label.toLowerCase()}${w.stale ? ' (hors connexion)' : ''}`), h('div.tiny.muted', weatherAdvice(w))));
    fill(sec, bar, more);
    onWeather?.(w);
  }).catch(e => {
    fill(sec, h('p.small.muted', `Météo indisponible : ${navigator.onLine ? e.message : 'vous êtes hors connexion.'} La tenue suit la saison.`));
    onWeather?.(null);
  });
  return sec;
}

async function loadDemo() {
  const { demoItems } = await import('../data/demo.js');
  const list = await demoItems();
  await store.mergeItems(list);
  await store.saveSettings({ favoriteStyles: store.settings().favoriteStyles?.length ? store.settings().favoriteStyles : ['casual-chic'] });
  toast(`${list.length} pièces d'exemple ajoutées`);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

