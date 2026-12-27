// Référentiel métier : catégories, couleurs, styles, occasions, matières.
// Toute la connaissance « mode » du moteur local part de ce fichier.

/** slot : emplacement dans une tenue. warmth : 0 (très léger) → 3 (très chaud).
 *  formality : [min, max] sur une échelle 1 (sport) → 5 (cérémonie). */
export const CATEGORIES = [
  { id: 'tshirt', label: 'T-shirts', one: 'T-shirt', slot: 'top', layer: 'base', warmth: 0, formality: [1, 3], fit: 'droite' },
  { id: 'chemise', label: 'Chemises', one: 'Chemise', slot: 'top', layer: 'base', warmth: 1, formality: [2, 5], fit: 'ajustée' },
  { id: 'polo', label: 'Polos', one: 'Polo', slot: 'top', layer: 'base', warmth: 0, formality: [2, 4], fit: 'ajustée' },
  { id: 'top', label: 'Tops', one: 'Top', slot: 'top', layer: 'base', warmth: 0, formality: [1, 4], fit: 'ajustée', fem: true },
  { id: 'blouse', label: 'Blouses', one: 'Blouse', slot: 'top', layer: 'base', warmth: 1, formality: [2, 5], fit: 'droite', fem: true },
  { id: 'pull', label: 'Pulls', one: 'Pull', slot: 'top', layer: 'mid', warmth: 2, formality: [2, 4], fit: 'droite' },
  { id: 'sweat', label: 'Sweats', one: 'Sweat', slot: 'top', layer: 'mid', warmth: 2, formality: [1, 2], fit: 'ample' },
  { id: 'robe', label: 'Robes', one: 'Robe', slot: 'onepiece', warmth: 1, formality: [2, 5], fit: 'droite' },
  { id: 'combinaison', label: 'Combinaisons', one: 'Combinaison', slot: 'onepiece', warmth: 1, formality: [2, 5], fit: 'droite', fem: true },
  { id: 'veste', label: 'Vestes', one: 'Veste', slot: 'outer', warmth: 1, formality: [2, 5], fit: 'ajustée' },
  { id: 'manteau', label: 'Manteaux', one: 'Manteau', slot: 'outer', warmth: 3, formality: [2, 5], fit: 'droite' },
  { id: 'pantalon', label: 'Pantalons', one: 'Pantalon', slot: 'bottom', warmth: 1, formality: [2, 5], fit: 'droite' },
  { id: 'jean', label: 'Jeans', one: 'Jean', slot: 'bottom', warmth: 1, formality: [1, 3], fit: 'droite' },
  { id: 'short', label: 'Shorts', one: 'Short', slot: 'bottom', warmth: 0, formality: [1, 2], fit: 'droite' },
  { id: 'jupe', label: 'Jupes', one: 'Jupe', slot: 'bottom', warmth: 0, formality: [2, 4], fit: 'droite' },
  { id: 'costume', label: 'Costumes', one: 'Costume', slot: 'suit', warmth: 2, formality: [4, 5], fit: 'ajustée' },
  { id: 'chaussures', label: 'Chaussures', one: 'Chaussures', slot: 'shoes', warmth: 1, formality: [3, 5] },
  { id: 'baskets', label: 'Baskets', one: 'Baskets', slot: 'shoes', warmth: 1, formality: [1, 3] },
  { id: 'bottes', label: 'Bottes', one: 'Bottes', slot: 'shoes', warmth: 3, formality: [2, 4] },
  { id: 'escarpins', label: 'Escarpins', one: 'Escarpins', slot: 'shoes', warmth: 1, formality: [3, 5], fem: true },
  { id: 'ballerines', label: 'Ballerines', one: 'Ballerines', slot: 'shoes', warmth: 0, formality: [2, 4], fem: true },
  { id: 'sandales', label: 'Sandales', one: 'Sandales', slot: 'shoes', warmth: 0, formality: [1, 4] },
  { id: 'accessoire', label: 'Accessoires', one: 'Accessoire', slot: 'accessory', warmth: 1, formality: [1, 5] },
  { id: 'sac', label: 'Sacs', one: 'Sac', slot: 'accessory', warmth: 1, formality: [1, 5] },
  { id: 'montre', label: 'Montres', one: 'Montre', slot: 'accessory', warmth: 1, formality: [2, 5] },
  { id: 'bijou', label: 'Bijoux', one: 'Bijou', slot: 'accessory', warmth: 1, formality: [1, 5] },
];
/** Types proposés dans les listes : le vestiaire féminin passe à la fin pour une orientation masculine, rien n'est caché. */
export const categoriesFor = (gender) => (gender === 'homme' ? [...CATEGORIES.filter(c => !c.fem), ...CATEGORIES.filter(c => c.fem)] : CATEGORIES);
/** Robe ou combinaison, chaussures de ville… : regroupements utiles aux règles. */
export const DRESSY_SHOES = ['chaussures', 'escarpins', 'ballerines'];
export const CAT = Object.fromEntries(CATEGORIES.map(c => [c.id, c]));

export const SLOT_LABEL = { top: 'Haut', bottom: 'Bas', shoes: 'Chaussures', outer: 'Veste', accessory: 'Accessoire', onepiece: 'Robe ou combinaison', suit: 'Costume', mid: 'Maille' };

/** Couleurs nommées. neutral : 2 = neutre absolu, 1 = neutre « terre » (se marie très largement), 0 = couleur d'accent. */
export const COLORS = [
  { id: 'noir', label: 'Noir', hex: '#1E1E1E', neutral: 2 },
  { id: 'blanc', label: 'Blanc', hex: '#FAFAF7', neutral: 2 },
  { id: 'ecru', label: 'Écru', hex: '#EEE6D6', neutral: 2 },
  { id: 'gris-clair', label: 'Gris clair', hex: '#C9C8C4', neutral: 2 },
  { id: 'anthracite', label: 'Anthracite', hex: '#4A4B4D', neutral: 2 },
  { id: 'marine', label: 'Marine', hex: '#1F2A44', neutral: 1 },
  { id: 'beige', label: 'Beige', hex: '#D9C7A7', neutral: 2 },
  { id: 'camel', label: 'Camel', hex: '#B98A55', neutral: 1 },
  { id: 'marron', label: 'Marron', hex: '#5E4130', neutral: 1 },
  { id: 'kaki', label: 'Kaki', hex: '#7D7A55', neutral: 1 },
  { id: 'olive', label: 'Vert olive', hex: '#5B6140', neutral: 1 },
  { id: 'denim', label: 'Denim', hex: '#4F6D8F', neutral: 1 },
  { id: 'bleu-ciel', label: 'Bleu ciel', hex: '#A9C4DE', neutral: 0 },
  { id: 'bleu', label: 'Bleu', hex: '#2F5FA8', neutral: 0 },
  { id: 'vert', label: 'Vert', hex: '#2F6B4A', neutral: 0 },
  { id: 'bordeaux', label: 'Bordeaux', hex: '#6B1F2A', neutral: 1 },
  { id: 'rouge', label: 'Rouge', hex: '#B3302C', neutral: 0 },
  { id: 'rose', label: 'Rose', hex: '#E5B4B8', neutral: 0 },
  { id: 'jaune', label: 'Jaune', hex: '#E3BE45', neutral: 0 },
  { id: 'orange', label: 'Orange', hex: '#D9732F', neutral: 0 },
  { id: 'violet', label: 'Violet', hex: '#5E4A86', neutral: 0 },
  // Nuances fines (colorimétrie 12 saisons). `family` : couleur de base équivalente pour les règles de stylisme.
  { id: 'ivoire', label: 'Ivoire', hex: '#F4EFE3', neutral: 2, family: 'ecru' },
  { id: 'sable', label: 'Sable', hex: '#CDB891', neutral: 2, family: 'beige' },
  { id: 'taupe', label: 'Taupe', hex: '#8B7D6B', neutral: 1, family: 'marron' },
  { id: 'cognac', label: 'Cognac', hex: '#9A5B2E', neutral: 1, family: 'camel' },
  { id: 'chocolat', label: 'Chocolat', hex: '#3E2A20', neutral: 1, family: 'marron' },
  { id: 'gris-perle', label: 'Gris perle', hex: '#DADBDD', neutral: 2, family: 'gris-clair' },
  { id: 'gris-moyen', label: 'Gris moyen', hex: '#8E8E8E', neutral: 2, family: 'gris-clair' },
  { id: 'argent', label: 'Argenté', hex: '#BFC1C4', neutral: 2, family: 'gris-clair' },
  { id: 'bleu-glacier', label: 'Bleu glacier', hex: '#CFE0EC', neutral: 0, family: 'bleu-ciel' },
  { id: 'bleu-ardoise', label: 'Bleu ardoise', hex: '#5B6E80', neutral: 1, family: 'denim' },
  { id: 'bleu-petrole', label: 'Bleu pétrole', hex: '#1F4E5A', neutral: 1, family: 'marine' },
  { id: 'bleu-roi', label: 'Bleu roi', hex: '#2541B2', neutral: 0, family: 'bleu' },
  { id: 'turquoise', label: 'Turquoise', hex: '#2BB3B1', neutral: 0, family: 'bleu' },
  { id: 'menthe', label: 'Vert menthe', hex: '#A8D8C0', neutral: 0, family: 'vert' },
  { id: 'vert-sauge', label: 'Vert sauge', hex: '#9CAF94', neutral: 1, family: 'kaki' },
  { id: 'vert-pomme', label: 'Vert pomme', hex: '#8DC63F', neutral: 0, family: 'vert' },
  { id: 'emeraude', label: 'Émeraude', hex: '#1F7A55', neutral: 0, family: 'vert' },
  { id: 'vert-sapin', label: 'Vert sapin', hex: '#1E3B2F', neutral: 1, family: 'vert' },
  { id: 'moutarde', label: 'Moutarde', hex: '#C9A227', neutral: 0, family: 'jaune' },
  { id: 'or', label: 'Doré', hex: '#C8A951', neutral: 0, family: 'jaune' },
  { id: 'peche', label: 'Pêche', hex: '#F2B99A', neutral: 0, family: 'orange' },
  { id: 'corail', label: 'Corail', hex: '#EE7A62', neutral: 0, family: 'orange' },
  { id: 'terracotta', label: 'Terracotta', hex: '#C46A4A', neutral: 0, family: 'orange' },
  { id: 'rouille', label: 'Rouille', hex: '#A44A26', neutral: 0, family: 'orange' },
  { id: 'rouge-brique', label: 'Rouge brique', hex: '#9C3B2A', neutral: 0, family: 'rouge' },
  { id: 'framboise', label: 'Framboise', hex: '#A3214F', neutral: 0, family: 'rouge' },
  { id: 'fuchsia', label: 'Fuchsia', hex: '#C2185B', neutral: 0, family: 'rose' },
  { id: 'vieux-rose', label: 'Vieux rose', hex: '#C08C8E', neutral: 0, family: 'rose' },
  { id: 'prune', label: 'Prune', hex: '#5A2A4A', neutral: 1, family: 'bordeaux' },
  { id: 'lavande', label: 'Lavande', hex: '#B8A9D4', neutral: 0, family: 'violet' },
];
COLORS.forEach(c => { if (!c.family) c.family = c.id; });
export const COLOR = Object.fromEntries(COLORS.map(c => [c.id, c]));
/** Couleur de base d'une nuance (ex. chocolat → marron), pour les règles de stylisme. */
export const colorFamily = (id) => COLOR[id]?.family || id;

export const SEASONS = [
  { id: 'printemps', label: 'Printemps' },
  { id: 'ete', label: 'Été' },
  { id: 'automne', label: 'Automne' },
  { id: 'hiver', label: 'Hiver' },
];
export const SEASON = Object.fromEntries(SEASONS.map(s => [s.id, s]));

export const MATERIALS = ['coton', 'lin', 'laine', 'cachemire', 'maille', 'denim', 'cuir', 'daim', 'soie', 'velours', 'tweed', 'polyester', 'technique'];
export const MATERIAL_WARMTH = { lin: -1, soie: -0.5, coton: 0, polyester: 0, technique: 0, denim: 0, cuir: 0.5, daim: 0.5, maille: 1, velours: 1, laine: 1, tweed: 1.5, cachemire: 1.5 };

export const FITS = ['ajustée', 'droite', 'ample', 'oversize', 'slim'];

/** Profils de styles : affinités par catégorie, couleurs et matières, formalité cible. */
export const STYLES = [
  { id: 'casual', label: 'Casual', formality: 2,
    cats: { tshirt: 3, sweat: 2, jean: 3, baskets: 3, pull: 2, chemise: 1, short: 1, veste: 1, top: 2, blouse: 1, ballerines: 2, sandales: 2, robe: 1, jupe: 1, combinaison: 1 },
    colors: [], materials: ['coton', 'denim'] },
  { id: 'casual-chic', label: 'Casual chic', formality: 3,
    cats: { chemise: 3, pull: 3, polo: 2, jean: 2, pantalon: 3, veste: 3, chaussures: 2, baskets: 2, montre: 2, manteau: 2, tshirt: 1, top: 2, blouse: 3, combinaison: 2, ballerines: 3, escarpins: 1, sandales: 2, robe: 2, jupe: 2, bijou: 2 },
    colors: ['marine', 'blanc', 'beige', 'camel', 'gris-clair', 'denim', 'ecru'], materials: ['coton', 'laine', 'maille', 'daim'] },
  { id: 'elegant', label: 'Élégant', formality: 4,
    cats: { chemise: 3, costume: 3, pantalon: 3, veste: 3, manteau: 3, chaussures: 3, montre: 3, pull: 1, robe: 3, blouse: 3, combinaison: 3, escarpins: 3, ballerines: 1, top: 1, jupe: 3, bijou: 3 },
    colors: ['noir', 'marine', 'anthracite', 'blanc', 'bordeaux', 'camel'], materials: ['laine', 'soie', 'cachemire', 'cuir'] },
  { id: 'minimaliste', label: 'Minimaliste', formality: 3,
    cats: { tshirt: 3, pull: 3, pantalon: 3, chemise: 2, manteau: 2, baskets: 2, chaussures: 2, jean: 1, top: 3, blouse: 2, combinaison: 2, ballerines: 2, escarpins: 2, sandales: 2, robe: 2, jupe: 2, bijou: 1 },
    colors: ['noir', 'blanc', 'ecru', 'gris-clair', 'anthracite', 'beige'], materials: ['coton', 'laine', 'cachemire'], mono: true },
  { id: 'streetwear', label: 'Streetwear', formality: 1,
    cats: { sweat: 3, tshirt: 3, jean: 3, baskets: 3, short: 2, veste: 2, accessoire: 2, sac: 1, top: 2, jupe: 1 },
    colors: ['noir', 'blanc', 'gris-clair', 'kaki', 'denim', 'rouge', 'orange'], materials: ['coton', 'denim', 'technique'] },
  { id: 'business', label: 'Business', formality: 4,
    cats: { chemise: 3, costume: 3, pantalon: 3, veste: 3, chaussures: 3, montre: 3, manteau: 2, pull: 2, polo: 1, blouse: 3, combinaison: 2, escarpins: 3, ballerines: 2, robe: 2, jupe: 3, top: 1, bijou: 1 },
    colors: ['marine', 'anthracite', 'blanc', 'bleu-ciel', 'gris-clair', 'noir'], materials: ['laine', 'coton'] },
  { id: 'sport', label: 'Running / salle', formality: 1,
    cats: { tshirt: 3, sweat: 2, short: 3, baskets: 3, veste: 1, top: 2 },
    colors: [], materials: ['technique', 'polyester', 'coton'] },
  { id: 'rando', label: 'Rando / trekking', formality: 1,
    cats: { tshirt: 2, sweat: 2, pull: 1, veste: 3, manteau: 2, pantalon: 2, short: 2, bottes: 3, baskets: 2, accessoire: 1 },
    colors: ['kaki', 'olive', 'vert', 'marron', 'beige', 'noir', 'anthracite'], materials: ['technique', 'polyester', 'laine'] },
  { id: 'soiree', label: 'Soirée', formality: 4,
    cats: { chemise: 3, veste: 3, pantalon: 3, chaussures: 3, montre: 2, costume: 2, robe: 3, bottes: 1, pull: 1, top: 2, blouse: 2, combinaison: 3, escarpins: 3, sandales: 2, jupe: 2, bijou: 3 },
    colors: ['noir', 'anthracite', 'bordeaux', 'marine', 'blanc'], materials: ['soie', 'velours', 'laine', 'cuir'] },
  { id: 'vacances', label: 'Vacances', formality: 2,
    cats: { tshirt: 3, short: 3, chemise: 2, polo: 2, baskets: 2, chaussures: 1, accessoire: 2, robe: 2, sac: 1, top: 3, combinaison: 2, sandales: 3, ballerines: 1, jupe: 2, bijou: 1 },
    colors: ['blanc', 'ecru', 'bleu-ciel', 'beige', 'rose', 'jaune'], materials: ['lin', 'coton'] },
  { id: 'mediterraneen', label: 'Méditerranéen', formality: 3,
    cats: { chemise: 3, polo: 3, pantalon: 3, short: 2, chaussures: 2, accessoire: 2, montre: 1, robe: 2, tshirt: 1, top: 2, blouse: 3, combinaison: 2, sandales: 3, ballerines: 2, jupe: 3, bijou: 2 },
    colors: ['blanc', 'ecru', 'beige', 'bleu-ciel', 'marine', 'camel', 'kaki'], materials: ['lin', 'coton'] },
  { id: 'old-money', label: 'Old money', formality: 4,
    cats: { chemise: 3, polo: 3, pull: 3, pantalon: 3, veste: 3, chaussures: 3, manteau: 2, montre: 3, short: 1, blouse: 3, ballerines: 3, escarpins: 2, jupe: 3, robe: 2, top: 1, bijou: 2 },
    colors: ['marine', 'beige', 'ecru', 'blanc', 'camel', 'vert', 'bordeaux', 'bleu-ciel', 'marron'], materials: ['laine', 'cachemire', 'coton', 'lin', 'tweed', 'daim'] },
  { id: 'quiet-luxury', label: 'Quiet luxury', formality: 4,
    cats: { pull: 3, chemise: 3, pantalon: 3, manteau: 3, veste: 2, chaussures: 3, montre: 2, tshirt: 2, polo: 2, blouse: 3, top: 2, combinaison: 2, ballerines: 3, escarpins: 2, jupe: 3, robe: 3, bijou: 2 },
    colors: ['ecru', 'beige', 'camel', 'gris-clair', 'marine', 'marron', 'anthracite', 'blanc'], materials: ['cachemire', 'laine', 'soie', 'daim', 'lin'], mono: true },
];
export const STYLE = Object.fromEntries(STYLES.map(s => [s.id, s]));

export const OCCASIONS = [
  { id: 'quotidien', label: 'Quotidien', formality: 2, style: 'casual-chic' },
  { id: 'travail', label: 'Travail', formality: 3, style: 'business' },
  { id: 'rdv-pro', label: 'Rendez-vous professionnel', formality: 4, style: 'business' },
  { id: 'diner', label: 'Dîner / rendez-vous', formality: 3, style: 'casual-chic' },
  { id: 'soiree', label: 'Soirée', formality: 4, style: 'soiree' },
  { id: 'mariage', label: 'Mariage / cérémonie', formality: 5, style: 'elegant' },
  { id: 'weekend', label: 'Week-end', formality: 2, style: 'casual' },
  { id: 'voyage', label: 'Voyage', formality: 2, style: 'casual' },
  { id: 'vacances', label: 'Vacances', formality: 2, style: 'vacances' },
  { id: 'sport', label: 'Running / cardio / salle', formality: 1, style: 'sport' },
  { id: 'rando', label: 'Randonnée / trekking', formality: 1, style: 'rando' },
];
export const OCCASION = Object.fromEntries(OCCASIONS.map(o => [o.id, o]));

export const FORMALITY_LABEL = ['', 'Décontracté', 'Détente soignée', 'Smart', 'Habillé', 'Cérémonie'];

export function currentSeason(date = new Date()) {
  const m = date.getMonth();
  if (m >= 2 && m <= 4) return 'printemps';
  if (m >= 5 && m <= 7) return 'ete';
  if (m >= 8 && m <= 10) return 'automne';
  return 'hiver';
}

export function seasonFromTemp(t) {
  if (t == null) return currentSeason();
  if (t >= 22) return 'ete';
  if (t >= 14) return 'printemps';
  if (t >= 7) return 'automne';
  return 'hiver';
}

/** Formalité d'une pièce (fiche, sinon milieu de l'échelle de sa catégorie). */
export const formalityOf = (it) => it.formality || Math.round((CAT[it.category].formality[0] + CAT[it.category].formality[1]) / 2);
/** Chaleur d'une pièce : catégorie + matière. */
export const warmthOf = (it) => (CAT[it.category]?.warmth ?? 1) + (MATERIAL_WARMTH[it.material] || 0);
