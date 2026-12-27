// MENSURATIONS : tailles estimées, silhouette suggérée, longueurs et retouches. Calcul local, rien n'est envoyé.
// Repères de confection courants (veste homme = demi-tour de poitrine, W = tour de taille en pouces, barème femme de 4 en 4 cm).
// Chaque marque a le sien : on parle toujours d'une taille « de départ ».
export const MEASURES = [
  { id: 'chest', label: 'Poitrine', min: 60, max: 170, how: 'Au plus fort de la poitrine, ruban horizontal, bras relâchés.' },
  { id: 'waist', label: 'Taille', min: 45, max: 170, how: 'Au creux de la taille, sans rentrer le ventre.' },
  { id: 'belt', label: 'Ceinture', min: 50, max: 170, how: 'Là où vous portez vos pantalons, souvent 5 à 8 cm sous la taille.' },
  { id: 'hips', label: 'Hanches', min: 60, max: 180, how: 'Au plus large des fesses, pieds joints.' },
  { id: 'shoulders', label: 'Carrure', min: 30, max: 65, how: 'Dans le dos, d’une pointe d’épaule à l’autre.' },
  { id: 'neck', label: 'Cou', min: 28, max: 60, how: 'À la base du cou, un doigt glissé sous le ruban.' },
  { id: 'inseam', label: 'Entrejambe', min: 55, max: 105, how: 'De l’entrejambe au sol, pieds nus.' },
  { id: 'foot', label: 'Pied', min: 20, max: 34, how: 'Du talon à l’orteil le plus long, debout. Prenez le pied le plus grand.' },
];
const LETTERS = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL'];
const letter = (v, first, step) => LETTERS[Math.max(0, Math.min(LETTERS.length - 1, Math.floor((v - first) / step)))];
const even = (n) => Math.round(n / 2) * 2;
const womanSize = (v, base) => { const n = 34 + 2 * Math.round((v - base) / 4); return n >= 32 && n <= 60 ? n : null; }; // base = milieu du 34
const WOMAN = { chest: 80, waist: 62, hips: 88 };

/** Tailles de départ : [{ id, label, size, why }]. cut : 'homme' | 'femme'. */
export function sizes(m = {}, cut = 'homme') {
  const out = [], add = (id, label, size, why) => size && out.push({ id, label, size: String(size), why });
  if (cut === 'femme') {
    const t = m.chest && womanSize(m.chest, WOMAN.chest), w = m.waist && womanSize(m.waist, WOMAN.waist), hp = m.hips && womanSize(m.hips, WOMAN.hips);
    const word = (n) => LETTERS[Math.max(0, Math.min(7, Math.floor((n - 32) / 4)))];
    if (t) add('haut', 'Hauts, vestes, chemisiers', `${t} (${word(t)})`, 'selon la poitrine');
    const low = Math.max(w || 0, hp || 0);
    if (low) add('bas', 'Pantalons, jupes', low, !w || !hp ? `selon ${hp ? 'les hanches' : 'la taille'}` : hp > w ? 'selon les hanches, à reprendre à la taille' : w > hp ? 'selon la taille, à reprendre aux hanches' : 'taille et hanches d’accord');
    const dress = Math.max(t || 0, low);
    if (t && low) add('robe', 'Robes, combinaisons', dress, t === low ? 'poitrine et hanches d’accord' : t > low ? 'selon la poitrine, la plus grande mesure' : 'selon le bas du corps : une forme évasée se prend selon la poitrine');
  } else {
    if (m.chest) { add('haut', 'T-shirts, pulls, polos', letter(m.chest, 80, 8), 'selon la poitrine'); add('veste', 'Vestes, costumes, manteaux', even(m.chest / 2), 'moitié du tour de poitrine'); }
    if (m.neck) add('chemise', 'Chemises, col', Math.round(m.neck + 1), 'tour de cou plus 1 cm d’aisance');
    const b = m.belt || m.waist;
    if (b) add('bas', 'Pantalons', `${even(b / 2)} (W${Math.round(b / 2.54)})`, m.belt ? 'selon la ceinture' : 'selon la taille. Mesurez aussi la ceinture, c’est plus juste');
  }
  if (cut === 'femme' && (m.belt || m.waist)) add('jean', 'Jeans', `W${Math.round((m.belt || m.waist) / 2.54)}`, m.belt ? 'selon la ceinture' : 'selon la taille');
  if (m.inseam) add('longueur', 'Longueur de jean', `L${even((m.inseam - 3) / 2.54)}`, 'entrejambe moins 3 cm, pour un ourlet qui effleure la chaussure');
  if (m.foot) { const p = (m.foot + 1.5) * 1.5; add('chaussure', 'Chaussures', Math.round(p * 2) / 2, 'longueur du pied plus 1,5 cm d’aisance'); }
  return out;
}

/** Taille de départ pour un type de vêtement, ou null. */
export function sizeFor(category, m, cut) {
  const s = Object.fromEntries(sizes(m, cut).map(x => [x.id, x]));
  const key = { tshirt: 'haut', polo: 'haut', pull: 'haut', sweat: 'haut', top: 'haut', blouse: 'haut', chemise: cut === 'femme' ? 'haut' : 'chemise', veste: cut === 'femme' ? 'haut' : 'veste', manteau: cut === 'femme' ? 'haut' : 'veste', costume: cut === 'femme' ? 'robe' : 'veste',
    pantalon: 'bas', short: 'bas', jupe: 'bas', jean: 'bas', robe: 'robe', combinaison: 'robe', chaussures: 'chaussure', baskets: 'chaussure', bottes: 'chaussure', escarpins: 'chaussure', ballerines: 'chaussure', sandales: 'chaussure' }[category];
  return s[key] || (category === 'chemise' && s.haut) || null;
}

/** Morphologie que les mesures suggèrent : { id, why } ou null. La personne reste libre de choisir. */
export function morphoFrom(m = {}, cut = 'homme') {
  const { chest: c, waist: w, hips: h } = m;
  if (!c || !w || !h) return null;
  const why = `poitrine ${c}, taille ${w}, hanches ${h} cm`;
  if (w >= Math.max(c, h)) return { id: c < w - 4 && h < w - 4 ? 'd' : 'o', why };
  if (cut === 'femme') {
    // Le barème standard a déjà des hanches 8 cm plus larges que la poitrine
    if (h - c >= 13) return { id: 'a', why };
    if (c - h >= 3) return { id: 'v', why };
    const r = w / ((c + h) / 2);
    return { id: r <= 0.7 ? '8' : r <= 0.78 ? 'x' : r >= 0.93 ? 'o' : 'rectangle', why };
  }
  if (h - c >= 5) return { id: 'a', why };
  if (c - w >= 22) return { id: 'v', why };
  if (c - w >= 15) return { id: 't', why };
  return { id: c - w < 4 ? 'o' : 'rectangle', why };
}

/** Conseils tirés des mesures et de la stature. */
export function fitTips(m = {}, cut = 'homme', height = null) {
  const t = [], { chest: c, waist: w, belt: b, hips: h, inseam } = m, low = b || w;
  if (cut !== 'femme' && c && low) {
    const d = c - low;
    if (d >= 19) t.push(`${d} cm d’écart entre poitrine et taille : une veste standard flottera à la taille. Prenez-la à la bonne carrure et faites-la cintrer. Évitez les costumes vendus d’un bloc.`);
    else if (d >= 8) t.push(`${d} cm d’écart entre poitrine et taille : les costumes standards sont faits pour vous (12 cm d’écart en moyenne).`);
    else t.push(`Poitrine et taille sont proches (${c} et ${low} cm) : prenez veste et pantalon séparément, ou une coupe confort. Une veste deux boutons portée ouverte tombera mieux.`);
  }
  if (cut === 'femme' && w && h) {
    const d = h - w;
    if (d >= 32) t.push(`${d} cm entre taille et hanches : achetez le pantalon aux hanches, puis faites reprendre la taille. Les tailles élastiquées dans le dos évitent la retouche.`);
    else if (d <= 18) t.push(`${d} cm entre taille et hanches : les coupes droites et tailles basses à mi-hautes tombent bien sans retouche.`);
  }
  if (inseam && height) {
    const r = inseam / height;
    if (r < 0.445) t.push('Vos jambes sont plutôt courtes par rapport au buste : taille haute, veste courte et chaussures de la couleur du pantalon les allongent.');
    else if (r > 0.485) t.push('Vos jambes sont longues par rapport au buste : vestes à mi-fesse, hauts portés dehors et ceinture visible équilibrent.');
    else t.push('Jambes et buste sont équilibrés : toutes les longueurs de veste vous vont.');
  }
  if (inseam) t.push(`Ourlet : sur vous, un pantalon mesure environ ${inseam - 3} cm d’entrejambe pour effleurer la chaussure, ${inseam - 7} cm pour montrer la cheville.`);
  return t;
}

/** Ce qu'un retoucheur sait faire, et ce qui ne se rattrape pas. */
export const TAILORING = [
  { k: 'Facile', v: 'Ourlet de pantalon ou de jupe, taille reprise de 2 à 4 cm, manches de veste raccourcies par le bas, chemise cintrée dans le dos.' },
  { k: 'Possible, plus cher', v: 'Veste cintrée sur les côtés, jambe fuselée, robe reprise à la poitrine, manteau raccourci.' },
  { k: 'À éviter', v: 'Épaules trop larges ou trop étroites, veste trop courte, fourche de pantalon trop haute. Mieux vaut changer de taille.' },
  { k: 'En cabine', v: 'La couture d’épaule tombe au bord de l’os. La veste ferme sans faire de X. Asseyez-vous, levez les bras, marchez.' },
];
