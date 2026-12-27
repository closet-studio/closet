// COULEURS SELON LA PEAU : la saison donne la famille de couleurs, la carnation précise lesquelles éclairent vraiment le visage.
// Principe : une couleur trop proche de la peau l'éteint, un écart clair-foncé ou une teinte franche la fait ressortir.
import { COLOR } from './data/catalog.js';
import { labOf } from './colorlab.js';

/**
 * lift : couleurs qui éclairent cette carnation (warm / cool selon le sous-ton). close : trop proches de la peau.
 * hex : simple repère visuel pour se situer, pas une mesure. nude : couleur qui prolonge la peau (chaussures, dessous).
 */
export const SKINS = [
  { id: 'tres-claire', label: 'Très claire', hint: 'Porcelaine, rougit vite', hex: '#F3DDD0', nude: 'ivoire',
    lift: ['marine', 'bleu-ciel', 'vert-sauge', 'bleu-ardoise'], warm: ['peche', 'camel', 'corail'], cool: ['vieux-rose', 'gris-moyen', 'lavande'], close: ['ivoire', 'beige', 'peche', 'gris-perle'],
    note: 'Les tons moyens vous donnent bonne mine. Un haut presque blanc se confond avec la peau, un noir au col durcit les traits.' },
  { id: 'claire', label: 'Claire', hint: 'Prend un léger hâle', hex: '#EBC9B0', nude: 'sable',
    lift: ['marine', 'bordeaux', 'bleu', 'emeraude'], warm: ['camel', 'terracotta', 'ecru'], cool: ['framboise', 'bleu-ciel', 'blanc'], close: ['beige', 'sable', 'peche'],
    note: 'Les couleurs moyennes à foncées ressortent bien. Méfiez-vous du beige rosé, trop proche de la peau.' },
  { id: 'beige', label: 'Intermédiaire', hint: 'Beige, bronze facilement', hex: '#D9AE8C', nude: 'beige',
    lift: ['marine', 'bordeaux', 'emeraude', 'bleu-petrole'], warm: ['terracotta', 'rouille', 'ecru', 'olive'], cool: ['blanc', 'bleu-roi', 'framboise'], close: ['beige', 'sable'],
    note: 'Vous supportez le clair comme le foncé. Seuls le beige et le sable, au col, se confondent avec la peau.' },
  { id: 'olive', label: 'Mate, olive', hint: 'Reflet légèrement vert', hex: '#BE9468', nude: 'camel',
    lift: ['bordeaux', 'bleu-petrole', 'marine', 'emeraude'], warm: ['ecru', 'rouille', 'terracotta', 'chocolat'], cool: ['blanc', 'prune', 'framboise', 'bleu-roi'], close: ['kaki', 'vert-sauge', 'moutarde', 'taupe'],
    note: 'Les tons rouges et bleus profonds effacent le reflet vert. Le kaki et le moutarde, au col, l’accentuent.' },
  { id: 'halee', label: 'Hâlée, caramel', hint: 'Dorée toute l’année', hex: '#A5764E', nude: 'cognac', dark: true,
    lift: ['blanc', 'emeraude', 'bleu-roi', 'turquoise'], warm: ['corail', 'terracotta', 'orange', 'ecru', 'moutarde'], cool: ['fuchsia', 'framboise', 'bleu-glacier', 'violet'], close: ['camel', 'cognac', 'taupe'],
    note: 'Le blanc et les couleurs franches font ressortir le doré de la peau. Le camel, au col, est ton sur ton.' },
  { id: 'foncee', label: 'Foncée', hint: 'Brune', hex: '#7A4E34', nude: 'marron', dark: true,
    lift: ['blanc', 'bleu-roi', 'emeraude', 'rouge'], warm: ['orange', 'moutarde', 'camel', 'ecru', 'corail', 'or'], cool: ['fuchsia', 'bleu-glacier', 'violet', 'gris-perle', 'framboise'], close: ['marron', 'cognac', 'taupe', 'gris-moyen'],
    note: 'Les clairs et les couleurs vives sont vos alliés : elles ne vous écrasent pas. Un marron uni au col a besoin d’un tissu clair à côté.' },
  { id: 'tres-foncee', label: 'Très foncée', hint: 'Ébène', hex: '#4A2E22', nude: 'chocolat', dark: true,
    lift: ['blanc', 'bleu-roi', 'emeraude', 'jaune'], warm: ['camel', 'orange', 'moutarde', 'ivoire', 'corail', 'turquoise'], cool: ['fuchsia', 'bleu-glacier', 'violet', 'gris-perle', 'lavande', 'rouge'], close: ['chocolat', 'marron', 'anthracite', 'taupe'],
    note: 'Le contraste est votre force : le blanc et les couleurs pures ressortent magnifiquement. En noir ou en marron, ajoutez un col clair, une matière brillante ou un bijou.' },
];
export const SKIN = Object.fromEntries(SKINS.map(s => [s.id, s]));
/** Ancien identifiant du questionnaire. */
export const skinOf = (id) => SKIN[id === 'moyenne' ? 'beige' : id] || null;

const LOW = {
  chaud: ['marine', 'chocolat', 'olive', 'camel', 'denim', 'ecru', 'kaki'],
  froid: ['marine', 'anthracite', 'noir', 'gris-moyen', 'denim', 'bleu-ardoise', 'blanc'],
};
const METALS = {
  chaud: { main: 'or', text: 'Or jaune, laiton, bronze, cuivre' },
  froid: { main: 'argent', text: 'Argent, or blanc, platine, acier' },
  neutre: { main: 'or', text: 'Les deux vous vont : or rose, or jaune ou argent, sans les mélanger au hasard' },
};
const vivid = (c) => labOf(COLOR[c].hex).C > 48;

/**
 * Affine une palette de saison selon la carnation.
 * @param {{best: string[], avoid: string[]}} base  palette de la saison
 * @param {{skin?: string, undertone?: 'chaud'|'froid'|'neutre', warm: boolean, soft?: boolean}} o
 */
export function refine(base, { skin, undertone, warm, soft, light }) {
  const s = skinOf(skin), side = warm ? 'chaud' : 'froid', metals = METALS[undertone || side];
  const low = LOW[side].filter(c => !(soft && c === 'noir'));
  if (!s) return { ...base, close: [], low, metals, nude: null, skinNote: '', added: [], removed: [] };
  let lifts = [...new Set([...s.lift, ...(warm ? s.warm : s.cool)])].filter(c => !s.close.includes(c));
  if (soft) lifts = lifts.filter(c => !vivid(c));
  if (light) lifts = lifts.filter(c => labOf(COLOR[c].hex).L > 45 || c === 'marine'); // ensemble clair : pas de foncé massif au col
  // Peau claire à mate : on respecte les couleurs déconseillées par la saison. Peau hâlée à très foncée : ces interdits,
  // pensés pour des peaux claires, ne tiennent plus face au contraste ; la carnation l'emporte.
  if (!s.dark) lifts = lifts.filter(c => !base.avoid.includes(c));
  const kept = base.best.filter(c => !s.close.includes(c));
  const best = [...new Set([...kept.filter(c => lifts.includes(c)), ...lifts.slice(0, 5), ...kept, ...lifts])].slice(0, 14);
  const avoid = base.avoid.filter(c => !best.includes(c) && !s.close.includes(c));
  return { ...base, best, avoid, close: s.close.filter(c => !best.includes(c)), low, metals, nude: s.nude, skinNote: s.note,
    added: best.filter(c => !base.best.includes(c)), removed: base.best.filter(c => !best.includes(c)) };
}
