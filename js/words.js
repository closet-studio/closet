// MOTS : nommer une pièce comme on en parle (« le pull », « les boots ») et titrer une tenue avec ce qu'elle contient.
import { CAT, COLOR } from './data/catalog.js';

const L = (it) => (it?.name || '').toLowerCase();
// [motif dans le nom, article, nom]
const BY_NAME = [
  [/teddy/, 'le', 'teddy'], [/parka/, 'la', 'parka'], [/doudoune/, 'la', 'doudoune'], [/gilet/, 'le', 'gilet'], [/blouson/, 'le', 'blouson'], [/polaire/, 'la', 'polaire'],
  [/blazer/, 'le', 'blazer'], [/trench/, 'le', 'trench'], [/cardigan/, 'le', 'cardigan'], [/hoodie/, 'le', 'hoodie'], [/chino/, 'le', 'chino'], [/mocassin/, 'les', 'mocassins'], [/mules/, 'les', 'mules'], [/espadrille/, 'les', 'espadrilles'], [/débardeur/, 'le', 'débardeur'], [/caraco/, 'le', 'caraco'], [/collier/, 'le', 'collier'], [/boucles/, 'les', 'boucles d’oreilles'], [/bracelet/, 'le', 'bracelet'], [/bague/, 'la', 'bague'], [/foulard/, 'le', 'foulard'], [/derby|derbies/, 'les', 'derbies'],
  [/boots/, 'les', 'boots'], [/écharpe/, 'l’', 'écharpe'], [/ceinture/, 'la', 'ceinture'], [/bonnet/, 'le', 'bonnet'], [/casquette/, 'la', 'casquette'], [/lunettes/, 'les', 'lunettes'], [/cravate/, 'la', 'cravate'], [/gants/, 'les', 'gants'],
];
const BY_CAT = {
  tshirt: ['le', 't-shirt'], chemise: ['la', 'chemise'], polo: ['le', 'polo'], pull: ['le', 'pull'], sweat: ['le', 'sweat'], veste: ['la', 'veste'], manteau: ['le', 'manteau'],
  pantalon: ['le', 'pantalon'], jean: ['le', 'jean'], short: ['le', 'short'], jupe: ['la', 'jupe'], robe: ['la', 'robe'], costume: ['le', 'costume'], chaussures: ['les', 'chaussures'], baskets: ['les', 'baskets'], bottes: ['les', 'bottes'], sac: ['le', 'sac'], montre: ['la', 'montre'],
  top: ['le', 'top'], blouse: ['la', 'blouse'], combinaison: ['la', 'combinaison'], escarpins: ['les', 'escarpins'], ballerines: ['les', 'ballerines'], sandales: ['les', 'sandales'], bijou: ['le', 'bijou'],
};
function word(it) {
  const [first] = L(it).split(' ');
  // « Veste en jean doublée sherpa » reste une veste : le motif compte s'il ouvre le nom, ou pour un vêtement de dessus
  const hit = BY_NAME.find(([re]) => re.test(first) || (['veste', 'manteau', 'bottes', 'accessoire', 'bijou', 'top', 'sandales'].includes(it.category) && re.test(L(it))));
  return hit ? [hit[1], hit[2]] : BY_CAT[it.category] || ['la', 'pièce'];
}
const join = (a, n) => (a.endsWith('’') ? a + n : `${a} ${n}`);
/** « le pull », « l’écharpe » */
export const le = (it) => join(...word(it));
/** « du pull », « de la veste », « de l’écharpe », « des baskets » */
export const du = (it) => { const [a, n] = word(it); return a === 'le' ? `du ${n}` : a === 'les' ? `des ${n}` : `de ${join(a, n)}`; };
export const de = du;
/** « au pull », « aux baskets » */
export const au = (it) => { const [a, n] = word(it); return a === 'le' ? `au ${n}` : a === 'les' ? `aux ${n}` : `à ${join(a, n)}`; };
export const many = (it) => word(it)[0] === 'les';
export const Cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : '');

// Couleur telle qu'écrite dans le nom (déjà accordée) : « blanche », « kaki », « marron foncé »
const HUE = /(?:^|\s)(bleu(?:e|es|s)? (?:marine|ciel|glacier|électrique|clair|foncé)|marron foncé|gris(?:e|es)? (?:chiné|clair|foncé)|noire?s?|blanc(?:he|hes|s)?|écrue?s?|crème|beiges?|camel|marron|marine|kaki|taupe|grise?s?|anthracite|verte?s?|rouges?|roses?|orange|bordeaux|jaunes?)(?=\s|$|\))/;
/** Couleur comme on la dit : « kaki » si la fiche dit kaki, même quand la teinte mesurée est un vert olive. */
export const spoken = (it) => { const m = L(it).match(/(?:^|\s)(kaki|taupe|camel|marine|beige|marron|bordeaux|anthracite)(?=s?(?:\s|$))/); const c = (COLOR[it.colors?.[0]]?.label || '').toLowerCase(); return m && !c.includes(m[1]) && ['kaki', 'taupe'].includes(m[1]) ? m[1] : c; };
const hue = (it) => { const m = L(it).match(HUE); return m ? m[1] : null; };
const label = (it) => {
  const c = hue(it) || (word(it)[0] !== 'la' && it.colors?.[0] ? (COLOR[it.colors[0]]?.label || '').toLowerCase() : '');
  if (/^veste en jean/.test(L(it))) return 'veste en jean';
  return `${word(it)[1]}${c ? ` ${c}` : ''}`;
};

/** Titre d'une tenue : ce qu'on voit, rien d'autre. « Teddy camel, pantalon kaki » */
export function outfitName(items) {
  const of = (s) => items.filter(i => CAT[i.category]?.slot === s);
  const top = of('outer')[0] || of('top').find(i => CAT[i.category].layer === 'mid') || of('top')[0] || of('onepiece')[0] || of('suit')[0], low = of('bottom')[0] || of('shoes')[0];
  return Cap([top, low].filter(Boolean).map(label).join(', ')) || 'Tenue';
}
