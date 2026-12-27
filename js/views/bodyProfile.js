// Éditeurs du profil stylistique : âge, taille / poids, morphologie, colorimétrie (questionnaire).
import { h, icon, toast, openSheet, fill } from '../ui.js';
import * as store from '../store.js';
import { COLOR, COLORS } from '../data/catalog.js';
import { COLOR_SEASONS, COLOR_QUIZ, quizSteps, quizSignals, analyse, paletteFor, refinement, seasonNote, SEASON12, MORPHOS, MORPHO, BUDGETS, LIFESTYLES, profile } from '../personal.js';

import { SKINS, SKIN, skinOf } from '../skin.js';
import { NEEDS, NEED } from '../needs.js';
import { MEASURES, sizes, morphoFrom, fitTips, TAILORING } from '../fit.js';

const body = () => store.settings().body || {};
const saveBody = (patch) => store.saveSettings({ body: { ...body(), ...patch } });
const prefs = () => store.settings().prefs || {};
const savePrefs = (patch) => store.saveSettings({ prefs: { ...prefs(), ...patch } });

export function bodySummary() {
  const b = body(), p = profile();
  return {
    age: p.age != null ? `${p.age} ans` : 'Non renseigné',
    size: b.height || b.weight ? [b.height && `${b.height} cm`, b.weight && `${b.weight} kg`].filter(Boolean).join(' · ') : 'Non renseigné',
    morpho: b.morpho ? MORPHOS.find(m => m.id === b.morpho)?.label : 'Non renseignée',
    season: b.season ? (p.season12 ? SEASON12[p.season12].label : `${COLOR_SEASONS[b.season].label} (${COLOR_SEASONS[b.season].sub})`) : 'À découvrir',
    skin: skinOf(p.skin)?.label || 'Non renseignée',
    measures: ((n) => (n ? `${n} sur ${MEASURES.length}` : 'Non renseignées'))(Object.values(b.measures || {}).filter(Boolean).length),
    needs: (prefs().needs || []).map(n => NEED[n]?.label).filter(Boolean).join(', ') || 'Aucun',
    budget: BUDGETS.find(x => x.id === prefs().budget)?.label || 'Non renseigné',
    lifestyle: (prefs().lifestyle || []).map(id => LIFESTYLES.find(l => l.id === id)?.label).filter(Boolean).join(', ') || 'Non renseigné',
    colors: [prefs().liked?.length && `${prefs().liked.length} aimée(s)`, prefs().avoided?.length && `${prefs().avoided.length} évitée(s)`].filter(Boolean).join(' · ') || 'Non renseignées',
    brands: prefs().brands || 'Non renseignées',
    comfort: prefs().comfort || 'Aucune',
  };
}

const privacy = () => h('p.tiny.muted', { style: { marginTop: '12px' } }, 'Ces informations restent sur votre appareil et ne servent qu’à personnaliser les conseils.');

export function editAge() {
  const input = h('input.input', { type: 'number', inputmode: 'numeric', min: 1930, max: new Date().getFullYear() - 10, placeholder: 'Ex. 1995', value: body().birthYear || '' });
  openSheet({ title: 'Âge', content: (b, close) => b.append(
    h('label.field', h('span', 'Année de naissance'), input), privacy(),
    h('div.row', { style: { gap: '8px', marginTop: '18px' } },
      body().birthYear ? h('button.btn.secondary', { type: 'button', onclick: async () => { await saveBody({ birthYear: null }); close(); } }, 'Effacer') : null,
      h('button.btn.grow', { type: 'button', onclick: async () => {
        const y = +input.value;
        if (!y || y < 1930 || y > new Date().getFullYear() - 10) { toast('Année invalide'); return; }
        await saveBody({ birthYear: y }); close();
      } }, 'Enregistrer'))) });
}

export function editSize() {
  const hIn = h('input.input', { type: 'number', inputmode: 'numeric', min: 120, max: 230, placeholder: 'Ex. 178', value: body().height || '' });
  const wIn = h('input.input', { type: 'number', inputmode: 'decimal', min: 30, max: 250, placeholder: 'Ex. 75', value: body().weight || '' });
  openSheet({ title: 'Taille & poids', content: (b, close) => b.append(
    h('p.small.muted', 'Sert à adapter les coupes et les proportions (ton sur ton, superpositions, oversize…).'),
    h('div.two', h('label.field', h('span', 'Taille (cm)'), hIn), h('label.field', h('span', 'Poids (kg)'), wIn)), privacy(),
    h('button.btn.block', { type: 'button', style: { marginTop: '18px' }, onclick: async () => {
      const hh = +hIn.value || null, ww = +wIn.value || null;
      if (hh && (hh < 120 || hh > 230)) { toast('Taille invalide'); return; }
      if (ww && (ww < 30 || ww > 250)) { toast('Poids invalide'); return; }
      await saveBody({ height: hh, weight: ww }); close();
    } }, 'Enregistrer')) });
}

/** Toutes les morphologies, les plus fréquentes pour l'orientation choisie en premier. */
function sortedMorphos() {
  const g = store.settings().gender;
  const key = g === 'homme' ? 'h' : g === 'femme' ? 'f' : null;
  return key ? [...MORPHOS].sort((x, y) => (y.for.includes(key) ? 1 : 0) - (x.for.includes(key) ? 1 : 0)) : MORPHOS;
}

export function editMorpho() {
  openSheet({ title: 'Morphologie', content: (b, close) => b.append(
    h('p.small.muted', 'Comparez la largeur de vos épaules et de vos hanches devant un miroir, et la présence ou non d’une taille marquée.'),
    h('div.list', sortedMorphos().map(m => h('button.li', { type: 'button', onclick: async () => { await saveBody({ morpho: m.id }); close(); toast('Morphologie enregistrée'); } },
      h('span.grow', h('div', m.label), h('div.tiny.muted', m.hint)), body().morpho === m.id ? icon('check') : null))),
    h('p.tiny.muted', { style: { marginTop: '10px' } }, 'Ces repères ne sont pas des cases : choisissez la silhouette la plus proche, le styliste nuance ses conseils.'),
    privacy()) });
}

/** Palette d'une saison sous forme de pastilles. */
export function palette(ids, size = 30) {
  return h('div.swatches', ids.map(id => h('span.swatch', { title: COLOR[id].label, 'aria-label': COLOR[id].label, style: { width: `${size}px`, height: `${size}px`, background: COLOR[id].hex, cursor: 'default' } })));
}

/** Palette expliquée par usage : visage, bas, métaux. Utilisée par le questionnaire et le guide. */
export function paletteBlock(pal, { size = 30 } = {}) {
  const part = (t, ids, n = size) => (ids?.length ? [h('div.eyebrow', { style: { margin: '18px 0 8px' } }, t), palette(ids, n), h('p.tiny.muted', { style: { margin: '6px 0 0' } }, ids.map(c => COLOR[c].label.toLowerCase()).join(', '))] : []);
  return [
    ...part('Près du visage', pal.best),
    ...part('En bas : pantalon, jupe, chaussures', pal.low, 24),
    ...part('Proches de votre peau : ajoutez un col ou un foulard qui tranche', pal.close, 24),
    ...part('À garder loin du visage', pal.avoid, 24),
    h('div.eyebrow', { style: { margin: '18px 0 4px' } }, 'Bijoux, montre, boucle de ceinture'), h('p.small', { style: { margin: 0 } }, `${pal.metals.text}.`),
    pal.nude ? [h('div.eyebrow', { style: { margin: '18px 0 4px' } }, 'Votre « nude »'), h('p.small', { style: { margin: 0 } }, `${COLOR[pal.nude].label}. Sous un haut blanc, il disparaît. En chaussures, il allonge la jambe.`)] : null,
  ];
}

/** Questionnaire de colorimétrie, ou choix direct de la saison. */
export function colorQuiz() {
  let answers = {}, step = 0;
  const box = h('div');
  const title = (t) => h('h3', { style: { margin: '6px 0 12px', font: '400 20px/1.3 var(--font-display)' } }, t);
  const dot = (hex) => (hex ? h('span.skin-dot', { style: { background: hex } }) : null);
  const draw = (close) => {
    const steps = quizSteps(answers), q = steps[step];
    if (!q) { showResult(close, analyse(answers), quizSignals(answers).undertone); return; }
    fill(box,
      h('div.tiny.muted', step ? `Question ${step + 1} sur ${steps.length}` : 'Question 1'), title(q.q),
      h('div.list', q.a.map(([v, l, hint, hex]) => h('button.li', { type: 'button', onclick: () => { answers[q.id] = v; step++; draw(close); } }, dot(hex), h('span.grow', h('div', l), hint ? h('div.tiny.muted', hint) : null), h('span.chev', '›')))),
      q.id === 'skin' ? h('p.tiny.muted', { style: { marginTop: '10px' } }, 'Regardez l’intérieur de votre avant-bras, à la lumière du jour. Les pastilles sont de simples repères.') : null,
      step > 0 ? h('button.btn.ghost.block', { type: 'button', style: { marginTop: '10px' }, onclick: () => { step--; draw(close); } }, 'Question précédente') : null,
      h('button.btn.ghost.block', { type: 'button', onclick: () => directPick(close) }, 'Je connais déjà ma saison'),
    );
  };
  const directPick = (close) => fill(box,
    h('p.small.muted', 'Choisissez votre saison (méthode des 12 saisons) :'),
    h('div.list', Object.entries(SEASON12).map(([id, s]) => h('button.li', { type: 'button', onclick: () => (answers.skin ? showResult(close, id, null) : askSkin(close, id)) },
      h('span.grow', h('div', s.label), h('div.tiny.muted', s.note))))));
  const askSkin = (close, s12) => fill(box, title('Et votre carnation ?'),
    h('div.list', SKINS.map(k => h('button.li', { type: 'button', onclick: () => { answers.skin = k.id; showResult(close, s12, null); } }, dot(k.hex), h('span.grow', h('div', k.label), h('div.tiny.muted', k.hint)), h('span.chev', '›')))));
  const showResult = (close, s12, undertone) => {
    const season = SEASON12[s12].base, pal = paletteFor({ season, season12: s12, skin: answers.skin, undertone, refined: true });
    fill(box,
      h('div.eyebrow', 'Votre colorimétrie'),
      h('h3', { style: { margin: '6px 0 4px', font: '400 26px/1.2 var(--font-display)' } }, SEASON12[s12].label),
      h('div.small.muted', `Peau ${SKIN[answers.skin].label.toLowerCase()}${undertone ? `, sous-ton ${undertone}` : ''}`),
      h('p.small', { style: { margin: '10px 0 0' } }, seasonNote(s12, true)), h('p.small', { style: { margin: '8px 0 0' } }, pal.skinNote),
      paletteBlock(pal),
      h('p.tiny.muted', { style: { marginTop: '14px' } }, 'Résultat indicatif. Le meilleur test reste un tissu de chaque couleur sous le menton, à la lumière du jour, sans maquillage.'),
      h('button.btn.block', { type: 'button', style: { marginTop: '16px' }, onclick: async () => {
        const quiz = { ...Object.fromEntries(COLOR_QUIZ.map(q => [q.id, null])), ...answers }; // efface les réponses d'un ancien test
        await saveBody({ season, season12: s12, skin: answers.skin, undertone, refined: true, quiz }); close(); toast(`Colorimétrie enregistrée : ${SEASON12[s12].label}`);
      } }, 'Enregistrer'),
      h('button.btn.ghost.block', { type: 'button', onclick: () => { step = 0; answers = {}; draw(close); } }, 'Refaire le questionnaire'),
    );
  };
  openSheet({ title: 'Colorimétrie', content: (b, close) => { b.append(box); draw(close); } });
}

/** Affiner la palette actuelle selon la carnation : montre la différence, ne change rien sans accord. */
export function refineCard() {
  const p = profile(), r = refinement(p);
  if (!r) return null;
  const names = (ids) => ids.map(c => COLOR[c].label.toLowerCase()).join(', ');
  return h('div.card.pad', { style: { marginTop: '12px' } },
    h('div.h3', 'Affiner selon votre carnation'),
    h('p.small.muted', { style: { margin: '4px 0 12px' } }, `Peau ${skinOf(p.skin).label.toLowerCase()}. Votre saison ne change pas.`),
    r.added.length ? [h('p.small', { style: { margin: '0 0 6px' } }, `En plus : ${names(r.added)}`), palette(r.added, 26)] : null,
    r.removed.length ? [h('p.small', { style: { margin: '12px 0 6px' } }, `En moins, au col : ${names(r.removed)}`), palette(r.removed, 26)] : null,
    h('button.btn.secondary.block', { type: 'button', style: { marginTop: '14px' }, onclick: async () => { await saveBody({ skin: skinOf(p.skin).id, refined: true }); toast('Palette affinée'); } }, 'Appliquer à ma palette'));
}

/* ---------------- Mensurations ---------------- */
export const cutOf = () => (store.settings().gender === 'femme' ? 'femme' : 'homme');
export function editMeasures() {
  const cur = body().measures || {}, inputs = {};
  openSheet({ title: 'Mensurations', content: (b, close) => fill(b,
    h('p.small.muted', 'En centimètres, avec un mètre ruban souple. Remplissez ce que vous voulez : chaque mesure ajoute des conseils.'),
    MEASURES.map(m => h('label.field', h('span', m.label), (inputs[m.id] = h('input.input', { type: 'number', inputmode: 'decimal', step: 'any', min: m.min, max: m.max, value: cur[m.id] || '', placeholder: 'cm' })), h('p.tiny.muted', { style: { margin: '4px 0 0' } }, m.how))),
    privacy(),
    h('button.btn.block', { type: 'button', style: { marginTop: '18px' }, onclick: async () => {
      const out = {};
      for (const m of MEASURES) {
        const v = parseFloat(inputs[m.id].value.replace(',', '.')) || null;
        if (v && (v < m.min || v > m.max)) { toast(`${m.label} : vérifiez la valeur (${m.min} à ${m.max} cm)`, 3500); inputs[m.id].focus(); return; }
        out[m.id] = v;
      }
      await saveBody({ measures: out }); close(); toast('Mensurations enregistrées');
    } }, 'Enregistrer')) });
}

/** Tailles, silhouette suggérée et retouches, d'après les mensurations. */
export function measuresBlock() {
  const b = body(), m = b.measures || {}, g = store.settings().gender;
  const cuts = g === 'mixte' ? ['homme', 'femme'] : [cutOf()];
  const line = (x) => h('div.row', { style: { padding: '9px 0', borderBottom: '1px solid var(--line)' } }, h('div.grow', h('div.small', x.label), h('div.tiny.muted', x.why)), h('strong', x.size));
  const any = Object.values(m).some(Boolean), sug = any && g !== 'mixte' ? morphoFrom(m, cuts[0]) : null, tips = any ? cuts.flatMap(c => fitTips(m, c, b.height)) : [];
  return [
    any ? cuts.map(c => { const l = sizes(m, c); return l.length ? h('div', { style: { marginBottom: '12px' } }, cuts.length > 1 ? h('div.eyebrow', { style: { marginTop: '8px' } }, c === 'homme' ? 'Coupes homme' : 'Coupes femme') : null, l.map(line)) : null; })
      : h('p.small', { style: { marginTop: 0 } }, 'Huit mesures au mètre ruban, et je vous donne votre taille de départ par type de vêtement, vos longueurs d’ourlet et les retouches utiles.'),
    any ? h('p.tiny.muted', 'Tailles de départ : chaque marque a son barème, vérifiez toujours le sien.') : null,
    tips.length ? h('ul.tips', { style: { marginTop: '12px' } }, [...new Set(tips)].map(t => h('li.small', t))) : null,
    sug && sug.id !== b.morpho ? h('div', { style: { marginTop: '12px' } }, h('p.small', `Vos mesures évoquent une silhouette ${MORPHO[sug.id].label} (${sug.why}).`),
      h('button.btn.secondary.block', { type: 'button', onclick: async () => { await saveBody({ morpho: sug.id }); toast('Morphologie enregistrée'); } }, 'Retenir cette silhouette')) : null,
    h('button.btn.secondary.block', { type: 'button', style: { marginTop: '12px' }, onclick: editMeasures }, any ? 'Modifier mes mesures' : 'Prendre mes mesures'),
    any ? h('div.advice', { style: { marginTop: '18px' } }, h('div.eyebrow', 'Chez le retoucheur'), TAILORING.map(x => h('div.adv-row', h('div.adv-k', x.k), h('div.small', x.v)))) : null,
  ];
}

/* ---------------- Préférences : budget, mode de vie, couleurs, marques, confort ---------------- */
export function editBudget() {
  openSheet({ title: 'Budget vestimentaire', content: (b, close) => b.append(
    h('p.small.muted', 'Le styliste en tient compte pour ses idées d’achat et ses conseils de qualité.'),
    h('div.list', BUDGETS.map(x => h('button.li', { type: 'button', onclick: async () => { await savePrefs({ budget: x.id }); close(); } },
      h('span.grow', h('div', x.label), h('div.tiny.muted', x.hint)), prefs().budget === x.id ? icon('check') : null)))) });
}

export function editLifestyle() {
  const sel = new Set(prefs().lifestyle || []);
  const wrap = h('div.chips.wrap');
  const draw = () => fill(wrap, ...LIFESTYLES.map(l => h('button.chip' + (sel.has(l.id) ? '.on' : ''), { type: 'button', onclick: () => { sel.has(l.id) ? sel.delete(l.id) : sel.add(l.id); draw(); } }, l.label)));
  draw();
  openSheet({ title: 'Mode de vie', content: (b, close) => b.append(
    h('p.small.muted', 'Plusieurs choix possibles : le styliste adapte ses tenues à votre quotidien.'), wrap,
    h('button.btn.block', { type: 'button', style: { marginTop: '18px' }, onclick: async () => { await savePrefs({ lifestyle: [...sel] }); close(); } }, 'Enregistrer')) });
}

export function editColorPrefs() {
  const liked = new Set(prefs().liked || []), avoided = new Set(prefs().avoided || []);
  const picker = (set, other) => {
    const wrap = h('div.swatches');
    const draw = () => fill(wrap, ...COLORS.map(c => h('button.swatch' + (set.has(c.id) ? '.on' : ''), { type: 'button', title: c.label, 'aria-label': c.label, 'aria-pressed': set.has(c.id), style: { background: c.hex },
      onclick: () => { if (set.has(c.id)) set.delete(c.id); else { set.add(c.id); other.delete(c.id); } redrawAll(); } })));
    draw();
    return { wrap, draw };
  };
  const a = picker(liked, avoided), v = picker(avoided, liked);
  const redrawAll = () => { a.draw(); v.draw(); };
  openSheet({ title: 'Mes couleurs', content: (b, close) => b.append(
    h('div.eyebrow', { style: { marginBottom: '8px' } }, 'Couleurs que j’aime porter'), a.wrap,
    h('div.eyebrow', { style: { margin: '18px 0 8px' } }, 'Couleurs que je ne porte jamais'), v.wrap,
    h('p.tiny.muted', { style: { marginTop: '12px' } }, 'Les couleurs évitées ne sont plus proposées (sauf si aucune autre pièce ne convient).'),
    h('button.btn.block', { type: 'button', style: { marginTop: '16px' }, onclick: async () => { await savePrefs({ liked: [...liked], avoided: [...avoided] }); close(); } }, 'Enregistrer')) });
}

function textPref(key, title, hint, placeholder) {
  const input = h('textarea.textarea', { rows: 3, placeholder, maxlength: 300 }, prefs()[key] || '');
  openSheet({ title, content: (b, close) => b.append(
    h('p.small.muted', hint), input,
    h('button.btn.block', { type: 'button', style: { marginTop: '16px' }, onclick: async () => { await savePrefs({ [key]: input.value.trim() }); close(); } }, 'Enregistrer')) });
}
export function editNeeds() {
  const sel = new Set(prefs().needs || []), wrap = h('div.list');
  const draw = () => fill(wrap, NEEDS.map(n => h('button.li', { type: 'button', 'aria-pressed': String(sel.has(n.id)), onclick: () => { sel.has(n.id) ? sel.delete(n.id) : sel.add(n.id); draw(); } }, h('span.grow', h('div', n.label), h('div.tiny.muted', n.hint)), sel.has(n.id) ? icon('check') : null)));
  draw();
  openSheet({ title: 'Besoins particuliers', content: (b, close) => b.append(
    h('p.small.muted', 'Chaque choix agit sur les tenues proposées. Le styliste se fie au nom, à la matière et aux détails de vos fiches.'), wrap, privacy(),
    h('button.btn.block', { type: 'button', style: { marginTop: '18px' }, onclick: async () => { await savePrefs({ needs: [...sel] }); close(); } }, 'Enregistrer')) });
}
export const editBrands = () => textPref('brands', 'Marques appréciées', 'Elles orientent le ton des conseils et les idées d’achat.', 'Ex. Ralph Lauren, COS, Sézane, New Balance…');
export const editComfort = () => textPref('comfort', 'Contraintes de confort', 'Ce que vous ne supportez pas ou devez éviter.', 'Ex. pas de cols serrés, pas de laine qui gratte, chaussures plates…');
