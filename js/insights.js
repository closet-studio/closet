// ANALYSES DU DRESSING : doublons, pièces délaissées, coût par utilisation, statistiques, achat, valise, revente.
// Tout est calculé à partir des fiches et du calendrier ; ce qui n'est pas renseigné est signalé, jamais estimé en silence.
import * as store from './store.js';
import { CAT, COLOR, STYLE, colorFamily, warmthOf, seasonFromTemp } from './data/catalog.js';
import { tone, deltaE } from './colorlab.js';
import { scoreOutfit } from './score.js';
import { generateOutfits } from './stylist.js';
import { accessoryType, isLoud, isKnitLayer } from './quality.js';
import { needScore } from './needs.js';
import { profile, paletteFor } from './personal.js';

export const owned = () => store.items().filter(i => i.resale?.status !== 'vendu');
const slot = (it) => CAT[it.category]?.slot;
export const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const days = (iso) => Math.floor((Date.now() - new Date(iso + 'T12:00:00')) / 864e5);
export const euro = (n) => n.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: n % 1 ? 2 : 0 });

/* ---------------- Coût par utilisation ---------------- */
/** null si le prix n'est pas renseigné. `known` : nombre réel de ports notés. */
export function costPerWear(it) {
  if (!(it.price > 0)) return null;
  return { price: it.price, wears: it.wearCount || 0, cost: it.wearCount ? it.price / it.wearCount : null };
}

/* ---------------- Doublons potentiels ---------------- */
function printDistance(a, b) {
  if (!a || !b || a.length !== b.length) return null;
  let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(parseInt(a[i], 16) - parseInt(b[i], 16));
  return s / a.length; // 0 (identique) à 15
}
/** Ressemblance de deux pièces : 0 à 100, avec les raisons. */
export function similarity(a, b) {
  if (a.category !== b.category || a.id === b.id) return null;
  if (slot(a) === 'accessory' && accessoryType(a) !== accessoryType(b)) return null;
  const why = []; let s = 0;
  if (colorFamily(a.colors?.[0]) !== colorFamily(b.colors?.[0])) return null;
  const ta = tone(a), tb = tone(b), d = ta && tb ? deltaE(ta, tb) : 20;
  s += Math.max(0, 34 - d * 1.6); if (d < 8) why.push('même couleur');
  if (a.material && a.material === b.material) { s += 18; why.push(`même matière (${a.material})`); }
  if (a.fit && a.fit === b.fit) s += 6;
  const fa = isLoud(a), fb = isLoud(b); if (fa !== fb) s -= 22; else if (!fa) s += 8;
  const f = Math.abs((a.formality || 3) - (b.formality || 3)); s += f === 0 ? 8 : f === 1 ? 2 : -10;
  const sh = (a.styles || []).filter(x => b.styles?.includes(x)).length, un = new Set([...(a.styles || []), ...(b.styles || [])]).size;
  s += un ? sh / un * 12 : 4;
  const pd = printDistance(a.m?.print, b.m?.print);
  if (pd != null) { s += Math.max(-10, 20 - pd * 7); if (pd < 2) why.push('silhouette très proche sur la photo'); }
  if (!!a.m?.ar && !!b.m?.ar && Math.abs(a.m.ar - b.m.ar) > 0.25) s -= 8;
  if ((a.colors?.[1] || '') !== (b.colors?.[1] || '')) s -= 5;
  return { score: Math.max(0, Math.min(100, Math.round(s))), why };
}
/** Groupes de pièces qui jouent le même rôle. */
export function duplicates(min = 78) {
  const its = owned(), groups = [], used = new Set();
  for (const a of its) {
    if (used.has(a.id)) continue;
    const like = its.filter(b => !used.has(b.id)).map(b => ({ item: b, sim: similarity(a, b) })).filter(x => x.sim && x.sim.score >= min).sort((x, y) => y.sim.score - x.sim.score);
    if (like.length) { [a, ...like.map(x => x.item)].forEach(i => used.add(i.id)); groups.push({ items: [a, ...like.map(x => x.item)], score: like[0].sim.score, why: like[0].sim.why }); }
  }
  return groups.sort((a, b) => b.items.length - a.items.length || b.score - a.score);
}

/* ---------------- Pièces délaissées ---------------- */
export function neglected(after = 60) {
  return owned().filter(i => slot(i) !== 'accessory' && !(i.styles?.length && i.styles.every(s => ['sport', 'rando'].includes(s))))
    .map(i => { const since = i.lastWorn ? days(i.lastWorn) : null, added = Math.floor((Date.now() - i.createdAt) / 864e5); return { item: i, since, added }; })
    .filter(x => (x.since == null ? x.added >= 14 : x.since >= after))
    .sort((a, b) => (b.since ?? b.added + 1000) - (a.since ?? a.added + 1000));
}

/* ---------------- Statistiques ---------------- */
export function stats() {
  const its = owned(), hist = store.wornHistory();
  const count = (fn) => { const m = new Map(); for (const i of its) { const k = fn(i); if (k) m.set(k, (m.get(k) || 0) + 1); } return [...m].sort((a, b) => b[1] - a[1]); };
  const priced = its.filter(i => i.price > 0), worn = its.filter(i => i.wearCount);
  const cpw = priced.filter(i => i.wearCount).map(i => ({ item: i, cost: i.price / i.wearCount })).sort((a, b) => a.cost - b.cost);
  return {
    total: its.length, worn: worn.length, days: hist.length, cats: count(i => i.category), colors: count(i => colorFamily(i.colors?.[0])), materials: count(i => i.material),
    styles: [...its.reduce((m, i) => { (i.styles || []).forEach(s => m.set(s, (m.get(s) || 0) + 1)); return m; }, new Map())].sort((a, b) => b[1] - a[1]),
    brands: count(i => i.brand), top: [...worn].sort((a, b) => b.wearCount - a.wearCount), priced: priced.length, value: priced.reduce((s, i) => s + i.price, 0), cpw,
    missing: { prix: its.filter(i => !(i.price > 0)).length, coupe: its.filter(i => !i.fit && slot(i) !== 'accessory' && slot(i) !== 'shoes').length, taille: its.filter(i => !i.size).length, matiere: its.filter(i => !i.material).length },
  };
}

/* ---------------- Meilleurs partenaires d'une pièce ---------------- */
export function bestPartners(it, max = 6) {
  const { outfits } = generateOutfits({ anchorId: it.id, style: it.styles?.[0], count: 6, seed: it.id });
  const m = new Map();
  for (const o of outfits) for (const id of o.itemIds) if (id !== it.id) { const e = m.get(id) || { n: 0, s: 0 }; e.n++; e.s += o.harmony; m.set(id, e); }
  return [...m].map(([id, e]) => ({ item: store.getItem(id), n: e.n, avg: Math.round(e.s / e.n) })).filter(x => slot(x.item) !== 'accessory').sort((a, b) => b.n * b.avg - a.n * a.avg).slice(0, max);
}

/* ---------------- Assistant avant achat ---------------- */
/** Évalue une pièce envisagée face au dressing réel. Rien n'est inventé : tout vient de simulations du moteur. */
export function evaluatePurchase(draft, { wearsPerYear = null } = {}) {
  const it = { id: 'envisage', name: 'Pièce envisagée', styles: [], seasons: [], colors: [], features: [], wearCount: 0, notes: '', ...draft, createdAt: Date.now() };
  const base = owned(), pool = [it, ...base];
  const styles = [...new Set([...(it.styles.length ? it.styles : []), ...(store.settings().favoriteStyles || [])])].slice(0, 5);
  const looks = []; let sims = 0;
  for (const style of styles) for (const temp of it.seasons.length ? it.seasons.map(s => ({ printemps: 16, ete: 26, automne: 11, hiver: 4 }[s])) : [8, 20]) {
    const { outfits } = generateOutfits({ pool, anchorId: it.id, style, temp, count: 3, seed: 'achat' });
    sims += outfits.length; looks.push(...outfits.filter(o => o.harmony >= 78 && o.itemIds.includes(it.id)));
  }
  const seen = new Set(), good = looks.sort((a, b) => b.harmony - a.harmony).filter(o => { const k = [...o.itemIds].filter(id => { const x = pool.find(p => p.id === id); return slot(x) !== 'accessory'; }).sort().join('|'); return !seen.has(k) && seen.add(k); });
  const twins = base.map(b => ({ item: b, sim: similarity(it, b) })).filter(x => x.sim && x.sim.score >= (it.m ? 70 : 58)).sort((a, b) => b.sim.score - a.sim.score).slice(0, 4);
  const sameRole = base.filter(b => b.category === it.category).length;
  const partners = new Set(good.flatMap(o => o.itemIds)); partners.delete(it.id);
  const pal = paletteFor(profile()), c = it.colors[0], near = ['top', 'outer', 'onepiece', 'suit'].includes(slot(it));
  const pros = [], cons = [];
  if (good.length >= 8) pros.push(`${good.length} tenues notées 78 ou plus sur ${sims} simulées avec vos pièces.`); else if (good.length >= 3) pros.push(`${good.length} tenues réussies sur ${sims} simulées avec vos pièces.`); else cons.push(good.length ? `Seulement ${good.length} tenue${good.length > 1 ? 's' : ''} réussie${good.length > 1 ? 's' : ''} avec votre dressing.` : 'Aucune tenue notée 78 ou plus avec votre dressing.');
  if (partners.size) pros.push(`S’associe à ${partners.size} pièces que vous possédez.`);
  if (twins.length) cons.push(`${twins.length === 1 ? 'Une pièce proche' : `${twins.length} pièces proches`} dans votre dressing : ${twins.map(t => t.item.name).join(', ')}.`); else pros.push(sameRole ? 'Aucun équivalent proche dans votre dressing.' : `Première pièce de ce type : ${CAT[it.category].one.toLowerCase()}.`);
  if (pal && near && c) { if (pal.best.includes(c)) pros.push(`${COLOR[c].label} près du visage : dans votre palette ${pal.label}.`); else if (pal.avoid.includes(c)) cons.push(`${COLOR[c].label} près du visage : hors de votre palette ${pal.label}.`); }
  if (sameRole >= 12) cons.push(`Vous avez déjà ${sameRole} pièces dans cette catégorie.`);
  let cost = null;
  if (it.price > 0 && wearsPerYear > 0) cost = { one: it.price / wearsPerYear, three: it.price / (wearsPerYear * 3) };
  const pts = Math.min(5, good.length / 2) + (twins.length ? -Math.min(3, twins.length * 1.5) : 1.5) + (pal && near && c ? (pal.best.includes(c) ? 1.5 : pal.avoid.includes(c) ? -1.5 : 0) : 0) - (sameRole >= 12 ? 1 : 0);
  const verdict = !it.colors.length ? null : pts >= 4.5 ? ['Bon achat', 'Il ouvre de vraies possibilités avec ce que vous avez.'] : pts >= 2 ? ['À réfléchir', 'Utile, mais ce n’est pas la pièce qui change votre dressing.'] : ['Plutôt non', good.length < 3 ? 'Elle s’accorde mal avec ce que vous possédez.' : 'Votre dressing couvre déjà ce besoin.'];
  return { it, pool, looks: good, twins, partners: partners.size, sameRole, pros, cons, cost, verdict };
}

/* ---------------- Valise ---------------- */
/**
 * Capsule de voyage : choisit peu de pièces donnant le plus de tenues bien notées.
 * @param days {{ date, temp, rain, style }[]}
 */
const leather = (it) => (['noir', 'anthracite'].includes(colorFamily(it.colors?.[0])) ? 'noir' : 'autre');
const accKey = (it) => { const t = accessoryType(it); return t === 'ceinture' ? `ceinture-${leather(it)}` : t; };
/** T-shirts unis à glisser sous une maille : ni sport, ni motif, les plus neutres d'abord. */
function undershirts() {
  const rank = ['blanc', 'ecru', 'gris-clair', 'noir', 'marine', 'anthracite', 'beige'];
  const r = (i) => { const k = rank.indexOf(colorFamily(i.colors?.[0])); return k < 0 ? 99 : k; };
  return owned().filter(i => ['tshirt', 'top'].includes(i.category) && !isLoud(i) && !(i.styles?.length && i.styles.every(s => ['sport', 'rando'].includes(s))) && !/manches longues/i.test(i.name) && needScore(i, store.settings().prefs?.needs) > -Infinity && r(i) < 99).sort((a, b) => r(a) - r(b));
}
export function packSuitcase(plan, { maxShoes = 2 } = {}) {
  const chosen = new Map(), looks = [], usedCore = new Set();
  const shoesIn = () => [...chosen.values()].filter(i => slot(i) === 'shoes');
  const shoeOf = (l) => l?.itemIds.find(id => slot(store.getItem(id)) === 'shoes');
  const accessories = owned().filter(i => slot(i) === 'accessory');
  // Quantités d'une vraie valise : un bas et une maille pour deux jours, une veste (deux au-delà d'une semaine).
  // Le sport et la randonnée ont leur propre compte. Ce qui touche la peau (t-shirt, polo, chemise) se change chaque jour : pas de limite.
  const active = (s) => ['sport', 'rando'].includes(s), sporty = (i) => !!i.styles?.length && i.styles.every(active);
  const kind = (i) => (slot(i) === 'bottom' || slot(i) === 'outer' ? slot(i) : slot(i) === 'top' && (isKnitLayer(i) || CAT[i.category].layer === 'mid') ? 'knit' : null);
  const cityDays = plan.filter(d => !active(d.style)).length;
  const capOf = (k, sport) => { const n = sport ? plan.length - cityDays : cityDays; return k === 'outer' ? (n >= 7 ? 2 : 1) : Math.max(1, Math.ceil(n / 2) - (n >= 7 ? 1 : 0)); };
  const packed = (k, sport) => [...chosen.values()].filter(i => kind(i) === k && sporty(i) === sport);
  const full = (k, sport) => packed(k, sport).length >= capOf(k, sport);
  const PALE = ['blanc', 'ecru', 'beige'], hueOf = (i) => { const c = colorFamily(i.colors?.[0]); return PALE.includes(c) ? 'clair' : c; };
  for (const [n, d] of plan.entries()) {
    // Une montre, une écharpe, un sac… suffisent pour tout le séjour : ceux du premier jour resservent
    const inBag = new Set([...chosen.values()].filter(i => slot(i) === 'accessory').map(accKey));
    const without = accessories.filter(i => inBag.has(accKey(i)) && !chosen.has(i.id)).map(i => i.id);
    // Dès trois jours, une deuxième paire : les chaussures sèchent et se reposent un jour sur deux
    const second = plan.length >= 3 && maxShoes >= 2 && n >= 1 && shoesIn().length === 1;
    // Plusieurs propositions par jour ; on garde celle qui réutilise le mieux la valise sans répéter une tenue
    const reuse = [...chosen.values()];
    const cand = [];
    const run = (o) => generateOutfits({ style: d.style, temp: d.temp, rain: d.rain, count: 5, seed: `valise-${n}`, ...o, without: [...without, ...(o.without || [])] }).outfits.forEach(x => cand.push(x));
    run({});
    // Quota atteint : on compose d'abord avec ce qui est déjà dans la valise
    const closed = owned().filter(i => kind(i) && !chosen.has(i.id) && full(kind(i), sporty(i))).map(i => i.id);
    if (closed.length) { run({ without: closed }); if (second) run({ without: [...closed, ...shoesIn().map(s => s.id)] }); for (const s of shoesIn()) run({ without: closed, locked: [s.id] }); }
    if (second) run({ without: shoesIn().map(s => s.id) });
    for (const s of shoesIn()) run({ locked: [s.id] });
    for (const b of reuse.filter(i => slot(i) === 'bottom').slice(0, 3)) run({ locked: [b.id] });
    for (const t of reuse.filter(i => slot(i) === 'outer').slice(0, 2)) run({ locked: [t.id] });
    const rate = (o) => {
      const its = o.itemIds.map(store.getItem), fresh = its.filter(i => !chosen.has(i.id));
      let s = o.harmony - fresh.reduce((a, i) => a + ({ shoes: 11, outer: 10, bottom: 6, top: 2.5, accessory: 2.5 }[slot(i)] ?? 6), 0);
      if (fresh.some(i => slot(i) === 'shoes') && shoesIn().length >= maxShoes) s -= 60;
      if (usedCore.has(o.key)) s -= 40;
      const shoe = its.find(i => slot(i) === 'shoes');
      if (second && shoe && !chosen.has(shoe.id)) s += n >= 2 ? 40 : 14;
      if (shoe && shoesIn().length >= 2 && shoeOf(looks.at(-1)) === shoe.id) s -= 9;
      // Pas deux pièces jumelles dans la même valise (deux pantalons marine…)
      s -= 14 * fresh.filter(i => slot(i) !== 'accessory' && reuse.some(x => (kind(i) ? kind(x) === kind(i) : x.category === i.category) && hueOf(x) === hueOf(i))).length;
      s -= 60 * fresh.filter(i => kind(i) && full(kind(i), sporty(i))).length;
      const knit = its.find(isKnitLayer);
      // Les mailles tournent : aucune ne fait tout le séjour
      if (knit) s -= 7 * Math.max(0, looks.filter(l => l.itemIds.includes(knit.id)).length - (looks.at(-1)?.itemIds.includes(knit.id) ? 0 : 1));
      // Le même bas trois jours de suite : non
      const low = its.find(i => slot(i) === 'bottom');
      if (low && looks.length >= 2 && looks.slice(-2).every(l => l.itemIds.includes(low.id))) s -= 12;
      // Un haut porté près du corps ne se remet pas deux jours de suite
      const tops = its.filter(i => slot(i) === 'top' && CAT[i.category].layer === 'base').map(i => i.id);
      if (looks.slice(-2).some(l => l.itemIds.some(id => tops.includes(id)))) s -= 14;
      return s;
    };
    const best = cand.map(o => ({ o, r: rate(o) })).sort((a, b) => b.r - a.r)[0]?.o;
    if (!best) { looks.push({ ...d, itemIds: [], missing: true }); continue; }
    best.itemIds.forEach(id => chosen.set(id, store.getItem(id)));
    usedCore.add(best.key);
    looks.push({ ...best, ...d, name: best.name });
  }
  // Sous une maille portée seule, il faut un t-shirt propre par jour
  const bare = looks.filter(l => !l.missing && l.temp < 20 && !['sport', 'rando'].includes(l.style) && (() => { const tops = l.itemIds.map(store.getItem).filter(i => slot(i) === 'top'); return tops.some(isKnitLayer) && tops.every(isKnitLayer); })()).length;
  const stock = undershirts(), under = stock.filter(i => !chosen.has(i.id)).slice(0, bare);
  under.forEach(i => chosen.set(i.id, i));
  const ORDER = ['outer', 'suit', 'onepiece', 'top', 'bottom', 'shoes', 'accessory'];
  return { looks, under: under.map(i => i.id), missingUnder: bare - under.length, items: [...chosen.values()].sort((a, b) => ORDER.indexOf(slot(a)) - ORDER.indexOf(slot(b))) };
}

/* ---------------- Revente ---------------- */
export const CONDITIONS = [
  { id: 'neuf-etiquette', label: 'Neuf avec étiquette' }, { id: 'neuf', label: 'Neuf sans étiquette' },
  { id: 'tres-bon', label: 'Très bon état' }, { id: 'bon', label: 'Bon état' }, { id: 'satisfaisant', label: 'Satisfaisant' },
];
/** Texte d'annonce : uniquement les informations de la fiche. */
export function listing(it) {
  const cond = CONDITIONS.find(c => c.id === it.condition), c = COLOR[it.colors?.[0]]?.label.toLowerCase();
  const title = [it.brand && !it.name.toLowerCase().includes(it.brand.toLowerCase()) ? it.brand : null, it.name, it.size ? `taille ${it.size}` : null].filter(Boolean).join(' ').slice(0, 100);
  const lines = [
    `${it.name}${it.brand && !it.name.toLowerCase().includes(it.brand.toLowerCase()) ? ` de ${it.brand}` : ''}.`, '',
    it.brand ? `Marque : ${it.brand}` : null, it.size ? `Taille : ${it.size}` : null, c ? `Couleur : ${[c, COLOR[it.colors[1]]?.label.toLowerCase()].filter(Boolean).join(' et ')}` : null,
    it.composition || it.material ? `Matière : ${it.composition || it.material}` : null, it.fit ? `Coupe : ${it.fit}` : null, cond ? `État : ${cond.label}` : null, it.flaws ? `À signaler : ${it.flaws}` : null, it.measures ? `Mesures à plat : ${it.measures}` : null,
  ].filter(x => x != null);
  const miss = [!it.brand && 'marque', !it.size && 'taille', !cond && 'état', !it.composition && !it.material && 'matière', !it.measures && 'mesures à plat'].filter(Boolean);
  return { title, text: lines.join('\n'), missing: miss };
}
/** Pièces à envisager à la revente, avec la raison factuelle. */
export function resaleCandidates() {
  const dup = new Map(duplicates().flatMap(g => g.items.map(i => [i.id, g.items.length])));
  const pal = paletteFor(profile()), hist = store.wornHistory().length;
  return owned().filter(i => !i.resale?.status).map(i => {
    const why = []; let s = 0;
    if (dup.has(i.id)) { s += 2; why.push(`une des ${dup.get(i.id)} pièces très proches`); }
    if (hist >= 20 && !i.wearCount) { s += 2; why.push('jamais portée depuis que vous notez vos tenues'); }
    if (i.lastWorn && days(i.lastWorn) > 365) { s += 2; why.push('pas portée depuis plus d’un an'); }
    if (pal && ['top', 'outer'].includes(slot(i)) && pal.avoid.includes(i.colors?.[0]) && dup.has(i.id)) { s += 0.5; why.push(`hors de votre palette ${pal.label}`); }
    return { item: i, s, why };
  }).filter(x => x.s >= 2).sort((a, b) => b.s - a.s);
}
export { STYLE, scoreOutfit, warmthOf, seasonFromTemp };
