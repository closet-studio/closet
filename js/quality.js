// CONTRÔLE QUALITÉ DES TENUES : le regard du styliste expert.
// Chaque tenue proposée est relue avec ces règles ; les fautes graves l'excluent, les maladresses la pénalisent.
import { CAT, COLOR, colorFamily } from './data/catalog.js';

const low = (s) => (s || '').toLowerCase();
// Les caractéristiques détectées automatiquement (« Motif / imprimé »…) sont trop approximatives : on les ignore.
const AUTO = /^(uni|motif [/] imprimé|texture marquée|teinte (claire|moyenne|foncée)|plusieurs couleurs)$/i;
const text = (it) => `${low(it.name)} ${low(it.notes)} ${(it.features || []).filter(f => !AUTO.test(f)).join(' ').toLowerCase()}`;
const slot = (it) => CAT[it.category]?.slot;
const fam = (it) => colorFamily(it.colors?.[0]);

/** Type d'accessoire : on n'en porte jamais deux du même type. */
export function accessoryType(it) {
  const t = text(it);
  if (it.category === 'montre' || /montre/.test(t)) return 'montre';
  if (it.category === 'bijou') return /collier|chaîne|chaine|pendentif|sautoir|ras.du.cou/.test(t) ? 'collier' : /boucle|créole|creole|oreille/.test(t) ? 'boucles' : /bracelet|jonc|manchette/.test(t) ? 'bracelet' : /bague|alliance|chevalière/.test(t) ? 'bague' : 'bijou';
  if (it.category === 'sac' || /(^|[ ])sac/.test(t)) return 'sac';
  if (/lunette|solaire/.test(t)) return 'lunettes';
  if (/ceinture/.test(t)) return 'ceinture';
  if (/écharpe|echarpe|foulard|snood|chèche/.test(t)) return 'echarpe';
  if (/casquette|chapeau|bonnet|bob(?![a-z])|panama/.test(t)) return 'couvre-chef';
  if (/cravate|noeud/.test(t)) return 'cravate';
  if (/(^|[ ])gants([ ]|$)/.test(t)) return 'gants';
  return 'autre:' + it.id;
}

/** Haut à manches courtes (t-shirt, polo sauf « manches longues ») : se porte sous une maille. */
export const isShortSleeve = (it) => ['tshirt', 'polo', 'top'].includes(it.category) && !/manches? longues?/.test(text(it));
/** Maille « pull » (manches longues) : deux de ces pièces ne se superposent pas. */
export const isKnitLayer = (it) => slot(it) === 'top' && !isShortSleeve(it) && (['maille', 'laine', 'cachemire'].includes(it.material) || /maille|tricot|cardigan|pull/.test(text(it)));

/** Pièce « forte » : logo visible, monogramme, imprimé, motif marqué, paillettes, clous. */
export function isLoud(it) {
  return /(^|[^a-z])(gg|ff)([^a-z]|$)|logo voyant|logo plaque|badge logo|monogram|imprim|graphique|check|carreaux|tartan|camouflage|paillet|clout|bag bugs|bande web|rayé|rayures|(pull|sweat|t-shirt|polo)[^,]* à bandes/.test(text(it));
}
const isScarfLike = (it) => /écharpe|echarpe|bonnet|(^|[ ])gants([ ]|$)|snood/.test(text(it));
const isSummer = (it) => it.material === 'lin' || it.category === 'short' || it.category === 'sandales' || /de bain|sandale|espadrille|tong/.test(text(it));
const isWinter = (it) => isScarfLike(it) || it.category === 'manteau' || /doudoune|peau lainée|fourrure|parka/.test(text(it));
const isTailored = (it) => slot(it) === 'bottom' && (/pinces|costume|flanelle/.test(text(it)) || (it.formality || 0) >= 4);
const isTechShoe = (it) => slot(it) === 'shoes' && (it.material === 'technique' || /trail|running|randonn|rando/.test(text(it)));
const isSportPiece = (it) => it.styles?.length && it.styles.every(s => ['sport', 'rando'].includes(s));
const REFINED = ['mediterraneen', 'old-money', 'quiet-luxury', 'elegant', 'business', 'casual-chic', 'minimaliste', 'soiree'];

/**
 * Relit une tenue. Renvoie { score, issues: [{ level: 'grave'|'maladresse', msg }] }.
 * score = pénalité à retrancher (0 = irréprochable).
 */
export function audit(items, ctx = {}) {
  const issues = [];
  const add = (level, msg) => issues.push({ level, msg });
  const core = items.filter(i => slot(i) !== 'accessory');
  const acc = items.filter(i => slot(i) === 'accessory');
  const active = ['sport', 'rando'].includes(ctx.style);

  // 0. Jamais deux accessoires du même type (deux paires de lunettes, deux montres…)
  const types = acc.map(accessoryType);
  const dup = types.find((t, i) => types.indexOf(t) !== i);
  if (dup) add('grave', `Deux accessoires du même type (${dup}).`);
  // 0 bis. Deux mailles superposées (polo en maille sous un pull…) : épais et redondant
  const knitTops = core.filter(isKnitLayer);
  if (knitTops.length > 1) add('grave', `Deux mailles superposées : ${knitTops.map(i => i.name).join(' + ')}.`);
  // 0 ter. Froid : un haut à manches courtes doit avoir une maille par-dessus
  const cold = ctx.temp != null ? ctx.temp < 10 : ctx.season === 'hiver'; // sans météo, l'hiver vaut grand froid
  if (cold && !['sport', 'rando'].includes(ctx.style)) {
    const tops = core.filter(i => slot(i) === 'top');
    if (tops.length && tops.every(isShortSleeve)) add(ctx.temp == null || ctx.temp < 5 ? 'grave' : 'maladresse', ctx.temp == null ? 'Manches courtes en hiver : ajoutez un pull.' : `${Math.round(ctx.temp)} °C en manches courtes : ajoutez un pull.`);
  }
  // 1. Une seule pièce forte (logo, motif, imprimé) par tenue
  const loud = items.filter(isLoud);
  if (loud.length > 1) add(loud.length > 2 ? 'grave' : 'maladresse', `Deux pièces fortes en même temps : ${loud.map(i => i.name).join(' et ')}.`);
  // 2. Logo dans un style raffiné
  if (REFINED.includes(ctx.style)) {
    const logoAcc = acc.find(i => isLoud(i) && /ceinture|sac|casquette/.test(text(i)));
    if (logoAcc) add(['elegant', 'business', 'old-money', 'quiet-luxury', 'mediterraneen'].includes(ctx.style) ? 'grave' : 'maladresse', `Logo trop voyant pour ce style : ${logoAcc.name}.`);
  }
  // 3. Cohérence de saison
  const summer = items.find(isSummer), winter = items.find(isWinter);
  if (summer && winter) add('grave', `${summer.name} pour l’été, ${winter.name} pour l’hiver : pas ensemble.`);
  // 4. Cohérence de formalité entre les pièces principales
  const fs = core.map(i => i.formality || 3);
  if (fs.length >= 2 && Math.max(...fs) - Math.min(...fs) >= 3) add('grave', 'Une pièce très habillée avec une pièce très décontractée.');
  // 5. Pantalon de tailleur et chaussures techniques
  const tail = core.find(isTailored), tech = core.find(isTechShoe);
  if (tail && tech && !active) add('grave', `${tail.name} ne se porte pas avec ${tech.name}.`);
  // 6. Short avec bottes
  if (core.some(i => i.category === 'short') && core.some(i => i.category === 'bottes')) add('grave', 'Short et bottes ne vont pas ensemble.');
  // 6 bis. Escarpins, ballerines ou sandales habillées avec un bas ou une tenue de sport ; sandales sous la pluie ou au froid
  const dainty = core.find(i => ['escarpins', 'ballerines', 'sandales'].includes(i.category));
  if (dainty && active && !dainty.styles?.includes(ctx.style)) add('grave', `${dainty.name} : pas pour le sport ni la marche.`);
  if (dainty?.category === 'sandales' && (ctx.temp != null ? ctx.temp < 16 : ctx.season === 'hiver')) add('grave', `${dainty.name} : trop froid pour des pieds nus.`);
  const gown = core.find(i => ['robe', 'combinaison'].includes(i.category)), kicks = core.find(i => i.category === 'baskets');
  if (gown && kicks && ['elegant', 'soiree', 'business'].includes(ctx.style)) add('grave', `${gown.name} avec ${kicks.name} : trop décontracté pour ce style.`);
  if (dainty?.category === 'sandales' && ['elegant', 'soiree', 'business'].includes(ctx.style) && (dainty.formality || 2) <= 2) add('grave', `${dainty.name} : trop simples pour une tenue habillée.`);
  // 6 ter. Trop de bijoux : un seul attire l'œil
  const jewels = acc.filter(i => i.category === 'bijou');
  if (jewels.length > 2) add('maladresse', 'Trois bijoux ou plus : gardez-en un qui se voit, un discret.');
  // 7 ter. Running / salle : pas de jean ni de pantalon de ville
  if (ctx.style === 'sport') { const town = core.find(i => slot(i) === 'bottom' && (i.category === 'jean' || isTailored(i) || i.material === 'denim')); if (town) add('grave', `Bas de ville pour faire du sport : ${town.name}.`); }
  // 7 bis. Pièce de mode voyante dans une tenue de sport (hoodie à logo pour courir…)
  if (active) { const fashion = core.find(i => isLoud(i) && !i.styles?.includes(ctx.style)); if (fashion) add('grave', `Pièce de mode dans une tenue de sport : ${fashion.name}.`); }
  // 7. Pièce de sport dans une tenue de ville
  if (!active) { const sp = core.find(isSportPiece); if (sp) add('grave', `Pièce de sport dans une tenue de ville : ${sp.name}.`); }
  // 8. Ceinture et chaussures de familles opposées
  const belt = acc.find(i => /ceinture/.test(text(i))), shoes = core.find(i => slot(i) === 'shoes');
  if (belt && shoes) {
    const F = (c) => (['noir', 'anthracite'].includes(c) ? 'noir' : ['marron', 'camel', 'bordeaux'].includes(c) ? 'marron' : null);
    const fb = F(fam(belt)), fsh = F(fam(shoes));
    if (fb && fsh && fb !== fsh) add('grave', 'Ceinture et chaussures de couleurs opposées (noir / marron).');
  }
  // 8 ter. Ceinture noire isolée : sans chaussures ni autre pièce noire, elle coupe la silhouette en deux
  if (belt && fam(belt) === 'noir' && !core.some(i => ['noir', 'anthracite'].includes(fam(i)))) add('grave', `${belt.name} : aucune autre pièce noire dans la tenue.`);
  // 8 bis. Tenue habillée : pantalon noir de tailleur et chaussures marron
  if (['elegant', 'soiree', 'business'].includes(ctx.style)) {
    const blackTail = core.find(i => isTailored(i) && ['noir', 'anthracite'].includes(fam(i)));
    if (blackTail && shoes && ['marron', 'camel'].includes(fam(shoes))) add(ctx.style === 'business' ? 'maladresse' : 'grave', 'Pantalon noir habillé : prenez des chaussures noires plutôt que marron.');
  }
  // 9. Trop d'accessoires
  const maxAcc = (ctx.formality || 3) >= 4 ? 3 : 2;
  const visibleAcc = acc.filter(i => !/sac/.test(text(i)) && i.category !== 'bijou');
  if (!ctx.pieces && visibleAcc.length > maxAcc) add('maladresse', `Trop d’accessoires (${visibleAcc.length}).`);
  // 9 bis. Règle des trois couleurs : au-delà, la tenue se disperse (sauf si une couleur se répète et relie l'ensemble)
  const TONE = { ecru: 'clair', blanc: 'clair', ivoire: 'clair', beige: 'beige', sable: 'beige', camel: 'camel', cognac: 'camel',
    marron: 'brun', chocolat: 'brun', taupe: 'brun', kaki: 'vert-terre', olive: 'vert-terre', 'vert-sauge': 'vert-terre',
    marine: 'marine', 'bleu-petrole': 'marine', denim: 'denim', 'bleu-ardoise': 'denim', noir: 'noir', anthracite: 'noir',
    'gris-clair': 'gris', 'gris-perle': 'gris', 'gris-moyen': 'gris', argent: 'gris' };
  const tone = (i) => TONE[i.colors?.[0]] || fam(i);
  // Les grands accessoires (écharpe, sac, couvre-chef) comptent dans la palette : ils se voient autant qu'un vêtement.
  const bigAcc = acc.filter(i => ['echarpe', 'sac', 'couvre-chef'].includes(accessoryType(i)));
  const tones = [...core, ...bigAcc].map(tone).filter(Boolean);
  const distinct = new Set(tones);
  const repeated = tones.length > distinct.size; // deux pièces de la même couleur principale
  if (distinct.size >= 5 || (distinct.size === 4 && !repeated)) add('grave', `Trop de couleurs dans la tenue (${distinct.size}) : trois suffisent.`);
  else if (distinct.size === 4) add('maladresse', 'Quatre couleurs, c’est un peu beaucoup. Trois suffisent.');
  // 9 ter. Trois sombres qui se brouillent : noir + marine + marron dans la même tenue
  if (distinct.has('noir') && distinct.has('marine') && distinct.has('brun')) add('grave', 'Noir, marine et marron ensemble : trois couleurs sombres, c’est une de trop.');
  // 9 quater. Style raffiné : une seule pièce forte, jamais deux
  if (REFINED.includes(ctx.style) && loud.length === 2) {
    const k = issues.findIndex(i => /pièces fortes/.test(i.msg));
    if (k >= 0) issues[k].level = 'grave';
  }
  // 9 quinquies. Baskets montantes avec un pantalon de tailleur : le registre ne suit pas
  const hiTop = core.find(i => slot(i) === 'shoes' && /montante/.test(text(i)));
  if (hiTop && tail && REFINED.includes(ctx.style)) add('grave', `${hiTop.name} avec ${tail.name} : préférez des baskets basses en cuir ou des boots.`);
  // 10. Trop de couleurs d'accent
  const accents = new Set(items.filter(i => i.category !== 'bijou').flatMap(i => (i.colors || []).map(colorFamily)).filter(c => c && (COLOR[c]?.neutral || 0) === 0));
  if (accents.size > 2) add('maladresse', `Trop de couleurs vives (${[...accents].join(', ')}).`);

  const score = issues.reduce((s, i) => s + (i.level === 'grave' ? 8 : 2.5), 0);
  return { score, issues };
}

export { isScarfLike, isSummer, isWinter };
