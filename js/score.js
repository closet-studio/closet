// SCORE D'UNE TENUE : calculé, explicable et reproductible.
// Mêmes pièces + même contexte + mêmes réglages = même note. Aucun hasard, aucun chiffre décoratif.
// Un critère sans donnée (coupe non renseignée, pas de météo…) est retiré du calcul et signalé, jamais inventé.
import { CAT, COLOR, STYLE, SEASON, FORMALITY_LABEL, colorFamily, formalityOf, warmthOf } from './data/catalog.js';
import { colorRule, materialRule, WEIGHTS, weightOf } from './data/rules.js';
import { tone } from './colorlab.js';
import { audit, accessoryType, isLoud } from './quality.js';
import { profile, paletteFor, personalScore } from './personal.js';
import { le, spoken, Cap as CapW } from './words.js';
import { outfitTaste, describeFeature } from './taste.js';

const slot = (it) => CAT[it.category]?.slot;
const lc = (s) => (s || '').toLowerCase();
export const colorName = (id) => lc(COLOR[id]?.label || id);
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const q = (it) => `« ${it.name} »`;
const REFINED = ['mediterraneen', 'old-money', 'quiet-luxury', 'elegant', 'business', 'casual-chic', 'minimaliste', 'soiree'];
const ACTIVE = ['sport', 'rando'];
const AREA = { outer: 3, top: 3, bottom: 3, onepiece: 5, suit: 5, shoes: 1.3 };
const bigAcc = (it) => ['echarpe', 'sac', 'couvre-chef'].includes(accessoryType(it));
const area = (it) => AREA[slot(it)] || (bigAcc(it) ? 0.9 : 0);

/** Compatibilité de deux couleurs, de -2 à 2, avec sa raison. */
export function colorPair(a, b) {
  const ca = a.colors?.[0], cb = b.colors?.[0];
  if (!ca || !cb) return null;
  const fa = colorFamily(ca), fb = colorFamily(cb), ta = tone(a), tb = tone(b);
  const label = ca === cb ? spoken(a) : `${spoken(a)} et ${spoken(b)}`;
  if (fa === fb) {
    const d = Math.abs(ta.L - tb.L), relief = a.material && b.material && a.material !== b.material;
    if (['noir', 'blanc'].includes(fa)) return { v: relief ? 1.4 : 0.8, label: `${colorName(fa)} sur ${colorName(fa)}`, why: relief ? 'deux matières différentes, ça évite l’effet plat' : 'variez les matières, sinon c’est plat' };
    return d >= 14 ? { v: 1.7, label: `deux tons de ${colorName(fa)}`, why: 'un clair et un foncé, ça marche' }
      : { v: relief ? 1.2 : 0.4, label: `${colorName(fa)} sur ${colorName(fa)}`, why: relief ? 'même couleur, matières différentes, ça se tient' : 'même couleur, même matière, c’est un peu plat' };
  }
  const r = colorRule(fa, fb);
  if (r) return { v: r.v, label, why: r.why, custom: r.custom };
  // Aucune règle écrite : calcul à partir des teintes
  const na = COLOR[fa]?.neutral || 0, nb = COLOR[fb]?.neutral || 0;
  if (na === 2 || nb === 2) return { v: 1, label, why: 'une couleur neutre laisse l’autre ressortir' };
  if (na || nb) return { v: 0.5, label, why: 'une couleur de base et une touche' };
  const dh = Math.abs(ta.h - tb.h) % 360, hd = Math.min(dh, 360 - dh);
  if (hd < 35) return { v: 0.6, label, why: 'deux couleurs proches' };
  if (hd > 150) return { v: ta.C > 35 && tb.C > 35 ? -1 : 0.3, label, why: 'deux couleurs opposées, l’une doit rester petite' };
  return { v: ta.C > 35 && tb.C > 35 ? -1.8 : -0.6, label, why: 'les deux ne vont pas ensemble' };
}

function pairsOf(list) { const out = []; for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) out.push([list[i], list[j]]); return out; }

function critColors(core, vis) {
  const ps = pairsOf(vis).map(([a, b]) => ({ a, b, r: colorPair(a, b), w: Math.min(area(a), area(b)) })).filter(p => p.r);
  if (!ps.length) return { na: 'couleurs non renseignées' };
  const avg = ps.reduce((s, p) => s + p.r.v * p.w, 0) / ps.reduce((s, p) => s + p.w, 0);
  const uniq = [...new Map([...ps].sort((x, y) => y.r.v * y.w - x.r.v * x.w).map(p => [p.r.label, p])).values()];
  const worst = [...ps].sort((x, y) => x.r.v - y.r.v)[0];
  const why = [`${cap(uniq[0].r.label)} : ${uniq[0].r.why}.`];
  if (worst.r.v < 0) why.push(`${cap(worst.r.label)} : ${worst.r.why}.`);
  else if (uniq[1] && uniq[1].r.v >= 1) why.push(`${cap(uniq[1].r.label)} : ${uniq[1].r.why}.`);
  return { value: clamp(52 + avg * 24 + (worst.r.v <= -1 ? -8 : 0)), why, best: uniq[0], worst };
}
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');

function critValues(core, p) {
  const tops = core.filter(i => slot(i) === 'top'), top = tops.find(i => CAT[i.category].layer === 'mid') || tops[0], bottom = core.find(i => slot(i) === 'bottom');
  const ts = core.map(tone).filter(Boolean);
  if (ts.length < 2) return { na: 'moins de deux couleurs connues' };
  const maxL = Math.max(...ts.map(t => t.L)), minL = Math.min(...ts.map(t => t.L));
  const black = core.every(i => ['noir', 'anthracite'].includes(colorFamily(i.colors?.[0]))), mats = new Set(core.map(i => i.material).filter(Boolean));
  if (maxL < 40) return black && mats.size >= 2 ? { value: 80, why: [`Tout en foncé, avec ${mats.size} matières différentes. Ça tient.`] } : { value: 52, why: ['Tout est foncé. Ajoutez une pièce claire.'] };
  if (minL > 78) return { value: mats.size >= 2 ? 86 : 66, why: ['Tout est clair.'] };
  if (!top || !bottom) return { value: maxL - minL > 35 ? 88 : 72, why: [`${Math.round(maxL - minL)} points d’écart entre la pièce la plus claire et la plus foncée.`] };
  const a = tone(top), b = tone(bottom), d = Math.abs(a.L - b.L), dir = a.L > b.L ? 'haut clair, bas foncé' : 'haut foncé, bas clair';
  const small = p?.stature === 'petite' && d > 50;
  if (d >= 40) return { value: small ? 88 : 96, why: [`${CapW(dir)} : bien contrasté (${Math.round(d)} points d’écart).${small ? ' Rentrez le haut, sinon ça vous raccourcit.' : ''}`] };
  if (d >= 25) return { value: 90, why: [`${CapW(dir)} (${Math.round(d)} points d’écart).`] };
  if (d <= 12) return { value: 84, why: [`Haut et bas aussi foncés l’un que l’autre (${Math.round(d)} points d’écart) : ça allonge.`] };
  return { value: 64, why: [`Haut et bas trop proches sans être pareils (${Math.round(d)} points d’écart).`] };
}

function critTones(vis) {
  const ts = vis.map(i => ({ i, t: tone(i) })).filter(x => x.t);
  if (!ts.length) return { na: 'couleurs non renseignées' };
  const warm = ts.filter(x => x.t.undertone === 'chaud'), cold = ts.filter(x => x.t.undertone === 'froid'), vivid = ts.filter(x => x.t.C >= 45);
  const why = []; let v;
  if (warm.length && cold.length) {
    const rs = warm.flatMap(a => cold.map(b => colorPair(a.i, b.i).v)), ok = rs.reduce((s, x) => s + x, 0) / rs.length;
    v = ok >= 1 ? 88 : ok >= 0.3 ? 70 : 42;
    why.push(ok >= 1 ? `Chaud (${colorName(warm[0].i.colors[0])}) et froid (${colorName(cold[0].i.colors[0])}) vont bien ensemble.` : `${CapW(le(warm[0].i))} tire vers le chaud, ${le(cold[0].i)} vers le froid. Ça se voit.`);
  } else if (warm.length || cold.length) { v = 94; why.push(`Que des tons ${warm.length ? 'chauds' : 'froids'}, ça se tient.`); }
  else { v = 82; why.push('Que des neutres, rien ne jure.'); }
  if (vivid.length > 1) { v -= 38; why.push(`${vivid.length} couleurs vives, c’est trop : ${vivid.map(x => colorName(x.i.colors[0])).join(', ')}.`); }
  else if (vivid.length === 1) why.push(`Une seule couleur vive : ${colorName(vivid[0].i.colors[0])}.`);
  return { value: clamp(v), why };
}

const fabric = (i) => (i.material === 'technique' ? 'tissu technique' : i.material);
const inFabric = (i) => (i.category === 'jean' ? le(i) : `${le(i)} en ${fabric(i)}`);
const FABRICS = ['coton', 'lin', 'laine', 'cachemire', 'maille', 'denim', 'cuir', 'daim', 'soie', 'velours', 'tweed', 'polyester', 'technique'];
function critMaterials(vis, missing) {
  const known = vis.filter(i => FABRICS.includes(i.material));
  vis.filter(i => !i.material && slot(i) !== 'accessory').forEach(i => missing.push(`matière de ${q(i)}`));
  const ps = pairsOf(known).map(([a, b]) => ({ a, b, r: materialRule(a.material, b.material) || { v: 0, why: 'rien à signaler' }, w: Math.min(area(a), area(b)) || 0.5 }));
  if (!ps.length) return { na: 'matières non renseignées' };
  const avg = ps.reduce((s, p) => s + p.r.v * p.w, 0) / ps.reduce((s, p) => s + p.w, 0), kinds = new Set(known.map(i => i.material));
  const sorted = [...ps].sort((x, y) => y.r.v * y.w - x.r.v * x.w), best = sorted[0], worst = [...ps].sort((x, y) => x.r.v - y.r.v)[0];
  const say = (p) => p.a.material === p.b.material ? `${cap(p.a.material)} sur ${p.a.material} : ${p.r.why}.` : `${CapW(inFabric(p.a))}, ${inFabric(p.b)} : ${p.r.why}.`;
  const why = [say(best)];
  if (worst !== best && worst.r.v < 0) why.push(say(worst));
  else if (kinds.size === 1) why.push('Une seule matière, c’est un peu plat.');
  return { value: clamp(56 + avg * 23 + (kinds.size >= 3 ? 6 : kinds.size === 1 ? -10 : 0)), why, best, worst };
}

function critPatterns(items, ctx) {
  const loud = items.filter(isLoud), refined = REFINED.includes(ctx.style);
  if (!loud.length) return { value: 90, why: ['Aucun motif.'] };
  if (loud.length === 1) return { value: refined ? 80 : 100, why: [`Une seule pièce forte : ${le(loud[0])}.`] };
  return { value: loud.length === 2 ? 38 : 5, why: [`${loud.length} pièces fortes en même temps : ${loud.map(i => i.name).join(', ')}.`] };
}

const WIDE = ['ample', 'oversize'], NEAT = ['slim', 'ajustée'];
function critFits(core, missing) {
  const tops = core.filter(i => slot(i) === 'top'), top = tops.find(i => CAT[i.category].layer === 'mid') || tops[0], bottom = core.find(i => slot(i) === 'bottom'), outer = core.find(i => slot(i) === 'outer');
  if (!top || !bottom) return { na: 'pas de couple haut / bas à comparer' };
  [top, bottom].filter(i => !i.fit).forEach(i => missing.push(`coupe de ${q(i)}`));
  if (!top.fit || !bottom.fit) return { na: 'coupe non renseignée' };
  const t = top.fit, b = bottom.fit; let v, why;
  if (WIDE.includes(t) && WIDE.includes(b)) { v = 42; why = `Ample en haut et en bas, on se perd dedans.`; }
  else if (WIDE.includes(t)) { v = 92; why = `Haut ${t}, bas ${b} : équilibré.`; }
  else if (WIDE.includes(b)) { v = 93; why = `Bas ${b}, haut ${t} : équilibré.`; }
  else if (NEAT.includes(t) && NEAT.includes(b)) { v = 68; why = `Serré en haut et en bas. Une pièce droite irait mieux.`; }
  else { v = 87; why = t === b ? 'Coupe droite en haut et en bas, simple et nette.' : `Haut ${t}, bas ${b} : ça va ensemble.`; }
  const reasons = [why];
  if (outer && NEAT.includes(outer.fit) && tops.some(i => CAT[i.category].layer === 'mid' && warmthOf(i) >= 3)) { v -= 10; reasons.push(`${CapW(le(outer))} taille près du corps : vérifiez que ça ferme sur le pull.`); }
  return { value: clamp(v), why: reasons };
}

function critOccasion(core, ctx) {
  const fs = core.map(formalityOf), mean = fs.reduce((a, b) => a + b, 0) / fs.length, sd = Math.sqrt(fs.reduce((s, f) => s + (f - mean) ** 2, 0) / fs.length);
  const target = ctx.formality || STYLE[ctx.style]?.formality || null;
  const why = [];
  const hi = core[fs.indexOf(Math.max(...fs))], lo = core[fs.indexOf(Math.min(...fs))];
  let v = 100 - sd * 24;
  if (Math.max(...fs) - Math.min(...fs) >= 2) why.push(`Pas le même niveau : ${le(hi)} (${lc(FORMALITY_LABEL[formalityOf(hi)])}) et ${le(lo)} (${lc(FORMALITY_LABEL[formalityOf(lo)])}).`);
  else why.push(`Tout est au même niveau (${lc(FORMALITY_LABEL[Math.round(mean)])}).`);
  if (target) { const g = Math.abs(mean - target); v -= g * 16; if (g >= 0.8) why.push(`Un peu ${mean > target ? 'trop' : 'pas assez'} habillé pour l’occasion.`); }
  if (ctx.style && STYLE[ctx.style]) {
    const tagged = core.filter(i => i.styles?.includes(ctx.style)).length / core.length;
    v = v * 0.7 + (55 + tagged * 45) * 0.3;
    why.push(`${Math.round(tagged * core.length)} pièce${tagged * core.length > 1 ? 's' : ''} sur ${core.length} classée${tagged * core.length > 1 ? 's' : ''} « ${STYLE[ctx.style].label} » dans vos fiches.`);
  }
  return { value: clamp(v), why };
}

function critWeather(core, ctx) {
  if (ACTIVE.includes(ctx.style)) return { na: 'non noté pour le sport' };
  const why = []; let v = null;
  if (ctx.temp != null) {
    const have = core.filter(i => slot(i) !== 'shoes').reduce((s, i) => s + (slot(i) === 'bottom' ? Math.max(0, warmthOf(i) - 1) * 0.6 : Math.max(0, warmthOf(i))), 0);
    const need = clamp(7 - ctx.temp * 0.25, 0.3, 8.5), d = have - need;
    v = clamp(100 - Math.max(0, Math.abs(d) - 0.7) * (d < 0 ? 17 : 14));
    why.push(Math.abs(d) <= 1.4 ? `Bien pour ${Math.round(ctx.temp)} °C.` : d < 0 ? `Trop léger pour ${Math.round(ctx.temp)} °C. Ajoutez une couche.` : `Trop chaud pour ${Math.round(ctx.temp)} °C. Enlevez une couche.`);
  }
  const season = ctx.season;
  if (season) {
    const off = core.filter(i => i.seasons?.length && !i.seasons.includes(season));
    v = (v ?? 96) - off.length * 9;
    if (off.length) why.push(`Hors saison (${SEASON[season].label.toLowerCase()}) selon la fiche : ${off.map(i => i.name).join(', ')}.`);
    else if (ctx.temp == null) why.push(`Tout va pour la saison (${SEASON[season].label.toLowerCase()}).`);
  }
  if (v == null) return { na: 'ni météo ni saison indiquée' };
  if (ctx.rain) { const s = core.filter(i => ['daim', 'soie'].includes(i.material)); if (s.length) { v -= 35; why.push(`Pluie prévue : ${s.map(i => i.name).join(', ')} n’aime pas l’eau.`); } }
  return { value: clamp(v), why };
}

function critSkin(core, items, p) {
  const pal = paletteFor(p);
  if (!pal) return { na: 'colorimétrie non renseignée' };
  const warmSeason = ['printemps', 'automne'].includes(p.season);
  const rate = (i) => {
    const c = i.colors?.[0], t = tone(i); if (!c || !t) return null;
    if (pal.best.includes(c)) return 100; if (pal.avoid.includes(c)) return 28;
    return t.undertone === 'neutre' ? 62 : (t.undertone === 'chaud') === warmSeason ? 80 : 48;
  };
  const tops = core.filter(i => slot(i) === 'top'), face = tops.find(i => CAT[i.category].layer === 'mid') || tops[0] || core.find(i => ['onepiece', 'suit'].includes(slot(i)));
  const second = items.find(i => accessoryType(i) === 'echarpe') || core.find(i => slot(i) === 'outer');
  if (!face || rate(face) == null) return { na: 'pas de pièce près du visage' };
  const a = rate(face), b = second ? rate(second) : null, v = b == null ? a : a * 0.68 + b * 0.32;
  const why = [a >= 95 ? `${cap(colorName(face.colors[0]))} près du visage : ça vous va bien (${pal.label}).` : a < 40 ? `${cap(colorName(face.colors[0]))} près du visage : pas la meilleure couleur pour vous (${pal.label}).` : `${cap(colorName(face.colors[0]))} près du visage : correct pour vous (${pal.label}).`];
  if (b != null && b >= 95 && a < 95) why.push(`${CapW(le(second))} rattrape avec une couleur qui vous va.`);
  return { value: clamp(v), why };
}

function critBody(core, p) {
  if (!p?.morpho && !p?.silhouette && !p?.stature) return { na: 'taille, poids et morphologie non renseignés' };
  const only = { ...p, any: true, season: null, prefs: {} };
  const ds = core.map(i => ({ i, d: personalScore(i, only, {}) })).filter(x => Math.abs(x.d) >= 0.25);
  const sum = ds.reduce((s, x) => s + x.d, 0);
  const why = ds.sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 2).map(({ i, d }) => {
    const how = i.fit ? `coupe ${i.fit}` : lc(CAT[i.category].one);
    return d > 0 ? `${CapW(le(i))} (${how}) : bonne coupe pour vous.` : `${CapW(le(i))} (${how}) : pas la meilleure coupe pour vous.`;
  });
  if (!why.length) why.push('Rien à redire sur les coupes.');
  return { value: clamp(78 + sum * 22), why };
}

function critTaste(items) {
  const t = outfitTaste(items);
  if (!t) return { na: 'pas encore assez de retours de votre part' };
  const pos = t.hits.find(x => x[2] > 0.25), neg = t.hits.find(x => x[2] < -0.25);
  const why = [];
  if (pos) why.push(`Vous aimez ${describeFeature(pos[0], pos[1])}.`);
  if (neg) why.push(`Vous avez moins aimé ${describeFeature(neg[0], neg[1])}.`);
  if (!why.length) why.push(`Rien de marquant dans vos ${t.n} retours.`);
  return { value: clamp(64 + t.value * 46), why };
}

/** Contexte lisible et stable à partir d'un look (enregistré ou généré). */
export const contextOf = (o = {}) => ({ style: o.style || null, formality: o.ctx?.formality ?? null, temp: o.ctx?.temp ?? null, season: o.ctx?.season ?? null, rain: !!o.ctx?.rain, pieces: o.ctx?.pieces ?? null });

/**
 * Note complète. @returns {{ total, verdict, criteria: [{ id, label, weight, value, why }], skipped: [{ label, reason }], missing: string[], penalties: [{ msg, points }] }}
 */
export function scoreOutfit(items, ctx = {}) {
  const core = items.filter(i => slot(i) !== 'accessory');
  if (!core.length) return null;
  const p = ACTIVE.includes(ctx.style) ? null : profile();
  const vis = [...core, ...items.filter(i => slot(i) === 'accessory' && bigAcc(i))];
  const missing = [];
  const raw = {
    couleurs: critColors(core, vis), valeurs: critValues(core, p), tons: critTones(vis), matieres: critMaterials([...vis, ...items.filter(i => accessoryType(i) === 'ceinture')], missing),
    motifs: critPatterns(items, ctx), coupes: critFits(core, missing), occasion: critOccasion(core, ctx), meteo: critWeather(core, ctx),
    teint: p ? critSkin(core, items, p) : { na: 'non noté pour le sport' }, morpho: p ? critBody(core, p) : { na: 'non noté pour le sport' }, gouts: critTaste(items),
  };
  const criteria = [], skipped = [];
  for (const id of Object.keys(WEIGHTS)) {
    const r = raw[id], weight = weightOf(id);
    if (r.na) skipped.push({ label: WEIGHTS[id].label, reason: r.na });
    else if (weight > 0) criteria.push({ id, label: WEIGHTS[id].label, weight, value: Math.round(r.value), why: r.why, best: r.best, worst: r.worst });
  }
  const W = criteria.reduce((s, c) => s + c.weight, 0) || 1;
  const base = criteria.reduce((s, c) => s + c.value * c.weight, 0) / W;
  const penalties = audit(items, { style: ctx.style, formality: ctx.formality, pieces: ctx.pieces, temp: ctx.temp, season: ctx.season }).issues.map(i => ({ msg: i.msg, points: i.level === 'grave' ? 18 : 5, level: i.level }));
  const has = (s) => core.some(i => slot(i) === s);
  if (!has('shoes')) penalties.push({ msg: 'Pas de chaussures dans la tenue.', points: 10, level: 'maladresse' });
  if (!has('suit') && !has('onepiece') && (!has('top') || !has('bottom'))) penalties.push({ msg: has('top') ? 'Il manque un bas.' : 'Il manque un haut.', points: 14, level: 'maladresse' });
  const total = Math.round(clamp(base - penalties.reduce((s, x) => s + x.points, 0)));
  return { total, base: Math.round(base), verdict: verdictOf(total), criteria, skipped, missing: [...new Set(missing)], penalties };
}
export const verdictOf = (t) => (t >= 88 ? 'Très bien' : t >= 78 ? 'Bien' : t >= 66 ? 'Correct' : t >= 50 ? 'À ajuster' : 'À revoir');

/** Version courte pour classer des milliers de combinaisons : couleurs + matières uniquement (échelle -2 à 2). */
export function quickPairs(items) {
  let s = 0, w = 0;
  for (const [a, b] of pairsOf(items)) {
    const k = Math.min(area(a), area(b)) || 0.4, c = colorPair(a, b);
    if (c) { s += c.v * k; w += k; }
    const m = FABRICS.includes(a.material) && FABRICS.includes(b.material) ? materialRule(a.material, b.material) : null;
    if (m) { s += m.v * k * 0.7; w += k * 0.7; }
  }
  return w ? s / w : 0;
}
