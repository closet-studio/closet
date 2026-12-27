// CONSEILS DE PORT : chaque phrase naît des pièces réellement présentes dans la tenue (matière, col, coupe, longueur, météo).
// Aucune formule passe-partout : si aucune règle ne s'applique, aucun conseil n'est affiché.
import { CAT, COLOR, colorFamily, formalityOf, warmthOf } from './data/catalog.js';
import { tone } from './colorlab.js';
import { accessoryType, isLoud } from './quality.js';
import { profile } from './personal.js';
import { le, du, many, Cap } from './words.js';

const slot = (it) => CAT[it.category]?.slot;
const txt = (it) => `${it.name} ${it.notes || ''} ${(it.features || []).join(' ')}`.toLowerCase();
const col = (it) => (COLOR[it.colors?.[0]]?.label || '').toLowerCase();
const fam = (it) => colorFamily(it.colors?.[0]);
const LIGHT = ['blanc', 'ecru'];

/** @returns {string[]} conseils classés par utilité */
export function wearingAdvice(items, ctx = {}, max = 3) {
  const core = items.filter(i => slot(i) !== 'accessory');
  const tops = core.filter(i => slot(i) === 'top'), mid = tops.find(i => CAT[i.category].layer === 'mid' || /manches longues/.test(txt(i)) && i.category === 'polo'), base = tops.find(i => i !== mid) || (mid ? null : tops[0]);
  const top = mid || base, bottom = core.find(i => slot(i) === 'bottom'), shoes = core.find(i => slot(i) === 'shoes'), outer = core.find(i => slot(i) === 'outer');
  const belt = items.find(i => accessoryType(i) === 'ceinture'), scarf = items.find(i => accessoryType(i) === 'echarpe'), watch = items.find(i => accessoryType(i) === 'montre'), bag = items.find(i => accessoryType(i) === 'sac');
  const p = profile(), out = [], add = (prio, t) => out.push({ prio, t });
  const active = ['sport', 'rando'].includes(ctx.style);
  const pleats = bottom && /pinces|costume/.test(txt(bottom)), temp = ctx.temp;

  if (active) {
    if (ctx.style === 'rando' && outer) add(9, `En montée, ${le(outer)} reste dans le sac. Remettez-${many(outer) ? 'les' : /^la /.test(le(outer)) ? 'la' : 'le'} dès l’arrêt.`);
    if (shoes && /trail|randonn/.test(txt(shoes))) add(7, `Chaussettes techniques montantes, pas de coton.`);
    if (top?.material === 'coton') add(8, `${Cap(le(top))} est en coton et garde la transpiration. Prenez un rechange.`);
    return out.sort((a, b) => b.prio - a.prio).slice(0, max).map(x => x.t);
  }
  // Superpositions
  if (mid && base && mid !== base) {
    if (base.category === 'chemise') add(9, `Sortez le col ${du(base)}, et laissez dépasser un peu le poignet.`);
    else if (LIGHT.includes(fam(base))) add(8, `Laissez dépasser un peu ${le(base)} sous ${le(mid)}.`);
    else add(6, `Rentrez ${le(base)} dans le pantalon, on ne doit pas le voir sous ${le(mid)}.`);
  }
  if (outer && top && /capuche/.test(txt(outer)) && (top.category === 'sweat' && /hoodie|capuche/.test(txt(top)))) add(9, `Deux capuches : sortez celle ${du(top)}, laissez l’autre à plat.`);
  if (outer && /sans manches|gilet/.test(txt(outer))) add(8, `Portez ${le(outer)} sans fermer${top ? ` sur ${le(top)}` : ''}.`);
  else if (outer && p?.silhouette === 'forte' && outer.category === 'veste') add(6, `Portez ${le(outer)} sans fermer, ça affine.`);
  if (outer && /blouson|aviateur|teddy/.test(txt(outer)) && top && ['pull', 'sweat'].includes(top.category)) add(5, `${Cap(le(top))} ne doit pas trop dépasser sous ${le(outer)} : deux doigts, pas plus.`);
  // Haut / bas
  if (pleats && base && !mid && ['tshirt', 'polo', 'chemise', 'top', 'blouse'].includes(base.category)) add(8, `Rentrez ${le(base)} dans ${le(bottom)}${p?.stature === 'petite' ? ', ça allonge la jambe' : ', avec des pinces c’est plus net'}.`);
  if (bottom && ['ample', 'oversize'].includes(bottom.fit) && top) add(8, `${Cap(le(bottom))} est ample : rentrez au moins l’avant ${du(top)}.`);
  if (pleats && shoes?.category === 'baskets') add(7, `${Cap(le(bottom))} doit s’arrêter juste au-dessus ${du(shoes)}, sans plisser.`);
  if (bottom?.fit === 'slim' && shoes?.category === 'bottes') add(6, `Pas de revers : ${le(bottom)} tombe sur ${le(shoes)}.`);
  if (bottom && bottom.category !== 'jupe' && /court/.test(txt(bottom)) && shoes && !['sandales', 'escarpins', 'ballerines'].includes(shoes.category)) add(7, `${Cap(le(bottom))} est court : ${shoes.category === 'bottes' ? 'les boots doivent monter jusqu’à l’ourlet' : `chaussettes ${temp != null && temp < 12 ? `fines, couleur ${col(bottom)}` : 'invisibles'}`}.`);
  if (bottom?.category === 'short' && shoes?.category === 'baskets') add(5, `Chaussettes invisibles.`);
  if (base?.category === 'chemise' && base.material === 'lin') add(7, `Le lin se froisse, c’est normal. Roulez les manches deux fois.`);
  if (p?.stature === 'petite' && top && bottom && Math.abs((tone(top)?.L || 0) - (tone(bottom)?.L || 0)) > 50 && !pleats) add(6, `Rentrez l’avant ${du(top)}, ça allonge la jambe.`);
  // Robes, jupes, chaussures fines
  const dress = core.find(i => ['robe', 'combinaison'].includes(i.category)), skirt = bottom?.category === 'jupe' ? bottom : null;
  if (skirt && top) add(8, `Rentrez ${le(top)} dans la jupe, au moins devant : la taille se voit.`);
  if ((dress?.category === 'robe' || skirt) && temp != null && temp < 12) add(8, shoes && ['noir', 'marron', 'marine', 'anthracite', 'bordeaux'].includes(fam(shoes)) ? `Collants opaques, de la même couleur que ${le(shoes)}.` : `Collants opaques, de la couleur ${du(dress || skirt)}.`);
  if ((dress?.category === 'robe' || skirt) && shoes?.category === 'bottes') add(6, `${Cap(le(shoes))} : laissez un peu de peau ou de collant sous l’ourlet, ou rien du tout.`);
  if (dress && outer) add(6, `Portez ${le(outer)} sans fermer sur ${le(dress)}.`);
  if (shoes?.category === 'escarpins' && bottom && bottom !== skirt) add(5, `L’ourlet ${du(bottom)} se règle avec ces escarpins : il couvre le haut du talon.`);
  if (shoes?.category === 'ballerines' && bottom && bottom !== skirt) add(5, `Montrez la cheville : les ballerines demandent un bas court ou fuselé.`);
  // Mailles et textures
  if (top && /torsad|côtel/.test(txt(top))) add(5, `${Cap(le(top))} a déjà du relief. Pas d’autre grosse maille${scarf ? ', et l’écharpe sans nœud' : ''}.`);
  // Cuirs et métal
  if (belt && shoes && fam(belt) === fam(shoes)) add(6, `La ceinture est de la même couleur que ${le(shoes)}, c’est ce qu’il faut.`);
  if (watch && belt && /acier|argent|métal/.test(txt(watch) + (watch.material || ''))) add(3, `Boucle de ceinture argentée, comme la montre.`);
  if (watch && base?.category === 'chemise') add(4, `Le poignet de la chemise s’arrête juste au-dessus de la montre.`);
  // Rappels de couleur
  if (shoes && top && LIGHT.includes(fam(shoes)) && LIGHT.includes(fam(top)) && bottom && !LIGHT.includes(fam(bottom))) add(6, `Clair en haut et aux pieds : ${le(shoes)} doivent être propres.`);
  if (scarf && outer) add(6, isLoud(scarf) ? `L’écharpe suffit comme motif. Portez-la à plat, sous ${le(outer)}.` : `Glissez l’écharpe dans le col ${du(outer)}.`);
  if (bag && isLoud(bag)) add(4, `Le sac a déjà un motif, évitez un autre logo.`);
  // Météo
  if (ctx.rain && shoes?.material === 'daim') add(10, `Il va pleuvoir et ${le(shoes)} sont en daim. Prenez une paire en cuir.`);
  if (temp != null && temp < 5 && outer && warmthOf(outer) >= 3 && !scarf) add(6, `${Math.round(temp)} °C et pas d’écharpe : fermez ${le(outer)} jusqu’en haut.`);
  if (temp != null && temp >= 10 && temp < 17 && outer && mid) add(4, `Vous pouvez enlever ${le(outer)} à l’intérieur, la tenue marche sans.`);
  if (shoes?.category === 'bottes' && formalityOf(shoes) >= 4 && pleats) add(6, `${Cap(le(shoes))} se portent sous ${le(bottom)}. ${shoes.material === 'daim' ? 'Un coup de brosse avant de sortir' : 'Un coup de cirage avant de sortir'}.`);
  const seen = new Set();
  return out.sort((a, b) => b.prio - a.prio).filter(x => !seen.has(x.t) && seen.add(x.t)).slice(0, max).map(x => x.t);
}
