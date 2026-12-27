// BESOINS PARTICULIERS : ils agissent réellement sur les tenues proposées (Profil › Besoins particuliers).
// Une pièce verrouillée par la personne passe toujours : c'est elle qui décide.
import { CAT } from './data/catalog.js';

export const NEEDS = [
  { id: 'couvrant', label: 'Tenues couvrantes', hint: 'Pas de short, de jupe courte ni d’épaules nues. Coupes près du corps évitées.' },
  { id: 'grossesse', label: 'Grossesse', hint: 'Robes et coupes souples d’abord. Ni ceinture, ni bas ajusté sans élasticité.' },
  { id: 'assis', label: 'Fauteuil, position assise', hint: 'Vestes courtes et bas souples d’abord. Manteaux longs et jupes courtes évités.' },
  { id: 'facile', label: 'Enfilage facile', hint: 'Moins de boutons et de lacets : mailles, sweats, mocassins.' },
  { id: 'plat', label: 'Chaussures plates seulement', hint: 'Aucun talon proposé.' },
  { id: 'sans-laine', label: 'Sans laine', hint: 'Peau sensible ou allergie : ni laine, ni cachemire, ni tweed.' },
  { id: 'sans-animal', label: 'Sans matière animale', hint: 'Ni cuir, ni daim, ni laine, ni cachemire, ni soie.' },
];
export const NEED = Object.fromEntries(NEEDS.map(n => [n.id, n]));

const txt = (it) => `${it.name || ''} ${it.notes || ''} ${(it.features || []).join(' ')}`.toLowerCase();
const STRETCH = /stretch|élasti|elasti|grossesse|maternité|cordon|jogging|legging|jersey/;
const BARE = /sans manches|débardeur|bretelle|dos nu|bustier|crop|transparent|décolleté/;
const SHORT_HEM = /court|mini/;

/** Ajustement de note d'une pièce. -Infinity : jamais proposée. */
export function needScore(it, needs) {
  if (!needs?.length) return 0;
  const cat = CAT[it.category], t = txt(it), tight = ['slim', 'ajustée'].includes(it.fit);
  let s = 0;
  for (const n of needs) {
    if (n === 'couvrant') {
      if (it.category === 'short' || (['jupe', 'robe', 'combinaison'].includes(it.category) && SHORT_HEM.test(t)) || BARE.test(t)) return -Infinity;
      if (tight && cat.slot !== 'accessory') s -= 1.5;
      if (['ample', 'droite'].includes(it.fit)) s += 0.5;
      if (['tshirt', 'polo', 'top'].includes(it.category) && !/manches? longues?/.test(t)) s -= 1.5;
    } else if (n === 'grossesse') {
      if (/ceinture/.test(t) && cat.slot === 'accessory') return -Infinity;
      if (cat.slot === 'bottom' && !STRETCH.test(t)) s -= tight ? 4 : 1.8;
      if (it.category === 'robe' || STRETCH.test(t)) s += 1.5;
      if (cat.slot === 'top' && ['ample', 'oversize'].includes(it.fit)) s += 0.8;
      if (it.category === 'escarpins' || (cat.slot === 'shoes' && /talon/.test(t))) s -= 4;
    } else if (n === 'assis') {
      if (it.category === 'manteau') s -= /long/.test(t) ? 3 : 0.8;
      if (it.category === 'veste' && !/long/.test(t)) s += 0.6;
      if (cat.slot === 'bottom') s += tight && !STRETCH.test(t) ? -1.5 : ['droite', 'ample'].includes(it.fit) || STRETCH.test(t) ? 0.7 : 0;
      if (['jupe', 'robe'].includes(it.category) && SHORT_HEM.test(t)) s -= 3;
    } else if (n === 'facile') {
      if (it.category === 'chemise' || /lacets|boutons/.test(t)) s -= 1.4;
      if (['pull', 'sweat', 'tshirt'].includes(it.category) || /mocassin|sans lacets|chelsea|zip/.test(t) || STRETCH.test(t)) s += 0.8;
    } else if (n === 'plat') { if (it.category === 'escarpins' || (cat.slot === 'shoes' && /talon/.test(t) && !/sans talon|talon plat/.test(t))) return -Infinity;
    } else if (n === 'sans-laine') { if (['laine', 'cachemire', 'tweed'].includes(it.material) || /mohair|alpaga|angora/.test(t)) return -Infinity;
    } else if (n === 'sans-animal') { if (['cuir', 'daim', 'laine', 'cachemire', 'soie', 'tweed'].includes(it.material) && !/végan|vegan|similicuir|simili/.test(t)) return -Infinity; if (/fourrure véritable|peau lainée|mohair|alpaga|angora/.test(t)) return -Infinity; }
  }
  return s;
}
