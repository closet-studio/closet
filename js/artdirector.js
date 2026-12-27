// L'ŒIL DU DIRECTEUR ARTISTIQUE : ce qui fonctionne, ce qui ne fonctionne pas, et comment faire mieux
// avec les pièces du dressing. Chaque avis repose sur une justification esthétique et technique.
import { CAT, COLOR, colorFamily } from './data/catalog.js';
import { paletteAnalysis } from './colors.js';
import { audit } from './quality.js';
import { profile, paletteFor } from './personal.js';
import * as store from './store.js';
import { le, du, Cap } from './words.js';

const slot = (it) => CAT[it.category]?.slot;
const lc = (s) => (s || '').toLowerCase();
const colorName = (id) => lc(COLOR[id]?.label || id);

// Familles de textures : un bel ensemble en associe au moins deux.
const TEXTURE = {
  coton: 'mat', lin: 'mat', polyester: 'lisse', technique: 'lisse', soie: 'brillant', cuir: 'brillant',
  denim: 'grain', laine: 'grain', maille: 'grain', tweed: 'grain', cachemire: 'velouté', daim: 'velouté', velours: 'velouté',
};
const hash = (str) => [...str].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const texOf = (it) => TEXTURE[it.material] || null;

function textureScore(core) {
  const t = new Set(core.map(texOf).filter(Boolean));
  return t.size >= 2 ? 1 : t.size === 1 ? -0.6 : 0;
}

/** Note d'ensemble utilisée pour comparer une tenue et ses variantes. */
function quality(items, ctx, pal) {
  const core = items.filter(i => slot(i) !== 'accessory');
  let s = paletteAnalysis(core.map(i => colorFamily(i.colors?.[0]))).score * 2;
  s += textureScore(core);
  s -= audit(items, ctx).score;
  if (pal) for (const i of core) if (['top', 'outer'].includes(slot(i))) { if (pal.best.includes(i.colors?.[0])) s += 0.6; else if (pal.avoid.includes(i.colors?.[0])) s -= 0.8; }
  for (const i of core) if (ctx.style && i.styles?.length && !i.styles.includes(ctx.style)) s -= 0.3;
  return s;
}

/**
 * Avis complet sur une tenue (générée ou composée à la main).
 * @returns {{ verdict: string, works: string[], fix: string[], better: string[] }}
 */
export function critique(items, ctx = {}) {
  const wardrobe = store.items();
  const core = items.filter(i => slot(i) !== 'accessory');
  const p = profile();
  const pal = paletteFor(p);
  const actx = { style: ctx.style, formality: ctx.formality, pieces: ctx.pieces, temp: ctx.temp, season: ctx.season };
  const works = [], fix = [], better = [];

  // Ce qui fonctionne
  const an = paletteAnalysis(core.map(i => colorFamily(i.colors?.[0])));
  // Valeurs (clair / foncé) : ce que l'œil lit en premier, avant même les couleurs
  const lum = (i) => { const hx = COLOR[i?.colors?.[0]]?.hex; if (!hx) return null; const n = parseInt(hx.slice(1), 16); return (((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) / 255; };
  const top = core.find(i => slot(i) === 'top'), bottom = core.find(i => slot(i) === 'bottom');
  const lt = lum(top), lb = lum(bottom);
  if (lt != null && lb != null) {
    const d = lt - lb;
    if (Math.abs(d) >= 0.45) works.push(`${d > 0 ? 'Haut clair, bas foncé' : 'Haut foncé, bas clair'}. Net.`);
    else if (Math.abs(d) <= 0.12) works.push('Haut et bas dans le même ton, ça allonge.');
  }
  if (!works.length && an.classic.length) works.push(`${Cap(an.classic[0])} : on ne se trompe pas.`);
  const tones = new Set(core.map(i => colorFamily(i.colors?.[0])));
  if (tones.size <= 2 && core.length >= 3) works.push('Deux couleurs seulement, c’est ce qui fait propre.');
  const tex = [...new Set(core.map(texOf).filter(Boolean))];
  if (tex.length >= 2) {
    const a = core.find(i => texOf(i) === tex[0]), b = core.find(i => texOf(i) === tex[1]);
    works.push(`${Cap(le(a))} et ${le(b)} n’ont pas la même matière, ça évite l’effet plat.`);
  }
  if (pal) { const face = core.find(i => slot(i) === 'top' && pal.best.includes(i.colors?.[0])); if (face) works.push(`${Cap(colorName(face.colors[0]))} près du visage, ça vous va.`); }

  // Ce qui ne fonctionne pas (relecture qualité)
  for (const i of audit(items, actx).issues) fix.push(i.msg);
  if (ctx.style && ctx.formality) {
    const off = core.find(i => i.styles?.length && !i.styles.includes(ctx.style) && (i.formality || 3) <= ctx.formality - 1 && !['shoes'].includes(slot(i)));
    if (off) fix.push(`${Cap(le(off))} fait plus décontracté que le reste.`);
  }
  if (tex.length === 1 && core.length >= 3) fix.push('Toutes les matières se ressemblent, c’est un peu plat.');

  // Comment faire mieux : meilleur échange possible avec une pièce du dressing
  const base = quality(items, actx, pal);
  let best = null;
  for (const cur of core) {
    const sl = slot(cur);
    const alts = wardrobe.filter(w => w.id !== cur.id && slot(w) === sl && !items.some(x => x.id === w.id)
      && Math.abs((w.formality || 3) - (cur.formality || 3)) <= 1
      && (!ctx.season || !w.seasons?.length || w.seasons.includes(ctx.season))
      && (CAT[w.category]?.layer || '') === (CAT[cur.category]?.layer || '')
      && (!ctx.style || !w.styles?.length || w.styles.includes(ctx.style)));
    for (const alt of alts) {
      const next = items.map(x => (x.id === cur.id ? alt : x));
      const q = quality(next, actx, pal);
      if (!best || q - base > best.gain) best = { cur, alt, gain: q - base, next };
    }
  }
  if (best && best.gain >= 0.8) {
    const before = audit(items, actx).issues.length, after = audit(best.next, actx).issues.length;
    const nextCore = best.next.filter(i => slot(i) !== 'accessory');
    const why = after < before ? 'ça règle le problème'
      : textureScore(nextCore) > textureScore(core) ? 'la matière change un peu'
        : pal && pal.best.includes(best.alt.colors?.[0]) && !pal.best.includes(best.cur.colors?.[0]) ? `${colorName(best.alt.colors[0])}, ça vous va mieux`
          : 'les couleurs vont mieux ensemble';
    better.push(`À la place ${du(best.cur)}, essayez « ${best.alt.name} » : ${why}.`);
  }

  // Une idée à laquelle on n'aurait pas pensé
  const accents = core.filter(i => (COLOR[colorFamily(i.colors?.[0])]?.neutral || 0) === 0);
  if (!accents.length && core.length >= 3 && tones.size <= 3 && !fix.length) {
    const owned = pal ? wardrobe.find(w => slot(w) === 'accessory' && pal.best.includes(w.colors?.[0]) && (COLOR[colorFamily(w.colors?.[0])]?.neutral || 0) === 0 && !items.some(x => x.id === w.id)) : null;
    if (owned) better.push(`Pour une touche de couleur : « ${owned.name} ».`);
    else if (pal) {
      const accentsPal = pal.best.filter(id => (COLOR[id]?.neutral || 0) === 0);
      const h = hash(items.map(i => i.id).join(''));
      const c = accentsPal[h % Math.max(1, accentsPal.length)];
      const how = ['elegant', 'business', 'soiree', 'old-money', 'quiet-luxury'].includes(ctx.style) ? 'une pochette ou une écharpe fine' : ['streetwear', 'casual', 'sport'].includes(ctx.style) ? 'des chaussettes ou une casquette' : 'des chaussettes ou un foulard';
      if (c && h % 3 !== 0) better.push(`Pour une touche de couleur : ${how}, en ${colorName(c)}.`);
    }
  }
  if (tex.length === 1 && !better.length) {
    const t = tex[0] === 'velouté' ? 'cuir lisse' : 'daim ou maille';
    better.push(`Ajoutez une pièce en ${t} pour casser l’uniformité.`);
  }

  const grave = audit(items, actx).issues.some(i => i.level === 'grave');
  const verdict = grave ? 'À revoir' : fix.length || better.some(b => b.startsWith('À la place')) ? 'Bien, à améliorer' : 'Rien à changer';
  return { verdict, works: works.slice(0, 2), fix, better: better.slice(0, 2) };
}
