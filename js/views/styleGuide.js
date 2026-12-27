// MON GUIDE DE STYLE : colorimétrie, morphologie, silhouette, pièces stars, pièces à ajouter.
import { h } from '../ui.js';
import * as store from '../store.js';
import { CAT } from '../data/catalog.js';
import { FEM } from '../data/guides.js';
import { itemCard } from '../components.js';
import { profile, paletteFor, COLOR_SEASONS, SEASON12, seasonNote, MORPHO, BUDGETS, colorAudit, personalGaps, silhouetteTips } from '../personal.js';
import { editSize, editMorpho, colorQuiz, paletteBlock, refineCard, measuresBlock } from './bodyProfile.js';

export async function render(el, params, { setTopbar }) {
  const draw = () => {
    el.replaceChildren();
    build(el, setTopbar);
  };
  draw();
  return store.subscribe(k => { if (['settings', 'items', 'all'].includes(k)) draw(); });
}

function build(el, setTopbar) {
  setTopbar({ title: 'Guide de style', back: '#/profil' });
  const p = profile();
  const items = store.items();
  const section = (title, ...kids) => h('section.section', h('div.eyebrow', { style: { marginBottom: '10px' } }, title), ...kids);
  const cta = (label, onclick) => h('button.btn.secondary.block', { type: 'button', onclick }, label);

  // Profil en un coup d'œil
  el.append(p.complete ? h('button.text-btn', { type: 'button', onclick: () => (location.hash = '#/profil/moi') }, 'Modifier mes réponses')
    : h('div', h('p.lead', 'Plus vos réponses sont complètes, plus les conseils sont précis.'), h('div.inset', h('button.text-btn', { type: 'button', onclick: () => (location.hash = '#/profil/moi') }, 'Compléter mes réponses'))));

  // Couleurs
  if (p.season) {
    const s = paletteFor(p);
    const audit = colorAudit(items, p);
    el.append(section('Les couleurs qui vous vont',
      h('div.card.pad',
        h('div.h2', p.season12 ? SEASON12[p.season12].label : `${s.label}, ${s.sub}`),
        h('p.small.muted', { style: { margin: '6px 0 14px' } }, p.season12 ? `${s.desc} ${seasonNote(p.season12, p.refined)}` : s.desc),
        s.skinNote ? h('p.small', { style: { margin: '0 0 4px' } }, s.skinNote) : null,
        paletteBlock(s),
        h('p.small', { style: { marginTop: '14px' } }, `Vos neutres idéaux : ${s.neutrals}.`),
        audit.total ? h('div', { style: { marginTop: '12px' } },
          h('div.row', h('span.grow.small', 'Hauts et vestes dans votre palette'), h('strong', `${audit.share} %`)),
          h('div.bar', h('i', { style: { width: `${audit.share}%` } }))) : null), refineCard()));
    if (audit.good.length) el.append(section('Vos pièces stars', h('p.small.muted', { style: { margin: '-4px 0 10px' } }, 'Dans vos couleurs, près du visage : elles vous mettent le plus en valeur.'),
      h('div.hscroll', audit.good.slice(0, 10).map(i => h('div', { style: { width: '150px' } }, itemCard(i))))));
    if (audit.bad.length) el.append(section('À associer avec soin', h('p.small.muted', { style: { margin: '-4px 0 10px' } }, `Ces couleurs durcissent un peu le teint ${s.label.toLowerCase()} : portez-les avec un col, une écharpe ou une chemise dans votre palette.`),
      h('div.hscroll', audit.bad.slice(0, 10).map(i => h('div', { style: { width: '150px' } }, itemCard(i))))));
  } else {
    el.append(section('Les couleurs qui vous vont', h('div.card.pad',
      h('p.small', 'Quelques questions sur votre peau, vos cheveux et vos yeux. Toutes les carnations sont prévues, de la plus claire à la plus foncée.'),
      h('div', { style: { marginTop: '12px' } }, cta('Faire le test de colorimétrie', colorQuiz)))));
  }

  // Morphologie & silhouette
  const tips = silhouetteTips(p);
  const adv = p.morpho ? MORPHO[p.morpho].advice : null;
  el.append(section('Morphologie & silhouette', tips.length || adv
    ? h('div.card.pad', p.morpho ? h('div.h2', { style: { marginBottom: '8px' } }, MORPHO[p.morpho].label) : null,
      adv ? adviceBlock(adv) : null,
      adv && store.settings().gender !== 'homme' ? h('div.advice', { style: { marginTop: '10px' } }, h('div.adv-row', h('div.adv-k', 'Robes, jupes, encolures'), h('div.small', FEM[p.morpho]))) : null,
      tips.length ? h('ul.tips', { style: { marginTop: adv ? '14px' : 0 } }, tips.map(t => h('li.small', t))) : null,
      !p.morpho ? h('div', { style: { marginTop: '10px' } }, cta('Choisir ma morphologie', editMorpho)) : null)
    : h('div.card.pad', h('p.small', 'Indiquez votre morphologie, votre taille et votre poids pour des conseils de coupes et de proportions.'),
      h('div.row', { style: { gap: '8px', marginTop: '12px' } }, h('button.btn.secondary.grow', { type: 'button', onclick: editMorpho }, 'Morphologie'), h('button.btn.secondary.grow', { type: 'button', onclick: editSize }, 'Taille & poids')))));

  el.append(section('Tailles et retouches', h('div.card.pad', measuresBlock())));
  el.append(section('Conseils mode', cta('Visage, occasions, situations, bases', () => (location.hash = '#/atelier/conseils'))));

  // Pièces à ajouter
  const gaps = personalGaps(items, p);
  const budget = BUDGETS.find(b => b.id === p.prefs?.budget);
  el.append(section('Pièces à ajouter en priorité', gaps.length
    ? h('div.list', gaps.map((g, i) => h('div.li', { style: { alignItems: 'flex-start' } },
      h('span.num', `${i + 1}`),
      h('span.grow', h('div', g.piece), h('div.tiny', { style: { margin: '2px 0' } }, `Couleur conseillée : ${g.color}`), h('div.tiny.muted', g.why)))))
    : h('p.small.muted', 'Votre dressing couvre l’essentiel pour vos styles préférés.'),
    budget ? h('p.tiny.muted', { style: { margin: '8px 4px 0' } }, `Budget ${budget.label.toLowerCase()} : ${budget.hint}`) : null));

  // Pièces oubliées : à remettre en avant
  const never = items.filter(i => !i.wearCount && !i.demo && CAT[i.category]?.slot !== 'accessory').slice(0, 10);
  if (never.length) el.append(section('À remettre en avant', h('p.small.muted', { style: { margin: '-4px 0 10px' } }, 'Jamais notées « portées » : demandez au styliste comment les porter.'),
    h('div.hscroll', never.map(i => h('div', { style: { width: '150px' } }, itemCard(i, { onclick: () => (location.hash = `#/styliste/${encodeURIComponent(`Comment porter ${i.name} ?`)}/${i.id}`) }))))));
}

/** Conseil en 5 points : quoi, pourquoi, comment, avec quoi, à éviter. */
export function adviceBlock(a) {
  const line = (k, v) => h('div.adv-row', h('div.adv-k', k), h('div.small', v));
  return h('div.advice', line('Ce que je recommande', a.reco), line('Pourquoi', a.why), line('Comment le porter', a.how), line('Avec quoi', a.with), line('À éviter', a.avoid));
}
