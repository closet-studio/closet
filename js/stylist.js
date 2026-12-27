// Moteur de stylisme local, fondé sur des règles (aucune IA payante).
// Il n'utilise QUE les pièces réellement présentes dans le dressing.
import { outfitName, le } from './words.js';
import { CAT, COLOR, STYLE, OCCASION, FORMALITY_LABEL, currentSeason, seasonFromTemp, SLOT_LABEL, colorFamily, formalityOf, warmthOf, DRESSY_SHOES } from './data/catalog.js';
import { paletteAnalysis } from './colors.js';
import { audit, accessoryType } from './quality.js';
import { critique } from './artdirector.js';
import * as store from './store.js';
import { scoreOutfit, contextOf, quickPairs } from './score.js';
import { needScore } from './needs.js';
import { wearingAdvice } from './advice.js';
import { itemTaste, model as tasteModel, isRefused, hasBannedPair } from './taste.js';
import { profile as personalProfile, personalScore, personalComboScore } from './personal.js';

/* ---------- Aléatoire reproductible ---------- */
export function rng(seed) {
  let a = typeof seed === 'number' ? seed : [...String(seed)].reduce((s, c) => (s * 31 + c.charCodeAt(0)) | 0, 7);
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const slotOf = (it) => CAT[it.category]?.slot;
const primary = (it) => colorFamily(it.colors?.[0]); // nuance ramenée à sa couleur de base (chocolat → marron)
const lower = (s) => (s || '').toLowerCase();
const daysSince = (iso) => (iso ? (Date.now() - new Date(iso + 'T12:00:00').getTime()) / 864e5 : Infinity);
/**
 * Bas sans passants de ceinture : short de bain, short de sport, jogging, taille élastique ou à cordon.
 * Se règle aussi depuis la fiche (« taille élastique » ou « cordon » dans les caractéristiques ou les notes).
 */
function noBeltLoops(it) {
  if (['robe', 'combinaison', 'jupe'].includes(it.category)) return !/ceintur|passants/.test(`${lower(it.name)} ${lower(it.notes)} ${(it.features || []).join(' ').toLowerCase()}`);
  if (CAT[it.category]?.slot !== 'bottom') return false;
  const text = `${lower(it.name)} ${lower(it.notes)} ${(it.features || []).join(' ').toLowerCase()}`;
  if (/de bain|maillot|jogging|survêtement|survetement|legging|collant|cordon|élastique|elastique/.test(text)) return true;
  if (it.category === 'short' && (['technique', 'polyester'].includes(it.material) || it.styles?.some(x => ACTIVE.includes(x)))) return true;
  return false;
}

const SUMMER = ['mediterraneen', 'vacances'];
const REFINED = ['mediterraneen', 'old-money', 'quiet-luxury', 'elegant', 'business'];
/** Logo ou monogramme bien visible (GG, FF, imprimé de marque…), d'après le nom, les notes ou les caractéristiques. */
function hasLogo(it) {
  const t = `${lower(it.name)} ${lower(it.notes)} ${(it.features || []).join(' ').toLowerCase()}`;
  return /(^|[^a-z])(gg|ff)([^a-z]|$)|logo|monogram|imprimé de marque|bag bugs/.test(t);
}

/** Haut en maille (pull, polo en maille, cardigan…) : ne se superpose pas sous un pull. */
// (un polo ou t-shirt à manches courtes, même en maille piquée, se porte sous un pull)
const isKnit = (it) => !(['tshirt', 'polo', 'top'].includes(it.category) && !/manches? longues?/.test(lower(it.name))) && (['maille', 'laine', 'cachemire'].includes(it.material) || /maille|tricot|cardigan/.test(lower(it.name)));

/** Styles d'activité physique (tenues fonctionnelles, sans sac ni ceinture). */
const ACTIVE = ['sport', 'rando'];
const nameHas = (it, re) => re.test(lower(it.name) + ' ' + lower(it.notes));

/** Résout le contexte de génération (style, formalité, saison, météo). */
export function resolveContext(o = {}) {
  const s = store.settings();
  const occ = OCCASION[o.occasion];
  const style = o.style || occ?.style || s.favoriteStyles?.[0] || 'casual-chic';
  const temp = o.temp ?? null;
  return {
    style,
    occasion: o.occasion || null,
    formality: o.formality ?? occ?.formality ?? STYLE[style]?.formality ?? 3,
    season: o.season || (temp != null ? seasonFromTemp(temp) : currentSeason()),
    temp,
    rain: !!o.rain,
    // Pièces imposées : ancre d'une fiche et / ou pièces verrouillées dans le composeur
    locked: [...new Set([o.anchorId, ...(o.locked || [])].filter(Boolean))],
    count: o.count || 3,
    pieces: o.pieces ? Math.min(7, Math.max(3, +o.pieces)) : null,
    exclude: o.exclude || [],
    seed: o.seed ?? Date.now(),
    avoidDays: s.avoidRepeatDays || 10,
    gender: s.gender,
  };
}

/** Note individuelle d'une pièce dans un contexte. -Infinity = pièce exclue. */
function itemScore(it, ctx, rand) {
  const cat = CAT[it.category];
  if (!cat) return -Infinity;
  const st = STYLE[ctx.style];
  let sc = 0;
  const f = formalityOf(it);
  const df = Math.abs(f - ctx.formality);
  if (df >= 3) return -Infinity;
  sc -= df * 1.3;

  // Saison et température
  // En running, un short technique se porte toute l'année : la saison compte moins que l'activité
  if (it.seasons?.length && !it.seasons.includes(ctx.season) && !(ctx.style === 'sport' && it.styles?.includes('sport'))) sc -= ctx.temp != null ? 2.4 : 1.6;
  if (ctx.temp != null) {
    const w = warmthOf(it);
    if (ctx.temp >= 25 && w >= 2.5 && cat.slot !== 'shoes') return -Infinity;
    if (ctx.temp <= (ctx.style === 'sport' ? -20 : 8) && cat.slot === 'bottom' && it.category === 'short') return -Infinity;
    if (cat.slot === 'top' || cat.slot === 'onepiece') {
      const want = ctx.temp >= 24 ? 0 : ctx.temp >= 17 ? 1 : ctx.temp >= 10 ? 1.8 : 2.4;
      sc -= Math.abs(w - want) * 0.9;
    }
    if (cat.slot === 'bottom' && ['laine', 'tweed', 'velours', 'cachemire'].includes(it.material)) { if (ctx.temp >= 26) return -Infinity; if (ctx.temp >= 22) sc -= 3; }
    if (cat.slot === 'outer' && ctx.temp < 12 && !(ACTIVE.includes(ctx.style) && !it.styles?.includes(ctx.style))) sc += (warmthOf(it) - 1.5) * 1.5;
    if (it.material === 'lin' && ctx.temp < 12) sc -= 2;
    if (cat.slot === 'outer' && it.category === 'manteau' && ctx.temp >= 18) sc -= 3;
    if (it.category === 'bottes') { if (ctx.temp >= 22) return -Infinity; if (ctx.temp >= 18) sc -= 3; }
  }
  // Sandales : pieds nus, donc temps doux et sec
  if (it.category === 'sandales' && (ctx.rain || (ctx.temp != null ? ctx.temp < 17 : ['hiver', 'automne'].includes(ctx.season)))) return -Infinity;
  // Jupe ou robe très courte : ni par temps froid, ni dans un cadre habillé ou professionnel. Épaules nues : pas au froid ni au bureau.
  if (['jupe', 'robe'].includes(it.category) && nameHas(it, /mini|courte?(?![a-z])/)) { if (ctx.formality >= 4 || (ctx.temp != null ? ctx.temp < 10 : ctx.season === 'hiver')) return -Infinity; if (ctx.temp != null && ctx.temp < 16) sc -= 3; }
  if (cat.slot === 'top' && nameHas(it, /débardeur|bretelle|dos nu|bustier/)) { if (ctx.style === 'business' || (ctx.temp != null && ctx.temp < 12)) sc -= 5; }
  if (['escarpins', 'ballerines'].includes(it.category) && ACTIVE.includes(ctx.style)) return -Infinity;
  if (['jupe', 'robe', 'combinaison'].includes(it.category) && ACTIVE.includes(ctx.style) && !it.styles?.includes(ctx.style)) return -Infinity;
  const sport = ACTIVE.includes(ctx.style);
  if (it.category === 'short' && (ctx.temp != null ? ctx.temp < (ctx.style === 'sport' ? -20 : ctx.style === 'rando' ? 15 : 19) : (ctx.style !== 'sport' && ['hiver', 'automne'].includes(ctx.season)))) return -Infinity;
  // Short / maillot de bain : seulement pour les vacances ou la plage
  if (nameHas(it, /de bain/) && ctx.style !== 'vacances') return -Infinity;
  if (it.category === 'short' && (ctx.formality >= 4 || ['travail', 'rdv-pro'].includes(ctx.occasion))) return -Infinity; // ni au bureau ni en entretien

  // Style
  const tagged = it.styles?.includes(ctx.style);
  const aff = st?.cats[it.category] || 0;
  sc += (tagged ? 2.6 : 0) + aff * 0.9;
  if (!tagged && aff === 0) sc -= 1.4;
  if (st?.colors.includes(primary(it))) sc += 0.9;
  if (st?.materials.includes(it.material)) sc += 0.7;
  if (!sport && it.styles?.length && it.styles.every(s => ACTIVE.includes(s))) sc -= 5;
  // Running ≠ rando : une pièce réservée à l'une n'est pas proposée pour l'autre
  // (exception : en rando, les vêtements techniques de running conviennent)
  if (sport && it.styles?.length && it.styles.every(s => ACTIVE.includes(s)) && !tagged && !(ctx.style === 'rando' && it.styles.includes('sport') && it.material === 'technique')) sc -= 4;
  // Pièce explicitement associée à des styles éloignés (ex. bottes de randonnée streetwear pour une soirée)
  if (!tagged && it.styles?.length && st) {
    const gap = Math.min(...it.styles.map(id => Math.abs((STYLE[id]?.formality ?? st.formality) - st.formality)));
    if (gap >= 2) sc -= 1.8 * (gap - 1);
  }
  // En sport : bas techniques (short, jogging) plutôt que jean ou pantalon de ville
  // Running / rando : les vêtements de ville ne servent qu'en dernier recours
  // Pièce de vacances / Méditerranée (short Polo, chino…) : jamais pour le sport ou la randonnée
  if (sport && !tagged && it.styles?.some(x => SUMMER.includes(x)) && !it.styles.some(x => ACTIVE.includes(x))) return -Infinity;
  if (sport && !tagged && cat.slot !== 'accessory') {
    if (ctx.style === 'sport' && cat.slot === 'outer') return -Infinity; // pas de doudoune ni de blouson pour courir
    sc -= cat.slot === 'outer' ? 6 : 4;
  }
  if (sport && cat.slot === 'shoes' && !tagged) { if (ctx.style === 'sport' && it.category !== 'baskets') return -Infinity; sc -= 5; }
  // Running / salle : haut technique respirant de préférence (pas un maillot de supporter en coton)
  if (ctx.style === 'sport' && cat.slot === 'top' && it.material !== 'technique') sc -= 2.5;
  // Rando : couches techniques ; pas de daim ni de cuir lisse en sentier
  if (ctx.style === 'rando' && cat.slot !== 'accessory' && ['daim', 'cuir', 'soie', 'velours'].includes(it.material)) sc -= 4;

  // Aucune veste quand il fait chaud, sauf un blazer pour une occasion habillée
  if (cat.slot === 'outer' && ctx.temp >= 24 && !(/blazer/i.test(it.name) && ctx.formality >= 3)) return -Infinity;

  // Styles d'été (Méditerranée, vacances) : jamais de bottes, ni de baskets techniques (running, trail)
  if (SUMMER.includes(ctx.style)) {
    if (it.category === 'bottes') return -Infinity;
    if (cat.slot === 'shoes' && it.material === 'technique') sc -= 5;
    if (cat.slot === 'outer' && warmthOf(it) >= 2.5) return -Infinity;
  }
  // Styles raffinés : pas de logos voyants ni de pièces de sport
  if (REFINED.includes(ctx.style)) {
    if (hasLogo(it)) { if (cat.slot === 'accessory') return -Infinity; sc -= 3.5; }
    if (cat.slot === 'shoes' && /randonn|rando|trail|trek/.test(lower(it.name))) return -Infinity;
    if (cat.slot === 'shoes' && it.material === 'technique') sc -= 4;
  }

  // Météo
  if (ctx.rain) {
    if (it.material === 'daim' || it.material === 'soie') sc -= 6;
    else if (it.category === 'bottes') sc += 1.2;
  }
  // Rotation : éviter les pièces portées très récemment
  const ds = daysSince(it.lastWorn);
  if (ds < ctx.avoidDays) sc -= 1.6 * (1 - ds / ctx.avoidDays);

  return sc + rand() * 0.9;
}

function topK(list, k) { return list.sort((a, b) => b.s - a.s).slice(0, k); }

/** Génère plusieurs tenues complètes et expliquées. */
export function generateOutfits(options = {}) {
  const ctx = resolveContext(options);
  const rand = rng(ctx.seed);
  // Pièces vendues exclues ; `pool` sert à simuler un achat envisagé (jamais présenté comme possédé)
  const all = (options.pool || store.items()).filter(i => i.resale?.status !== 'vendu' && !(options.without || []).includes(i.id));
  const byId = new Map(all.map(i => [i.id, i]));
  const locked = ctx.locked.map(id => byId.get(id)).filter(Boolean);
  const isLocked = (id) => ctx.locked.includes(id);
  const lockedCore = locked.filter(i => slotOf(i) !== 'accessory'), lockedAcc = locked.filter(i => slotOf(i) === 'accessory');
  const taste = tasteModel();
  // « Trop habillé / trop décontracté » ajuste le quotidien, jamais une occasion précise (mariage, entretien…)
  if (options.formality == null && (!ctx.occasion || ctx.occasion === 'quotidien')) ctx.formality = Math.max(1, Math.min(5, ctx.formality + taste.formalShift));
  const warm = ACTIVE.includes(ctx.style) || (ctx.temp != null && ctx.temp >= 20) ? 0 : taste.warmShift; // « trop froid » : couches plus chaudes, plus tôt dans la saison

  // Profil personnel (colorimétrie, morphologie, silhouette) — sauf pour les tenues de sport, purement fonctionnelles
  ctx.profile = ACTIVE.includes(ctx.style) ? null : personalProfile();
  const needs = store.settings().prefs?.needs, bias = options.bias; // rotation : ce qui a déjà été montré recule, ce qui dort avance
  const scored = all.map(it => {
    if (isLocked(it.id)) return { it, s: 6 };
    const base = itemScore(it, ctx, rand);
    return { it, s: base === -Infinity ? base : base + (bias?.get(it.id) || 0) + needScore(it, needs) + personalScore(it, ctx.profile, ctx) + itemTaste(it) * 1.6 + (warm && ['top', 'outer', 'onepiece'].includes(slotOf(it)) ? warm * (warmthOf(it) - 1.5) * 0.3 : 0) };
  }).filter(x => x.s > -Infinity);
  const by = (slot) => scored.filter(x => slotOf(x.it) === slot);
  const restrict = (slot, list) => {
    const l = lockedCore.filter(i => slotOf(i) === slot);
    if (!l.length) return list;
    const keep = list.filter(x => isLocked(x.it.id));
    // Une chemise verrouillée peut recevoir une maille par-dessus (et inversement) : on garde l'autre couche disponible
    if (slot === 'top' && l.length === 1) {
      const lay = CAT[l[0].category].layer;
      return [...keep, ...topK(list.filter(x => !isLocked(x.it.id) && CAT[x.it.category].layer !== lay), 5)];
    }
    return keep;
  };
  const cutTo = (list, k) => { const l = list.filter(x => isLocked(x.it.id)); return [...l, ...topK(list.filter(x => !isLocked(x.it.id)), Math.max(0, k - l.length))]; };
  const tops = cutTo(restrict('top', by('top')), 7);
  const bottoms = cutTo(restrict('bottom', by('bottom')), 6);
  const shoes = cutTo(restrict('shoes', by('shoes')), 5);
  const outers = cutTo(restrict('outer', by('outer')), 4);
  const suits = cutTo(restrict('suit', by('suit')), 2);
  const dresses = cutTo(restrict('onepiece', by('onepiece')), 3);
  const accessories = by('accessory');

  const wantOuter = ctx.rain || (ctx.temp != null ? ctx.temp < 18 + warm * 1.5 : ['automne', 'hiver'].includes(ctx.season)) || (ctx.formality >= 4 && (ctx.temp == null || ctx.temp < 27));
  const needOuter = ctx.temp != null ? ctx.temp < 12 + warm * 2 : ctx.season === 'hiver' && ctx.style !== 'sport';
  const wantLayer = ctx.temp != null ? ctx.temp < 13 + warm * 2 : ctx.season === 'hiver';

  const opt = (arr) => (arr.length ? arr : [null]);
  const combos = [];
  const push = (parts) => {
    const pieces = Object.values(parts).filter(Boolean).map(x => x.it);
    if (lockedCore.some(l => !pieces.some(p => p.id === l.id))) return;
    if (pieces.length < 2) return;
    if (hasBannedPair(pieces) && !hasBannedPair(locked)) return;
    if (!lockedCore.length && isRefused(pieces)) return;
    combos.push({ parts, score: comboScore(parts, ctx) });
  };

  // 1) Haut + bas (+ maille superposée) + chaussures (+ veste)
  const N = ctx.pieces;
  const hot = ctx.temp != null ? ctx.temp >= 26 : ctx.season === 'ete';
  const outerChoices = lockedCore.some(i => slotOf(i) === 'outer') ? outers : N
    ? (hot ? [null] : needOuter && N >= 4 ? opt(outers) : [null, ...outers])
    : wantOuter ? (needOuter ? opt(outers) : [...outers, null]) : [null, ...outers.slice(0, 1)];
  const layerOK = lockedCore.filter(i => slotOf(i) === 'top').length > 1 || wantLayer || (N >= 5 && (ctx.temp == null ? ctx.season !== 'ete' : ctx.temp < 22));
  for (const t of opt(tops)) for (const b of opt(bottoms)) {
    if (!t && !b) continue;
    for (const sh of opt(shoes)) for (const o of outerChoices) {
      push({ top: t, bottom: b, shoes: sh, outer: o });
      // Superposition : une pièce fine (chemise, t-shirt, polo en piqué) sous la maille — jamais deux mailles l'une sur l'autre
      if (layerOK && t && CAT[t.it.category].layer === 'base' && !isKnit(t.it)) {
        // En sport, la couche intermédiaire doit être prévue pour l'activité
        const mid = [...tops].sort((a, b) => isLocked(b.it.id) - isLocked(a.it.id)).find(x => CAT[x.it.category].layer === 'mid' && x.it.id !== t.it.id && (!ACTIVE.includes(ctx.style) || x.it.styles?.includes(ctx.style)));
        if (mid) push({ top: t, mid, bottom: b, shoes: sh, outer: o });
      }
    }
  }
  // 2) Costume + haut + chaussures
  for (const su of suits) for (const t of opt(tops.filter(x => ['chemise', 'polo', 'pull', 'tshirt', 'top', 'blouse'].includes(x.it.category)))) for (const sh of opt(shoes)) {
    push({ suit: su, top: t, shoes: sh, outer: needOuter ? outers.find(o => o.it.category === 'manteau') || null : null });
  }
  // 3) Robe + chaussures (+ veste)
  for (const d of dresses) for (const sh of opt(shoes)) for (const o of outerChoices) push({ onepiece: d, shoes: sh, outer: o });

  // Nombre de pièces visé : on favorise les bases dont la taille, complétée d'accessoires, l'atteint
  if (N) {
    const cap = accessoryCapacity(accessories, ctx);
    for (const c of combos) {
      const n = Object.values(c.parts).filter(Boolean).length;
      c.score -= Math.max(0, n - N) * 12 + Math.max(0, N - n - cap) * 4 + Math.max(0, N - n - 2) * 0.6;
    }
  }
  // Sélection avec diversité
  combos.sort((a, b) => b.score - a.score);
  const chosen = [];
  const excludeKeys = new Set(ctx.exclude);
  const pool = combos.slice(0, 400);
  const want = ctx.count;
  ctx.count = want * 3;
  while (chosen.length < ctx.count && pool.length) {
    let bestI = -1, best = -Infinity;
    for (let i = 0; i < pool.length; i++) {
      const c = pool[i];
      const ids = coreIds(c.parts);
      let s = c.score;
      if (excludeKeys.has(ids.join('|'))) s -= 6;
      for (const ch of chosen) s -= coreIds(ch.parts).filter(id => ids.includes(id) && !isLocked(id)).length * 2.2;
      if (s > best) { best = s; bestI = i; }
    }
    const c = pool.splice(bestI, 1)[0];
    chosen.push(c);
  }
  ctx.count = want;
  rand();
  const fin = chosen.map((c, i) => ({ c, o: finalize(c, ctx, accessories, rand, i, lockedAcc) }));
  const list = (o) => o.itemIds.map(id => byId.get(id));
  for (const x of fin) x.q = scoreOutfit(list(x.o), contextOf(x.o));
  // Les tenues sans faute grave passent devant, puis la meilleure note calculée
  const grave = (x) => x.q.penalties.some(p => p.level === 'grave');
  // Besoins particuliers : ils pèsent aussi sur le classement final, pas seulement sur le choix des pièces
  const fits = (x) => (needs?.length ? Object.values(x.c.parts).filter(Boolean).reduce((a, v) => a + (isLocked(v.it.id) ? 0 : needScore(v.it, needs)), 0) * 3 : 0);
  // Vos refus explicites pèsent aussi ici : sinon la note d'ensemble les effacerait
  const yours = (x) => Object.values(x.c.parts).filter(Boolean).reduce((a, { it }) => a - (isLocked(it.id) ? 0 : 4 * Math.min(3, taste.named.get(it.id) || 0)) + (warm && ['top', 'outer', 'onepiece'].includes(slotOf(it)) ? warm * warmthOf(it) * 0.5 : 0), 0);
  const rank = (x) => x.q.total + fits(x) + yours(x);
  fin.sort((a, b) => grave(a) - grave(b) || rank(b) - rank(a));
  // Diversité : jamais deux propositions identiques à une seule pièce près tant qu'il existe mieux à montrer
  const keep = [];
  const body = (x) => Object.values(x.c.parts).filter(Boolean).map(v => v.it.id).filter(id => !isLocked(id));
  for (const x of fin) {
    if (keep.length >= want) break;
    const ids = body(x);
    if (!keep.some(k => { const o = body(k); return ids.filter(id => o.includes(id)).length >= Math.max(1, Math.min(ids.length, o.length) - 1); })) keep.push(x);
  }
  for (const x of fin) { if (keep.length >= want) break; if (!keep.includes(x)) keep.push(x); }
  const said = new Set(); // une même recommandation n'est pas répétée d'une proposition à l'autre
  return { ctx, outfits: keep.map((x, i) => ({
    ...x.o,
    harmony: x.q.total,
    ...(grave(x) ? { grave: true } : {}),
    explanation: explain(x.c, x.o, x.q, list(x.o), ctx, said),
    name: outfitName(list(x.o)),
    // Avis du directeur artistique : ce qui fonctionne, et la meilleure amélioration possible avec le dressing
    ...(options.pool ? {} : { critique: critique(list(x.o), { style: ctx.style, formality: ctx.formality, season: ctx.season, pieces: ctx.pieces, temp: ctx.temp }) }),
  })) };
}

function coreIds(parts) { return ['top', 'mid', 'bottom', 'shoes', 'suit', 'onepiece'].map(k => parts[k]?.it.id).filter(Boolean).sort(); }

function comboScore(parts, ctx) {
  const pieces = Object.entries(parts).filter(([, v]) => v);
  const items = pieces.map(([, v]) => v.it);
  let s = pieces.reduce((a, [, v]) => a + v.s, 0) / Math.max(1, pieces.length) * 3;
  const pal = paletteAnalysis(items.flatMap(i => [i.colors?.[0]]));
  s += pal.score * 0.8 + quickPairs(items) * 2.4;
  // Relecture « styliste expert » des pièces principales
  s -= audit(items, { style: ctx.style, formality: ctx.formality, pieces: 1, temp: ctx.temp, season: ctx.season }).score;
  s += personalComboScore(items, ctx.profile);
  const fs = items.map(formalityOf);
  const mean = fs.reduce((a, b) => a + b, 0) / fs.length;
  s -= Math.sqrt(fs.reduce((a, f) => a + (f - mean) ** 2, 0) / fs.length) * 1.4;

  const { top, mid, bottom, shoes, outer, suit, onepiece } = Object.fromEntries(pieces.map(([k, v]) => [k, v.it]));
  // Pièces manquantes : un look incomplet est moins bien noté mais reste possible.
  if (!shoes) s -= 3;
  if (!suit && !onepiece && (!top || !bottom)) s -= 4;
  if ((ctx.temp != null ? ctx.temp < 12 : ctx.season === 'hiver' && ctx.style !== 'sport') && !outer) s -= 2.5;

  // Règles de stylisme
  if (top && bottom) {
    if (primary(top) === 'denim' && primary(bottom) === 'denim') s -= 1.6;
    if (primary(top) === primary(bottom) && !(COLOR[primary(top)]?.neutral >= 1)) s -= 1.5;
    const ft = top.fit, fb = bottom.fit;
    if (['ample', 'oversize'].includes(ft) && ['ample', 'oversize'].includes(fb)) s -= 1;
    if (['ample', 'oversize'].includes(ft) && ['slim', 'ajustée', 'droite'].includes(fb)) s += 0.5;
  }
  if (shoes) {
    if (bottom?.category === 'short' && shoes.category === 'bottes') s -= 3;
    if (suit && shoes.category === 'baskets' && !['casual-chic', 'streetwear', 'minimaliste'].includes(ctx.style)) s -= 2.2;
    if (ctx.formality >= 4 && shoes.category === 'baskets') s -= 1.5;
    if (ctx.formality >= 4 && ['noir', 'marron', 'bordeaux', 'camel'].includes(primary(shoes))) s += 0.6;
    if (ctx.formality <= 2 && shoes.category === 'chaussures' && bottom?.category === 'short' && ctx.style !== 'mediterraneen') s -= 0.8;
  }
  if (top?.category === 'sweat' && (outer?.category === 'manteau' && formalityOf(outer) >= 4)) s -= 0.6;
  if (mid && outer?.category === 'veste' && mid.category === 'sweat' && formalityOf(outer) >= 4) s -= 1;
  if (STYLE[ctx.style]?.mono && pal.accents.length === 0) s += 1;
  // Veste trop habillée sur un haut très décontracté (ex. blazer sur sweat)
  if (outer && top && formalityOf(outer) - formalityOf(top) >= 2 && outer.category === 'veste') s -= 1.4;
  // Par grand froid, une veste seule ne suffit pas sans maille
  if (ctx.temp != null && ctx.temp < 9 && outer?.category === 'veste' && !mid && CAT[top?.category]?.layer !== 'mid') s -= 1.6;
  if (ctx.rain && outer) s += 0.8;

  // Éviter de reporter une association déjà portée récemment
  const key = coreIds(parts).join('|');
  for (const h of store.wornHistory()) {
    if (daysSince(h.date) > ctx.avoidDays * 2) break;
    if ([...h.itemIds].sort().filter(id => key.includes(id)).length >= 3) s -= 3;
  }
  return s;
}

/**
 * @param {number|null} limit  nombre exact d'accessoires voulu (tenue en N pièces) ; null = choix libre (3 max)
 */
/**
 * Accord ceinture / chaussures : en cuir, même famille de couleur (noir avec noir, marron/camel avec marron/camel).
 * Avec des baskets blanches ou claires, la ceinture est libre.
 */
function beltMatch(belt, shoes) {
  const b = primary(belt), s = primary(shoes);
  const BLACK = ['noir', 'anthracite'], BROWN = ['marron', 'camel', 'beige', 'bordeaux'];
  const fam = (c) => (BLACK.includes(c) ? 'noir' : BROWN.includes(c) ? 'marron' : 'autre');
  if (b === s) return 1.5;
  if (fam(b) === fam(s) && fam(b) !== 'autre') return 1;
  if (['blanc', 'ecru', 'gris-clair'].includes(s)) return 0;
  if (fam(b) !== 'autre' && fam(s) !== 'autre') return -Infinity; // ceinture noire + chaussures marron, ou l'inverse : jamais
  return -0.8;
}

function pickAccessories(core, ctx, accessories, rand, limit = null, forced = []) {
  const cands = []; // { it, s, ok } — ok = choisi d'office en mode libre
  const colors = core.map(primary);
  const harmony = (a) => paletteAnalysis([...colors, primary(a)]).score;
  const shoes = core.find(i => CAT[i.category].slot === 'shoes');
  const watches = accessories.filter(a => a.it.category === 'montre');
  if (watches.length) {
    const w = watches.sort((a, b) => b.s - a.s)[0];
    cands.push({ it: w.it, s: w.s + 1, ok: ctx.formality >= 3 || ['elegant', 'business', 'old-money', 'quiet-luxury', 'casual-chic', 'soiree'].includes(ctx.style) });
  }
  const extras = accessories.filter(a => a.it.category === 'accessoire').filter(a => {
    const it = a.it;
    if (nameHas(it, /lunette|solaire/) && (ctx.rain || (ctx.temp != null ? ctx.temp < 15 : !['ete', 'printemps'].includes(ctx.season)))) return false;
    if (nameHas(it, /écharpe|echarpe|bonnet|gant|foulard en laine/) && (SUMMER.includes(ctx.style) || (ctx.temp == null ? ctx.season !== 'hiver' : ctx.temp > 11))) return false;
    if (nameHas(it, /cravate|noeud/) && ctx.formality < 4) return false;
    // Casquette, chapeau : seulement en style décontracté et par temps doux ; pas en sport sauf si prévue pour
    if (nameHas(it, /casquette|chapeau|bob(?![a-z])|panama/)) {
      if (!['casual', 'streetwear', 'vacances', 'mediterraneen', 'sport', 'rando'].includes(ctx.style)) return false;
      if (ACTIVE.includes(ctx.style) && !it.styles?.includes(ctx.style)) return false;
      if (ctx.temp != null && ctx.temp < 14) return false;
    }
    // Pas de ceinture sur un short ou un bas de sport
    if (nameHas(it, /ceinture/) && (ACTIVE.includes(ctx.style) || core.some(noBeltLoops))) return false;
    return true;
  }).map(a => {
    let s = a.s + harmony(a.it);
    if (nameHas(a.it, /ceinture/) && shoes) s += beltMatch(a.it, shoes);
    if (nameHas(a.it, /écharpe|echarpe|bonnet|gant/) && ctx.temp != null && ctx.temp < 8) s += 2;
    if (nameHas(a.it, /cravate/) && ctx.formality >= 4) s += 1.5;
    return { it: a.it, s };
  }).sort((a, b) => b.s - a.s);
  // Une ceinture (assortie aux chaussures de préférence) + un autre accessoire (écharpe, lunettes…)
  // Couvre-chef : un look sur deux environ, pour ne pas le systématiser
  for (const e of extras) if (nameHas(e.it, /casquette|chapeau|bob(?![a-z])|panama/)) e.s -= rand() < 0.5 ? 99 : 0.5;
  extras.sort((a, b) => b.s - a.s);
  const belt = extras.find(e => nameHas(e.it, /ceinture/) && e.s > -Infinity);
  const other = extras.find(e => !nameHas(e.it, /ceinture/));
  for (const e of [belt, other]) if (e) cands.push({ ...e, ok: e.s > 0 });
  // Bijoux : au plus deux, jamais en sport, plus présents quand la tenue s'habille
  if (!ACTIVE.includes(ctx.style)) {
    const seen = new Set(), dressy = ctx.formality >= 3 || ['soiree', 'elegant'].includes(ctx.style);
    for (const j of accessories.filter(a => a.it.category === 'bijou').sort((a, b) => b.s - a.s)) { const k = accessoryType(j.it); if (seen.has(k) || seen.size >= 2) continue; seen.add(k); cands.push({ ...j, s: j.s + (dressy ? 0.8 : 0), ok: dressy ? j.s > -2 : j.s > 0.5 }); }
  }
  const bags = accessories.filter(a => a.it.category === 'sac' && !ACTIVE.includes(ctx.style)).map(a => ({ it: a.it, s: a.s + harmony(a.it) })).sort((a, b) => b.s - a.s);
  if (bags[0]) cands.push({ ...bags[0], ok: bags[0].s > 0.5 || rand() > 0.6 });
  // Accessoires supplémentaires (2e écharpe, lunettes…) : seulement pour atteindre un nombre de pièces demandé
  for (const e of extras) if (e !== belt && e !== other && !nameHas(e.it, /ceinture/)) cands.push({ ...e, ok: false });
  const actx = { style: ctx.style, formality: ctx.formality, pieces: limit != null ? limit : null, temp: ctx.temp };
  const base = audit(core, actx).score;
  const ordered = limit == null ? cands.filter(c => c.ok) : [...cands.filter(c => c.ok).sort((a, b) => b.s - a.s), ...cands.filter(c => !c.ok && c.s > -50).sort((a, b) => b.s - a.s)];
  const max = limit == null ? 3 : Math.max(0, limit);
  const picked = forced.map(it => ({ it, s: 99, ok: true })), types = new Set(forced.map(accessoryType));
  for (const c of ordered) {
    if (picked.length >= max) break;
    if (types.has(accessoryType(c.it))) continue;
    if (hasBannedPair([...core, ...picked.map(x => x.it), c.it]) && !hasBannedPair([...core, ...picked.map(x => x.it)])) continue;
    // Un accessoire qui crée une faute (deuxième pièce forte, logo, saison, ceinture mal assortie, surcharge) est écarté
    if (audit([...core, ...picked.map(x => x.it), c.it], actx).score > base) continue;
    picked.push(c);
  }
  return [...forced, ...cands.filter(c => picked.includes(c)).map(c => c.it)]; // pièces imposées, puis montre, ceinture, accessoire, sac
}

/** Nombre d'accessoires qu'on peut raisonnablement ajouter dans ce contexte (pour viser N pièces). */
function accessoryCapacity(accessories, ctx) {
  const active = ACTIVE.includes(ctx.style);
  const its = accessories.map(a => a.it);
  let n = its.some(i => i.category === 'montre') ? 1 : 0;
  if (!active) n += its.some(i => i.category === 'sac') ? 1 : 0;
  if (!active && its.some(i => nameHas(i, /ceinture/))) n += 1;
  if (!active) n += Math.min(2, new Set(its.filter(i => i.category === 'bijou').map(accessoryType)).size);
  n += Math.min(2, its.filter(i => i.category === 'accessoire' && !nameHas(i, /ceinture/)).length);
  return n;
}

function finalize(c, ctx, accessories, rand, index = 0, lockedAcc = []) {
  const p = Object.fromEntries(Object.entries(c.parts).filter(([, v]) => v).map(([k, v]) => [k, v.it]));
  const core = Object.values(p);
  const acc = pickAccessories(core, ctx, accessories, rand, ctx.pieces ? ctx.pieces - core.length : null, lockedAcc);
  return {
    itemIds: [...core, ...acc].map(i => i.id),
    roles: Object.fromEntries([...Object.entries(p).map(([k, v]) => [v.id, k]), ...acc.map(a => [a.id, 'accessory'])]),
    style: ctx.style, occasion: ctx.occasion,
    ctx: { formality: ctx.formality, temp: ctx.temp, season: ctx.season, rain: ctx.rain, pieces: ctx.pieces },
    key: coreIds(c.parts).join('|'),
  };
}


/** Explication propre à cette tenue : l'accord principal, la matière, puis les gestes de port et les alertes utiles. */
const shape = (t) => t.replace(/« [^»]+ »/g, '§').replace(/\([^)]*\)/g, '');
function explain(c, o, q, items, ctx, said = new Set()) {
  const p = Object.fromEntries(Object.entries(c.parts).filter(([, v]) => v).map(([k, v]) => [k, v.it]));
  const core = Object.values(p), out = [];
  const crit = (id) => q.criteria.find(x => x.id === id);
  // La raison la plus parlante encore non dite ; le teint n'est signalé ici que s'il pose question (le reste est dans l'analyse)
  for (const id of ['couleurs', 'matieres', 'teint']) { const x = crit(id); if (!x || (id === 'teint' && x.value >= 45)) continue; const t = x.why.find(y => !said.has(shape(y))); if (t) out.push(t); else if (id === 'couleurs') out.push(x.why[0]); }
  const tips = wearingAdvice(items, { ...ctx }, 9), fresh = tips.filter(t => !said.has(shape(t)));
  // La carte n'affiche que les deux premières phrases : pourquoi ça va ensemble, puis comment le porter
  const [first, ...rest] = (fresh.length ? fresh : tips.slice(0, 1)).slice(0, 3);
  if (first) out.splice(1, 0, first);
  out.push(...rest);
  out.forEach(t => said.add(shape(t)));
  if (!p.shoes) out.push('Vous n’avez pas de chaussures adaptées pour cette tenue.');
  if (ctx.style === 'sport' && ctx.temp != null && ctx.temp < 8 && p.bottom?.category === 'short') out.push(`Par ${Math.round(ctx.temp)} °C, ajoutez un collant de running sous le short et une couche à manches longues.`);
  if (ACTIVE.includes(ctx.style)) {
    const town = core.filter(i => !i.styles?.includes(ctx.style));
    if (town.length) out.push(`Faute de mieux dans votre dressing : ${town.map(le).join(', ')}. Il vous manque ${ctx.style === 'rando' ? 'un pantalon de randonnée ou une veste coupe-vent' : 'un jogging ou une veste de running légère'}.`);
  }
  if (ctx.pieces && items.length < ctx.pieces) out.push(`Pas assez de pièces qui vont ensemble pour aller jusqu’à ${ctx.pieces}. J’en propose ${items.length}.`);
  if (ctx.temp != null && ctx.temp < 12 && !p.outer && !p.suit && ctx.style !== 'sport') out.push(`Par ${Math.round(ctx.temp)} °C, prenez un manteau pour sortir.`);
  return [...new Set(out)];
}

/**
 * Remplacements possibles d'une pièce, classés par la note de la tenue obtenue.
 * @returns {{ item, score, delta }[]}
 */
export function alternatives(items, itemId, ctx = {}, max = 12) {
  const cur = items.find(i => i.id === itemId);
  if (!cur) return [];
  const sl = slotOf(cur), layer = CAT[cur.category].layer || '', base = scoreOutfit(items, ctx)?.total ?? 0;
  const type = sl === 'accessory' ? accessoryType(cur) : null;
  return store.items().filter(i => i.resale?.status !== 'vendu' && !items.some(x => x.id === i.id) && slotOf(i) === sl && (sl !== 'top' || items.filter(x => slotOf(x) === 'top').length < 2 || (CAT[i.category].layer || '') === layer)
    && (!type || type.startsWith('autre') || accessoryType(i) === type) && !hasBannedPair([...items.filter(x => x.id !== itemId), i]))
    .map(i => { const s = scoreOutfit(items.map(x => (x.id === itemId ? i : x)), ctx); return { item: i, score: s.total, delta: s.total - base }; })
    .sort((a, b) => b.score - a.score).slice(0, max);
}

/* ---------- La rédaction du jour : ne pas montrer deux fois la même chose ---------- */
const PRESENCE = { outer: 3, onepiece: 3, suit: 3, top: 2.4, bottom: 2.2, shoes: 0.8, accessory: 0.4 }; // ce que l'œil retient d'une tenue
const isoToday = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const presence = (id) => PRESENCE[slotOf(store.getItem(id) || {})] || 0;
const leadOf = (o) => ['outer', 'onepiece', 'suit', 'mid', 'top'].map(r => o.itemIds.find(id => o.roles?.[id] === r)).find(Boolean);
/** Pages déjà composées aujourd'hui pour les autres moments. Une sortie s'écarte des quatre pages du jour, jamais l'inverse. */
const CORE = ['travail', 'diner', 'weekend', 'sport'];
const pagesOf = (day, except) => Object.entries(store.settings().dayLooks || {}).filter(([m, o]) => m !== except && o?.date === day && (!CORE.includes(except) || CORE.includes(m))).map(([, o]) => o);
const pastOf = (day) => (store.settings().editions || []).map(e => ({ ...e, age: Math.round((new Date(day) - new Date(e.d)) / 864e5) })).filter(e => e.age > 0 && e.age <= 14);

/** Recul des pièces déjà montrées (aujourd'hui, puis les jours d'avant, de moins en moins) ; coup de pouce à celles qui dorment. */
function rotation(day, moment) {
  const out = new Map(), past = pastOf(day), known = new Set(past.flatMap(e => e.ids));
  for (const it of store.items()) {
    const w = PRESENCE[slotOf(it)] || 0; let v = 0;
    if (pagesOf(day, moment).some(o => o.itemIds.includes(it.id))) v -= w;
    let seen = 0; for (const e of past) if (e.ids.includes(it.id)) seen += (1 - (e.age - 1) / 14) * (e.m === moment ? 0.55 : 0.4);
    v -= w * Math.min(1.1, seen);
    if (!known.has(it.id) && daysSince(it.lastWorn) > 45) v += 0.6;
    if (v) out.set(it.id, v);
  }
  return out;
}

/** Même silhouette = même type de bas, même ampleur, avec ou sans veste. */
const outline = (o) => { const its = o.itemIds.map(store.getItem).filter(Boolean), b = its.find(i => ['bottom', 'onepiece', 'suit'].includes(slotOf(i))), t = its.find(i => slotOf(i) === 'top'); return [b?.category, b?.fit, t?.category, its.some(i => slotOf(i) === 'outer')].join(); };

/**
 * Choisit la page à montrer. La cohérence passe d'abord : seules les tenues sans faute, à moins de `margin` points
 * de la meilleure possible, sont en lice. La nouveauté ne départage que celles-là.
 */
function pickFresh(list, best, day, moment, margin = 8) {
  const ok = list.filter(o => !o.grave && o.harmony >= best - margin);
  if (!ok.length) return null;
  const pages = pagesOf(day, moment), past = pastOf(day);
  const fresh = (o) => {
    const lead = store.getItem(leadOf(o)); let s = o.harmony;
    for (const p of pages) {
      for (const id of o.itemIds) if (p.itemIds.includes(id)) s -= presence(id) * 5;
      const other = store.getItem(leadOf(p));
      if (lead && other) { if (primary(lead) === primary(other)) s -= 3; if (lead.material && lead.material === other.material) s -= 2; }
      if (outline(o) === outline(p)) s -= 2;
    }
    for (const e of past) if (e.age <= 7) for (const id of o.itemIds) if (e.ids.includes(id)) s -= presence(id) * (1 - (e.age - 1) / 7) * (id === lead?.id ? 1.8 : 0.7);
    return s;
  };
  return ok.map(o => [o, fresh(o)]).sort((a, b) => b[1] - a[1])[0][0];
}

/** Mémoire des propositions : quatre pages par jour, sur un mois environ. */
const remember = (day, moment, o, keep) => { const all = (store.settings().editions || []).filter(e => keep || e.d !== day || e.m !== moment); return [...all, { d: day, m: moment, ids: o.itemIds, roles: o.roles || {}, s: o.style || null }].slice(-140); };

/** Le dressing a grandi depuis cette tenue : un petit dressing profite de chaque ajout, un look sans chaussures se complète. */
const outgrown = (o) => { const its = store.items(); return its.length < 15 ? (o.n || 0) < its.length : !o.itemIds.some(id => CAT[store.getItem(id)?.category]?.slot === 'shoes') && its.some(i => CAT[i.category]?.slot === 'shoes'); };
const VOICE = 5; // change quand les textes changent : la tenue du jour enregistrée est alors réécrite
/** Tenue du jour, stable pendant la journée (régénérable). */
export async function dailyOutfit(weather, force = false) {
  const s = store.settings();
  const d = new Date();
  const today = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const existing = s.daily;
  const stillGood = (o) => o.ctx && !audit(o.itemIds.map(store.getItem), { style: o.style || s.favoriteStyles?.[0], temp: weather?.feels ?? null, season: o.ctx.season }).issues.some(i => i.level === 'grave');
  if (!force && existing?.date === today && existing.voice === VOICE && existing.itemIds.every(id => store.getItem(id)) && !outgrown(existing) && stillGood(existing)) return existing;
  const base = { style: s.favoriteStyles?.[0], occasion: 'quotidien', temp: weather?.feels ?? null, rain: weather?.rainSoon };
  const { outfits } = generateOutfits({
    ...base, bias: rotation(today, 'jour'), count: 10, seed: force ? Date.now() : today, exclude: force ? existing?.seen || [existing?.key].filter(Boolean) : [],
  });
  // « Autre tenue » doit se voir : on préfère une proposition dont le titre n'a pas encore été montré aujourd'hui
  const titles = (force && existing?.titles) || (force && existing ? [existing.name] : []);
  const top = generateOutfits({ ...base, count: 1, seed: today }).outfits[0], news = outfits.filter(x => !titles.includes(x.name));
  const o = pickFresh(news, top?.harmony ?? 0, today, 'jour', force ? 14 : 8) || (force && (news[0] || outfits[0])) || top || null;
  const daily = o ? { ...o, date: today, voice: VOICE, n: store.items().length, seen: [...(force ? existing?.seen || [existing?.key] : []), o.key].filter(Boolean).slice(-12), titles: [...titles, o.name].slice(-8) } : null;
  await store.saveSettings({ daily, ...(o ? { editions: remember(today, 'jour', o, force) } : {}) });
  return daily;
}

/** Finit la tenue avec les accessoires du dressing qui lui vont, selon les règles habituelles (type, saison, ceinture et chaussures). */
function finish(o, opt) {
  const core = o.itemIds.filter(id => o.roles?.[id] !== 'accessory'), want = ACTIVE.includes(o.style) ? 1 : 3;
  if (o.itemIds.length - core.length >= Math.min(2, want)) return o;
  const r = generateOutfits({ ...opt, locked: o.itemIds, pieces: core.length + want, count: 1 }).outfits[0];
  if (!r || !core.every(id => r.itemIds.includes(id)) || r.itemIds.some(id => r.roles[id] !== 'accessory' && !core.includes(id))) return o;
  return { ...o, itemIds: r.itemIds, roles: { ...r.roles, ...o.roles } };
}

/** Tenue proposée pour un moment (travail, dîner…), stable dans la journée. */
export async function occasionLook(occasion, weather, force = false) {
  const today = isoToday(), temp = weather?.feels ?? null;
  const cur = store.settings().dayLooks?.[occasion], same = cur?.date === today && (cur.voice === VOICE || (cur.voice === VOICE - 1 && !pagesOf(today, occasion).some(p => leadOf(p) === leadOf(cur))));
  const warm = (a, b) => (a == null) === (b == null) && Math.abs((a ?? 0) - (b ?? 0)) < 6;
  if (!force && same && !outgrown(cur) && warm(cur.forTemp, temp) && cur.itemIds.every(id => store.getItem(id) && store.getItem(id).resale?.status !== 'vendu')) {
    if (!(store.settings().editions || []).some(e => e.d === today && e.m === occasion)) await store.saveSettings({ editions: remember(today, occasion, cur) });
    return cur;
  }
  // « Une autre » change la pièce qu'on voit en grand, pas seulement le pantalon
  const headOf = (o) => o.itemIds.find(id => o.roles?.[id] === 'outer') || o.itemIds.find(id => ['mid', 'onepiece', 'suit'].includes(o.roles?.[id])) || o.itemIds.find(id => o.roles?.[id] === 'top');
  const bias = rotation(today, occasion);
  const run = (exclude, without = []) => generateOutfits({ occasion, without, bias, temp, rain: weather?.rainSoon, count: 12, seed: force ? Date.now() : `${today}-${occasion}`, exclude }).outfits;
  const seen = force && same ? cur.seen || [] : [], names = force && same ? cur.names || [] : [];
  const heads = force && same ? cur.heads || [headOf(cur)].filter(Boolean) : [];
  let list = run(seen, heads); if (!list.length && heads.length > 1) list = run(seen, heads.slice(-1)); if (!list.length) list = run(seen); if (!list.length && seen.length) list = run([]);
  // La meilleure tenue sans tenir compte de la rotation sert de repère : on ne descend jamais loin sous elle
  const top = generateOutfits({ occasion, temp, rain: weather?.rainSoon, count: 1, seed: `${today}-${occasion}` }).outfits[0], news = list.filter(x => !names.includes(x.name));
  const o = pickFresh(news, top?.harmony ?? 0, today, occasion, force ? 14 : 8) || (force && (news[0] || list[0])) || top || null;
  const look = o && { ...finish(o, { occasion, bias, temp, rain: weather?.rainSoon, seed: today }), date: today, voice: VOICE, n: store.items().length, forTemp: temp, seen: [...seen, o.key].slice(-12), names: [...names, o.name].slice(-8), heads: [...heads, headOf(o)].filter(Boolean).slice(-4) };
  await store.saveSettings({ dayLooks: { [occasion]: null } }); // les réglages sont fusionnés : on vide avant d'écrire
  if (look) await store.saveSettings({ dayLooks: { [occasion]: look }, editions: remember(today, occasion, look, force) });
  return look;
}

/** Analyse des manques du dressing (suggestions d'achat clairement signalées). */
export function wardrobeGaps() {
  const items = store.items();
  const has = (pred) => items.some(pred);
  const gaps = [];
  if (!has(i => ['tshirt', 'chemise'].includes(i.category) && ['blanc', 'ecru'].includes(primary(i)))) gaps.push('un haut blanc (t-shirt ou chemise), la base de toutes les tenues');
  if (!has(i => ['pantalon', 'jean'].includes(i.category) && ['marine', 'beige', 'anthracite', 'noir', 'denim'].includes(primary(i)))) gaps.push('un pantalon neutre (marine, beige ou jean brut)');
  if (!has(i => DRESSY_SHOES.includes(i.category))) gaps.push('une paire de chaussures de ville (mocassins ou derbies)');
  if (!has(i => i.category === 'baskets' && ['blanc', 'ecru'].includes(primary(i)))) gaps.push('des baskets blanches minimalistes');
  if (!has(i => i.category === 'veste')) gaps.push('une veste structurée (blazer bleu marine)');
  if (!has(i => i.category === 'manteau')) gaps.push('un manteau pour l’hiver (camel ou marine)');
  if (!has(i => i.category === 'pull')) gaps.push('un pull fin en laine mérinos ou cachemire');
  if (!has(i => i.category === 'montre')) gaps.push('une montre sobre pour finir les tenues');
  return gaps;
}

export { SLOT_LABEL };
