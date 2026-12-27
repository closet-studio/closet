// CONSEILS PERSONNALISÉS : colorimétrie, morphologie, silhouette, âge.
// Tout est calculé localement à partir du profil (Profil › Mon profil stylistique).
// Les données corporelles ne quittent jamais l'appareil.
import { CAT, COLOR } from './data/catalog.js';
import * as store from './store.js';
import { refine, skinOf, SKINS } from './skin.js';

/* ---------------- Colorimétrie : 4 saisons × 3 sous-saisons = 12 saisons ---------------- */
export const COLOR_SEASONS = {
  printemps: {
    label: 'Printemps', sub: 'chaud et lumineux',
    desc: 'Sous-ton doré, ensemble lumineux. Les couleurs chaudes, claires et vives vous vont bien.',
    neutrals: 'ivoire, sable, camel et marine plutôt que le noir',
  },
  ete: {
    label: 'Été', sub: 'froid et doux',
    desc: 'Sous-ton rosé, contraste doux. Les couleurs froides, douces et poudrées vous mettent en valeur.',
    neutrals: 'gris perle, marine et bleu ardoise plutôt que le camel',
  },
  automne: {
    label: 'Automne', sub: 'chaud et profond',
    desc: 'Sous-ton doré, contraste moyen à profond. Les couleurs chaudes, terreuses et riches vous vont bien.',
    neutrals: 'camel, cognac, chocolat, kaki et écru plutôt que le noir et le blanc optique',
  },
  hiver: {
    label: 'Hiver', sub: 'froid et contrasté',
    desc: 'Sous-ton froid, contraste marqué. Les couleurs nettes, intenses et le noir et blanc vous vont.',
    neutrals: 'noir, blanc, marine, anthracite et gris perle plutôt que le beige',
  },
};

/** Palettes détaillées des 12 saisons (identifiants du catalogue de couleurs). */
export const SEASON12 = {
  'printemps-clair': { base: 'printemps', label: 'Printemps clair', note: 'Couleurs claires et chaudes, faible contraste : pastels chauds, ivoire, pêche.',
    best: ['ivoire', 'ecru', 'sable', 'beige', 'peche', 'corail', 'bleu-glacier', 'bleu-ciel', 'menthe', 'vert-pomme', 'camel', 'rose', 'jaune', 'lavande'],
    avoid: ['noir', 'anthracite', 'bordeaux', 'prune', 'chocolat', 'vert-sapin', 'bleu-petrole', 'fuchsia'] },
  'printemps-chaud': { base: 'printemps', label: 'Printemps chaud', note: 'Couleurs franchement chaudes et claires : camel clair, corail, vert pomme, moutarde.',
    best: ['camel', 'cognac', 'ivoire', 'sable', 'corail', 'peche', 'terracotta', 'moutarde', 'or', 'vert-pomme', 'turquoise', 'marine', 'jaune', 'orange'],
    avoid: ['noir', 'gris-perle', 'argent', 'fuchsia', 'prune', 'lavande', 'bleu-glacier', 'rose'] },
  'printemps-lumineux': { base: 'printemps', label: 'Printemps lumineux', note: 'Couleurs vives et chaudes, contraste marqué : turquoise, corail vif, bleu roi, marine.',
    best: ['ivoire', 'blanc', 'corail', 'turquoise', 'bleu-roi', 'marine', 'vert-pomme', 'emeraude', 'rouge', 'jaune', 'orange', 'camel', 'bleu'],
    avoid: ['taupe', 'vert-sauge', 'vieux-rose', 'chocolat', 'gris-moyen', 'kaki', 'olive', 'bordeaux'] },
  'ete-clair': { base: 'ete', label: 'Été clair', note: 'Couleurs claires et froides : bleu glacier, gris perle, rose poudré, lavande.',
    best: ['gris-perle', 'gris-clair', 'bleu-glacier', 'bleu-ciel', 'lavande', 'menthe', 'rose', 'vieux-rose', 'blanc', 'bleu-ardoise', 'denim', 'argent'],
    avoid: ['noir', 'orange', 'rouille', 'moutarde', 'chocolat', 'terracotta', 'or', 'cognac'] },
  'ete-froid': { base: 'ete', label: 'Été froid', note: 'Couleurs froides moyennes : bleu ardoise, framboise, prune, gris bleuté.',
    best: ['marine', 'bleu-ardoise', 'bleu', 'framboise', 'lavande', 'prune', 'gris-moyen', 'gris-perle', 'blanc', 'bleu-ciel', 'denim', 'bordeaux', 'rose', 'argent'],
    avoid: ['orange', 'camel', 'moutarde', 'rouille', 'kaki', 'olive', 'or', 'cognac', 'peche'] },
  'ete-doux': { base: 'ete', label: 'Été doux', note: 'Couleurs adoucies, légèrement grisées : vieux rose, bleu grisé, taupe, sauge.',
    best: ['taupe', 'vieux-rose', 'vert-sauge', 'bleu-ardoise', 'gris-moyen', 'gris-perle', 'gris-clair', 'lavande', 'denim', 'prune', 'marine', 'rose', 'bordeaux'],
    avoid: ['noir', 'blanc', 'orange', 'fuchsia', 'turquoise', 'vert-pomme', 'jaune', 'rouge'] },
  'automne-doux': { base: 'automne', label: 'Automne doux', note: 'Couleurs chaudes et adoucies : taupe, kaki clair, camel sourd, sauge.',
    best: ['taupe', 'sable', 'beige', 'camel', 'vert-sauge', 'kaki', 'olive', 'vieux-rose', 'terracotta', 'peche', 'bleu-ardoise', 'ecru', 'marron'],
    avoid: ['noir', 'blanc', 'fuchsia', 'bleu-roi', 'turquoise', 'gris-perle', 'argent', 'lavande'] },
  'automne-chaud': { base: 'automne', label: 'Automne chaud', note: 'Couleurs franchement chaudes : rouille, moutarde, cognac, olive.',
    best: ['camel', 'cognac', 'rouille', 'terracotta', 'moutarde', 'or', 'olive', 'kaki', 'marron', 'chocolat', 'orange', 'ecru', 'beige', 'bleu-petrole', 'emeraude'],
    avoid: ['noir', 'blanc', 'gris-perle', 'fuchsia', 'lavande', 'bleu-glacier', 'rose', 'argent'] },
  'automne-profond': { base: 'automne', label: 'Automne profond', note: 'Couleurs chaudes et profondes : chocolat, bordeaux, vert sapin, bleu pétrole.',
    best: ['chocolat', 'marron', 'cognac', 'bordeaux', 'prune', 'vert-sapin', 'emeraude', 'bleu-petrole', 'marine', 'olive', 'rouille', 'moutarde', 'ecru', 'camel'],
    avoid: ['blanc', 'gris-perle', 'bleu-glacier', 'rose', 'lavande', 'peche', 'menthe', 'argent'] },
  'hiver-profond': { base: 'hiver', label: 'Hiver profond', note: 'Couleurs froides et sombres : noir, marine profond, bordeaux, émeraude.',
    best: ['noir', 'marine', 'bordeaux', 'prune', 'vert-sapin', 'emeraude', 'bleu-roi', 'rouge', 'anthracite', 'blanc', 'gris-perle', 'framboise'],
    avoid: ['beige', 'sable', 'camel', 'peche', 'orange', 'moutarde', 'taupe', 'ecru'] },
  'hiver-froid': { base: 'hiver', label: 'Hiver froid', note: 'Couleurs froides et nettes : blanc pur, bleu roi, fuchsia, gris acier.',
    best: ['blanc', 'noir', 'gris-perle', 'argent', 'bleu-roi', 'bleu-glacier', 'fuchsia', 'framboise', 'emeraude', 'marine', 'rouge', 'anthracite', 'violet'],
    avoid: ['orange', 'camel', 'cognac', 'rouille', 'moutarde', 'or', 'beige', 'kaki', 'olive', 'peche'] },
  'hiver-lumineux': { base: 'hiver', label: 'Hiver lumineux', note: 'Contraste maximal et couleurs vives : noir et blanc, rouge vif, bleu électrique, fuchsia.',
    best: ['noir', 'blanc', 'bleu-roi', 'fuchsia', 'rouge', 'emeraude', 'turquoise', 'bleu-glacier', 'marine', 'argent', 'framboise', 'violet', 'bleu'],
    avoid: ['beige', 'sable', 'taupe', 'kaki', 'olive', 'camel', 'vieux-rose', 'vert-sauge', 'marron'] },
};

// Palette « générale » d'une saison (sans sous-saison connue) : couleurs recommandées par au moins 2 de ses 3 variantes.
for (const [id, s] of Object.entries(COLOR_SEASONS)) {
  const subs = Object.values(SEASON12).filter(x => x.base === id);
  const count = (key) => { const m = new Map(); subs.forEach(x => x[key].forEach(c => m.set(c, (m.get(c) || 0) + 1))); return m; };
  const b = count('best'), a = count('avoid');
  s.best = [...b].filter(([, n]) => n >= 2).map(([c]) => c);
  s.avoid = [...a].filter(([c, n]) => n >= 2 && !s.best.includes(c)).map(([c]) => c);
}

/** Palette effective : sous-saison si connue, sinon saison. */
export function paletteFor(p) {
  if (!p?.season) return null;
  const base = COLOR_SEASONS[p.season];
  const s12 = p.season12 && SEASON12[p.season12];
  const pal = { ...base, label: s12 ? s12.label : base.label, note: s12?.note || '', best: s12 ? s12.best : base.best, avoid: s12 ? s12.avoid : base.avoid };
  const warm = ['printemps', 'automne'].includes(p.season);
  const r = refine(pal, { skin: p.refined ? p.skin : null, undertone: p.undertone, warm, soft: /doux/.test(p.season12 || ''), light: /clair/.test(p.season12 || '') });
  if (!r.nude) return r;
  // Neutres : ceux de la palette affinée, dans l'ordre où ils éclairent le visage
  const n = r.best.filter(c => COLOR[c].neutral >= 1).slice(0, 5).map(c => COLOR[c].label.toLowerCase());
  return { ...r, neutrals: n.length >= 3 ? `${n.slice(0, -1).join(', ')} et ${n.at(-1)}` : pal.neutrals };
}

/** Caractère de la sous-saison. Avec une carnation connue, sans la liste d'exemples : la palette affinée fait foi. */
export const seasonNote = (s12, refined) => { const n = SEASON12[s12]?.note || ''; return refined && n.includes(' : ') ? `${n.split(' : ')[0]}.` : n; };

/** Ce que la carnation changerait à la palette actuelle (null si déjà appliqué ou carnation inconnue). */
export function refinement(p) {
  if (!p?.season || p.refined || !skinOf(p.skin)) return null;
  const r = paletteFor({ ...p, refined: true });
  return r.added.length || r.removed.length ? r : null;
}

/** Questionnaire de colorimétrie : couvre toutes les carnations, couleurs de cheveux et d'yeux. */
// Sur une peau foncée, la couleur des veines et la réaction au soleil n'apprennent rien : on regarde les reflets de la peau.
const isDeep = (r) => ['foncee', 'tres-foncee'].includes(r.skin);
export const COLOR_QUIZ = [
  { id: 'skin', q: 'Votre carnation, sans bronzage ?', a: SKINS.map(s => [s.id, s.label, s.hint, s.hex]) },
  { id: 'veins', skip: isDeep, q: 'Les veines de votre poignet, à la lumière du jour, paraissent…', a: [['vert', 'Plutôt vertes'], ['bleu', 'Plutôt bleues ou violettes'], ['mix', 'Difficile à dire']] },
  { id: 'glow', skip: (r) => !isDeep(r) && r.skin !== 'halee', q: 'En plein jour, votre peau a des reflets…', a: [['dore', 'Dorés, miel'], ['cuivre', 'Cuivrés, rouges chauds'], ['rose', 'Rosés ou bordeaux'], ['bleu', 'Bleutés ou violacés'], ['mix', 'Je ne vois pas']] },
  { id: 'white', q: 'Devant un miroir, un tissu sous le menton : lequel éclaire votre visage ?', a: [['blanc', 'Le blanc pur'], ['ecru', 'L’écru, l’ivoire'], ['les2', 'Pas de différence']] },
  { id: 'jewel', q: 'Quel métal vous va le mieux ?', a: [['or', 'L’or'], ['argent', 'L’argent'], ['les2', 'Les deux']] },
  { id: 'sun', skip: isDeep, q: 'Au soleil, votre peau…', a: [['bronze', 'Bronze facilement, reflets dorés'], ['rougit', 'Rougit, puis hâle léger'], ['brule', 'Brûle sans vraiment bronzer'], ['fonce', 'Fonce encore, sans rougir']] },
  { id: 'hair', q: 'Votre couleur de cheveux actuelle ?', a: [['blond-clair', 'Blond clair, platine'], ['blond', 'Blond foncé'], ['roux', 'Roux, auburn, cuivré'], ['chatain-clair', 'Châtain clair'], ['chatain', 'Châtain foncé'], ['brun', 'Brun'], ['noir', 'Noir'], ['poivre-sel', 'Poivre et sel'], ['gris', 'Gris ou blanc'], ['aucun', 'Crâne rasé, ou cheveux couverts']] },
  { id: 'eyes', q: 'La couleur de vos yeux ?', a: [['bleu-clair', 'Bleu clair'], ['clairs', 'Bleu ou gris'], ['verts', 'Vert'], ['noisette', 'Noisette'], ['marron-clair', 'Marron clair'], ['marron', 'Marron foncé'], ['fonces', 'Noirs, très foncés']] },
  { id: 'contrast', q: 'Entre votre peau, vos cheveux et vos yeux, l’écart clair-foncé est…', a: [['faible', 'Faible : des tons proches'], ['moyen', 'Moyen'], ['fort', 'Fort : cheveux ou yeux très différents de la peau']] },
  { id: 'chroma', q: 'Les couleurs très vives (rouge pur, bleu roi, fuchsia)…', a: [['vives', 'Me vont bien, elles me donnent bonne mine'], ['douces', 'M’écrasent : je préfère les tons doux'], ['neutre', 'Je ne sais pas']] },
];
/** Questions utiles pour ces réponses. */
export const quizSteps = (r) => COLOR_QUIZ.filter(q => !q.skip?.(r));

const DEPTH = {
  hair: { 'blond-clair': -2, blond: -1, roux: -0.3, 'chatain-clair': 0, chatain: 0.8, brun: 1.5, noir: 2, 'poivre-sel': 0.4, gris: 0 },
  eyes: { 'bleu-clair': -1.2, clairs: -0.8, verts: -0.2, noisette: 0.3, 'marron-clair': 0.6, marron: 1.2, fonces: 2 },
  skin: { 'tres-claire': -1.5, claire: -1, beige: 0, moyenne: 0.5, olive: 0.6, halee: 1, foncee: 1.6, 'tres-foncee': 2.2 },
};

/** Lecture des réponses : sous-ton (warm > 0 = chaud), profondeur, contraste, éclat. */
export function quizSignals(r) {
  const seen = (id) => (COLOR_QUIZ.find(q => q.id === id).skip?.(r) ? null : r[id]); // réponse d'une question non posée : ignorée
  let warm = 0;
  warm += { vert: 2, bleu: -2 }[seen('veins')] ?? 0;
  warm += { dore: 2.5, cuivre: 1.5, rose: -1.5, bleu: -2.5 }[seen('glow')] ?? 0;
  warm += { ecru: 1.5, blanc: -1.5 }[r.white] ?? 0;
  warm += { or: 2, argent: -2 }[r.jewel] ?? 0;
  warm += { bronze: 1, rougit: -1, brule: -1, fonce: 0.3 }[seen('sun')] ?? 0;
  warm += { roux: 2, blond: 0.3, 'chatain-clair': 0.2, 'poivre-sel': -0.8, gris: -1 }[r.hair] ?? 0;
  warm += { verts: 0.4, noisette: 0.5, clairs: -0.4, 'bleu-clair': -0.5 }[r.eyes] ?? 0;
  warm += { halee: 0.4, olive: -0.2 }[r.skin] ?? 0;
  const skinD = DEPTH.skin[r.skin] ?? 0, eyesD = DEPTH.eyes[r.eyes] ?? 0, hairD = DEPTH.hair[r.hair] ?? eyesD;
  const gap = Math.abs(hairD - skinD);
  return { warm, deep: hairD + eyesD + skinD, contrast: r.contrast || (gap >= 2.2 ? 'fort' : gap <= 0.8 ? 'faible' : 'moyen'), chroma: r.chroma || 'neutre',
    undertone: warm >= 1.5 ? 'chaud' : warm <= -1.5 ? 'froid' : 'neutre',
    // Cheveux et yeux foncés : le cas le plus courant au monde. Leur profondeur ne dit rien de la saison, la peau et l'éclat si.
    darkFeatures: hairD >= 1.2 && eyesD >= 1.2, lightSkin: skinD < 0, deepSkin: skinD >= 1.6 };
}

/** Sous-saison (12) à partir des réponses. */
export function analyse(r) {
  const { warm, deep, contrast, chroma, darkFeatures, lightSkin, deepSkin } = quizSignals(r);
  const isWarm = warm >= 0.5 ? true : warm <= -0.5 ? false : null;
  if (darkFeatures || deepSkin) {
    if (isWarm ?? (chroma === 'douces')) return chroma === 'vives' ? 'printemps-lumineux' : chroma === 'douces' ? 'automne-doux' : deepSkin && contrast !== 'fort' ? 'automne-profond' : lightSkin && contrast !== 'fort' ? 'printemps-chaud' : contrast === 'fort' ? 'automne-profond' : 'automne-chaud';
    return chroma === 'vives' ? 'hiver-lumineux' : chroma === 'douces' ? (deepSkin ? 'ete-froid' : 'ete-doux') : contrast === 'fort' || lightSkin ? 'hiver-froid' : 'hiver-profond';
  }
  let base;
  if (isWarm) base = deep >= 1.2 && !(chroma === 'vives' && deep < 2) ? 'automne' : 'printemps';
  else if (isWarm === false) base = (deep >= 1.2 || contrast === 'fort') && !(chroma === 'douces' && deep < 2) ? 'hiver' : 'ete';
  else if (chroma === 'vives' && contrast === 'fort') base = 'hiver';
  else if (chroma === 'douces') base = deep >= 1.2 ? 'automne' : 'ete';
  else if (contrast === 'fort') base = deep >= 1.2 ? 'hiver' : 'printemps';
  else base = deep >= 1.2 ? 'automne' : 'ete';
  switch (base) {
    case 'printemps': return deep <= -1.5 || contrast === 'faible' ? 'printemps-clair' : chroma === 'vives' || contrast === 'fort' ? 'printemps-lumineux' : 'printemps-chaud';
    case 'ete': return deep <= -1.2 ? 'ete-clair' : chroma === 'douces' || contrast === 'faible' ? 'ete-doux' : 'ete-froid';
    case 'automne': return deep >= 2.2 || contrast === 'fort' ? 'automne-profond' : chroma === 'douces' || contrast === 'faible' ? 'automne-doux' : 'automne-chaud';
    default: return deep >= 2.6 ? 'hiver-profond' : chroma === 'vives' || contrast === 'fort' ? 'hiver-lumineux' : 'hiver-froid';
  }
}

/* ---------------- Morphologie : toutes les silhouettes ---------------- */
// Chaque morphologie : conseil structuré en 5 points (quoi, pourquoi, comment, avec quoi, à éviter).
// `for` : silhouettes plus fréquentes chez les hommes (h), les femmes (f) ou les deux.
export const MORPHOS = [
  { id: 'rectangle', label: 'Rectangle (H)', for: 'hf', hint: 'Épaules, taille et hanches alignées',
    advice: {
      reco: 'Des vestes structurées et des superpositions (chemise + maille + veste).',
      why: 'Épaules, taille et hanches sont alignées : les couches et les épaules nettes créent du relief et une silhouette plus dessinée.',
      how: 'Veste ouverte, longueur à mi-fesse ; une ceinture ou un haut rentré marque légèrement la taille.',
      with: 'Pantalon droit ou légèrement fuselé, mailles texturées, manteau droit aux épaules marquées.',
      avoid: 'Les pièces informes de la tête aux pieds : elles effacent la silhouette.',
    } },
  { id: 'v', label: 'Triangle inversé (V)', for: 'hf', hint: 'Épaules nettement plus larges que les hanches',
    advice: {
      reco: 'Un bas droit ou légèrement ample, un haut sobre au col ouvert.',
      why: 'Les épaules dominent : on ramène l’œil vers le bas pour rééquilibrer la silhouette.',
      how: 'Col en V, chemise ouverte d’un bouton, veste non épaulée ; couleurs plus claires ou matières plus riches en bas.',
      with: 'Chino droit, pantalon à pinces, chaussures avec un peu de présence (mocassins épais, bottines).',
      avoid: 'Épaulettes, blousons à volume en haut et pantalons très slim qui accentuent le V.',
    } },
  { id: 't', label: 'Trapèze (T)', for: 'h', hint: 'Épaules un peu plus larges que la taille, silhouette athlétique équilibrée',
    advice: {
      reco: 'Des coupes ajustées mais pas moulantes, qui suivent la ligne naturelle.',
      why: 'C’est la silhouette la plus facile à habiller : il suffit de respecter ses proportions sans les exagérer.',
      how: 'Vestes à la bonne carrure, hauts près du corps rentrés ou non, pantalons droits ou fuselés.',
      with: 'Blazer non doublé, maille fine, chemise ajustée, chino fuselé.',
      avoid: 'L’oversize systématique qui masque la carrure, et les vêtements trop serrés qui la caricaturent.',
    } },
  { id: 'a', label: 'Triangle (A)', for: 'hf', hint: 'Hanches plus larges que les épaules',
    advice: {
      reco: 'Structurer le haut : vestes aux épaules nettes, cols marqués, poches poitrine.',
      why: 'Les hanches dominent : on élargit visuellement les épaules pour retrouver l’équilibre.',
      how: 'Veste qui s’arrête à la hanche, détails et couleurs claires en haut, bas foncé et uni.',
      with: 'Pantalon droit foncé (marine, anthracite, olive), chemise oxford, blazer structuré.',
      avoid: 'Bas amples ou clairs, poches latérales volumineuses, hauts trop moulants.',
    } },
  { id: 'o', label: 'Ovale (O)', for: 'hf', hint: 'Silhouette arrondie au niveau du ventre',
    advice: {
      reco: 'Des coupes droites, des matières qui tombent bien et une ligne verticale.',
      why: 'Le volume se concentre au centre : la verticalité et la fluidité allongent et affinent.',
      how: 'Veste ou surchemise portée ouverte, ton sur ton ou couleurs sombres en haut, haut non rentré.',
      with: 'Pantalon droit de couleur proche du haut, chaussures sobres, mailles fines plutôt qu’épaisses.',
      avoid: 'Les hauts près du corps, les rayures horizontales, les ceintures contrastées à la taille.',
    } },
  { id: 'd', label: 'Losange (◊)', for: 'hf', hint: 'Épaules et hanches plus étroites que le milieu du corps',
    advice: {
      reco: 'Élargir les épaules et allonger le buste avec des lignes verticales.',
      why: 'Le volume est au centre, les extrémités sont fines : on rééquilibre par le haut et par la longueur.',
      how: 'Vestes aux épaules légèrement structurées portées ouvertes, cols en V, hauts non rentrés qui tombent droit.',
      with: 'Pantalon droit ou légèrement fuselé, manteau droit mi-long, maille fine.',
      avoid: 'Les hauts moulants, les ceintures à la taille et les matières épaisses au niveau du ventre.',
    } },
  { id: 'x', label: 'Sablier (X)', for: 'hf', hint: 'Épaules et hanches équilibrées, taille marquée',
    advice: {
      reco: 'Des coupes ajustées qui suivent la silhouette.',
      why: 'Silhouette équilibrée avec taille marquée : la montrer est l’atout principal.',
      how: 'Vestes cintrées, hauts rentrés ou ceinturés, maille fine près du corps.',
      with: 'Pantalon fuselé ou droit, ceinture en cuir, chaussures fines.',
      avoid: 'L’oversize et les volumes qui cachent la taille.',
    } },
  { id: '8', label: 'Huit (8)', for: 'f', hint: 'Taille très marquée, épaules et hanches arrondies',
    advice: {
      reco: 'Des pièces qui épousent la taille sans comprimer, dans des matières souples.',
      why: 'Les courbes sont l’atout de la silhouette : on les accompagne au lieu de les cacher ou de les durcir.',
      how: 'Taille marquée (ceinture, coupes portefeuille ou cintrées), cols en V, longueurs qui s’arrêtent au point le plus fin.',
      with: 'Pantalon taille haute droit, maille fluide, veste cintrée à une seule rangée de boutons.',
      avoid: 'Les matières rigides et épaisses, les coupes droites et carrées qui ajoutent du volume.',
    } },
  { id: 'i', label: 'Longiligne (I)', for: 'hf', hint: 'Silhouette fine et élancée, peu de volumes',
    advice: {
      reco: 'De la matière et des superpositions pour donner du relief.',
      why: 'La silhouette est fine et verticale : on ajoute de la largeur et de la texture plutôt que de la longueur.',
      how: 'Superposez (chemise + pull + veste), osez les coupes légèrement amples et les rayures horizontales.',
      with: 'Mailles épaisses, velours, tweed, pantalons droits ou à pinces, bottines.',
      avoid: 'Le total look moulant et les lignes verticales trop marquées qui étirent encore la silhouette.',
    } },
];
MORPHOS.forEach(m => { m.tips = [m.advice.reco, m.advice.how, `À éviter : ${m.advice.avoid.charAt(0).toLowerCase()}${m.advice.avoid.slice(1)}`]; });
export const MORPHO = Object.fromEntries(MORPHOS.map(m => [m.id, m]));

/* ---------------- Préférences de vie ---------------- */
export const BUDGETS = [
  { id: 'eco', label: 'Moins de 50 € par pièce', hint: 'Mise sur le coton épais, la coupe et l’entretien plutôt que sur les matières nobles.' },
  { id: 'moyen', label: '50 à 150 € par pièce', hint: 'Laine mérinos, coton de qualité, cuir lisse : le meilleur rapport tenue / prix.' },
  { id: 'premium', label: '150 à 400 € par pièce', hint: 'Cachemire, laines fines, cuir pleine fleur pour les pièces clés.' },
  { id: 'luxe', label: 'Plus de 400 € par pièce', hint: 'Investissez dans le tailoring, les manteaux et les chaussures, pièces qui durent des années.' },
];
export const LIFESTYLES = [
  { id: 'bureau-formel', label: 'Bureau formel' }, { id: 'bureau-decontracte', label: 'Bureau décontracté' },
  { id: 'teletravail', label: 'Télétravail' }, { id: 'etudes', label: 'Études' }, { id: 'terrain', label: 'Travail de terrain' },
  { id: 'sorties', label: 'Sorties fréquentes' }, { id: 'voyages', label: 'Voyages' }, { id: 'sport', label: 'Sport régulier' },
  { id: 'parent', label: 'Vie de famille' },
];

/* ---------------- Profil ---------------- */
/** Profil dérivé des réglages (null si rien n'est renseigné). */
export function profile(s = store.settings()) {
  const b = s.body || {};
  const age = b.birthYear ? new Date().getFullYear() - b.birthYear : null;
  const bmi = b.height && b.weight ? b.weight / (b.height / 100) ** 2 : null;
  const female = s.gender === 'femme';
  const height = b.height || null;
  return {
    age, height, weight: b.weight || null, morpho: b.morpho || null, season: b.season || null,
    season12: b.season12 && SEASON12[b.season12]?.base === b.season ? b.season12 : null,
    // Carnation : affine la palette seulement si la personne l'a validé (nouveau questionnaire ou bouton du guide)
    skin: b.skin || b.quiz?.skin || null, undertone: b.undertone || null, refined: b.refined === true, face: b.face || null, measures: b.measures || null,
    prefs: s.prefs || {},
    silhouette: bmi == null ? null : bmi < 19.5 ? 'fine' : bmi < 26 ? 'moyenne' : 'forte',
    stature: !height ? null : height < (female ? 160 : 172) ? 'petite' : height > (female ? 176 : 188) ? 'grande' : 'moyenne',
    complete: !!(b.season && b.morpho && height && b.weight && b.birthYear),
    any: !!(b.season || b.morpho || height || b.birthYear || s.prefs?.liked?.length || s.prefs?.avoided?.length),
  };
}

const NEAR_FACE = new Set(['top', 'outer', 'onepiece', 'suit']);
const isScarf = (it) => /écharpe|echarpe|foulard|chèche/i.test(it.name || '');

/**
 * Ajustement de note d'une pièce selon le profil (ajouté à la note du moteur).
 * Modéré : ces règles orientent, elles ne remplacent pas le style ni la météo.
 */
export function personalScore(it, p, ctx) {
  if (!p || !p.any) return 0;
  const cat = CAT[it.category];
  if (!cat) return 0;
  let sc = 0;
  const c = it.colors?.[0];
  // Goûts personnels : couleurs aimées / jamais portées
  if (p.prefs?.avoided?.includes(c)) sc -= 2.5;
  else if (p.prefs?.liked?.includes(c)) sc += 0.6;
  // Couleurs près du visage
  if (p.season && (NEAR_FACE.has(cat.slot) || isScarf(it))) {
    const pal = paletteFor(p);
    if (pal.best.includes(c)) sc += 0.9;
    else if (pal.avoid.includes(c)) sc -= 1.1;
  }
  const fit = it.fit || ''; // coupe non renseignée : aucune supposition
  // Morphologie
  switch (p.morpho) {
    case 'v':
      if (cat.slot === 'bottom' && ['slim', 'ajustée'].includes(fit)) sc -= 0.7;
      if (cat.slot === 'bottom' && ['droite', 'ample'].includes(fit)) sc += 0.4;
      break;
    case 'a':
      if (cat.slot === 'outer' && ['veste', 'manteau'].includes(it.category)) sc += 0.5;
      if (cat.slot === 'bottom' && ['ample', 'oversize'].includes(fit)) sc -= 0.6;
      if (cat.slot === 'bottom' && COLOR[c]?.neutral >= 1 && ['noir', 'marine', 'anthracite', 'marron', 'olive'].includes(c)) sc += 0.4;
      break;
    case 'o':
      if (cat.slot === 'top' && ['slim', 'ajustée'].includes(fit)) sc -= 0.9;
      if (cat.slot === 'top' && ['droite', 'ample'].includes(fit)) sc += 0.3;
      if (cat.slot === 'outer') sc += 0.3;
      break;
    case 't':
      if (fit === 'oversize') sc -= 0.4;
      if (['ajustée', 'slim'].includes(fit) && cat.slot !== 'bottom') sc += 0.3;
      break;
    case 'd':
      if (cat.slot === 'top' && ['slim', 'ajustée'].includes(fit)) sc -= 0.8;
      if (cat.slot === 'outer') sc += 0.4;
      break;
    case 'i':
      if (it.category === 'pull' || cat.slot === 'outer' || ['velours', 'tweed', 'laine', 'maille'].includes(it.material)) sc += 0.4;
      if (['slim'].includes(fit)) sc -= 0.3;
      break;
    case 'x':
    case '8':
      if (['slim', 'ajustée'].includes(fit)) sc += 0.4;
      if (['oversize'].includes(fit)) sc -= 0.6;
      break;
    case 'rectangle':
      if (cat.slot === 'outer') sc += 0.3;
      break;
  }
  // Silhouette et stature
  if (p.silhouette === 'forte') {
    if (['oversize', 'slim'].includes(fit)) sc -= 0.6;
    if (NEAR_FACE.has(cat.slot) && COLOR[c]?.neutral >= 1 && !['blanc', 'ecru', 'beige', 'gris-clair'].includes(c)) sc += 0.3;
  }
  if (p.silhouette === 'fine' && (it.category === 'pull' || cat.slot === 'outer')) sc += 0.3;
  if (p.stature === 'petite' && fit === 'oversize') sc -= 0.6;
  return sc;
}

/** Bonus d'ensemble : ton sur ton pour les petites statures, contrastes pour les grandes. */
export function personalComboScore(items, p) {
  if (!p || !p.stature) return 0;
  const top = items.find(i => ['top'].includes(CAT[i.category]?.slot));
  const bottom = items.find(i => CAT[i.category]?.slot === 'bottom');
  if (!top || !bottom) return 0;
  const same = top.colors?.[0] === bottom.colors?.[0] || (isDark(top) && isDark(bottom)) || (isLight(top) && isLight(bottom));
  if (p.stature === 'petite') return same ? 0.8 : 0;
  if (p.stature === 'grande') return same ? 0 : 0.3;
  return 0;
}
const fam = (i) => COLOR[i.colors?.[0]]?.family || i.colors?.[0];
const isDark = (i) => ['noir', 'anthracite', 'marine', 'marron', 'bordeaux', 'olive'].includes(fam(i));
const isLight = (i) => ['blanc', 'ecru', 'beige', 'gris-clair', 'bleu-ciel'].includes(fam(i));

/** Phrase d'explication personnalisée pour une tenue. */
export function personalNote(core, p) {
  if (!p || !p.any) return null;
  if (p.season) {
    const pal = paletteFor(p);
    // Le haut compte le plus (il touche le visage), puis la veste / l'écharpe
    const face = core.filter(i => NEAR_FACE.has(CAT[i.category]?.slot) || isScarf(i))
      .sort((a, b) => (CAT[a.category]?.slot === 'top' ? 0 : 1) - (CAT[b.category]?.slot === 'top' ? 0 : 1));
    const top = face[0];
    const good = face.find(i => pal.best.includes(i.colors?.[0]));
    const bad = face.find(i => pal.avoid.includes(i.colors?.[0]));
    const col = (i) => { const l = COLOR[i.colors[0]].label.toLowerCase(); return /^[aeéèêiouh]/.test(l) ? `l’${l}` : `le ${l}`; };
    const sugg = pal.best.slice(0, 2).map(id => COLOR[id].label.toLowerCase()).join(' ou ');
    if (top && pal.best.includes(top.colors?.[0])) return `Pour vous (${pal.label}) : ${col(top)} près du visage vous va bien.`;
    if (top && pal.avoid.includes(top.colors?.[0])) return good
      ? `Pour vous (${pal.label}) : ${col(top)} durcit un peu le teint, mais ${col(good)} (${good.name.toLowerCase()}) le réchauffe.`
      : `Pour vous (${pal.label}) : ${col(top)} durcit un peu le visage. Une écharpe ou un col en ${sugg} aide.`;
    if (good) return `Pour vous (${pal.label}) : ${col(good)} près du visage vous va bien.`;
    if (bad) return `Pour vous (${pal.label}) : ${col(bad)} durcit un peu le visage. Une écharpe ou un col en ${sugg} aide.`;
  }
  if (p.morpho && MORPHO[p.morpho]) return `Morphologie ${MORPHO[p.morpho].label} : ${MORPHO[p.morpho].tips[0].charAt(0).toLowerCase()}${MORPHO[p.morpho].tips[0].slice(1)}`;
  return null;
}

/** Conseils de silhouette et d'âge (textes). */
export function silhouetteTips(p) {
  const t = [];
  if (p.stature === 'petite') t.push('Stature : le ton sur ton et les bas qui tombent juste (sans casser sur la chaussure) allongent la silhouette ; évitez l’oversize de la tête aux pieds.');
  if (p.stature === 'grande') t.push('Stature : vous pouvez jouer les superpositions, les contrastes haut / bas et les manteaux longs.');
  if (p.silhouette === 'fine') t.push('Silhouette fine : les mailles épaisses, les superpositions et les matières texturées donnent du volume.');
  if (p.silhouette === 'forte') t.push('Silhouette : privilégiez les coupes droites (ni trop près du corps, ni oversize), les matières qui tombent bien et les lignes verticales (veste ouverte, ton sur ton).');
  if (p.age != null && p.age < 26) t.push('À votre âge, c’est le moment d’essayer : pièces fortes, couleurs, streetwear. Gardez une base de basiques nets pour tout relier.');
  else if (p.age != null && p.age < 40) t.push('Misez sur des basiques de qualité (maille, cuir, coupes nettes) et une ou deux pièces que vous portez souvent.');
  else if (p.age != null) t.push('La qualité des matières et l’ajustement font toute la différence : privilégiez les coupes nettes et les pièces intemporelles bien entretenues.');
  return t;
}

/* ---------------- Analyse du dressing ---------------- */
export function colorAudit(items, p) {
  if (!p?.season) return null;
  const pal = paletteFor(p);
  const face = items.filter(i => NEAR_FACE.has(CAT[i.category]?.slot) || isScarf(i));
  const good = face.filter(i => pal.best.includes(i.colors?.[0]));
  const bad = face.filter(i => pal.avoid.includes(i.colors?.[0]));
  return { total: face.length, good, bad, share: face.length ? Math.round((good.length / face.length) * 100) : 0 };
}

const prefersFlat = (s) => (s.prefs?.needs || []).some(n => ['plat', 'grossesse'].includes(n));
/** Pièces à ajouter en priorité, avec la couleur conseillée et la raison. */
export function personalGaps(items, p, s = store.settings()) {
  const has = (pred) => items.some(pred);
  const count = (pred) => items.filter(pred).length;
  const pal = paletteFor(p);
  const pick = (cands, fallback) => {
    const c = pal ? cands.find(x => pal.best.includes(x)) || fallback : fallback;
    return COLOR[c]?.label.toLowerCase() || c;
  };
  const styles = s.favoriteStyles || [];
  const refined = styles.some(x => ['elegant', 'business', 'old-money', 'quiet-luxury', 'casual-chic', 'mediterraneen'].includes(x));
  const out = [];
  const cat = (...c) => has(i => c.includes(i.category));
  if (s.gender === 'femme') {
    const add = (ok, piece, cands, why) => { if (!ok) out.push({ piece, color: pick(cands, cands[0]), why }); };
    add(has(i => i.category === 'veste' && (i.formality || 0) >= 3), 'Un blazer droit', ['marine', 'camel', 'noir', 'ecru'], 'Sur un jean, une robe ou un pantalon, il structure la tenue.');
    add(cat('blouse', 'chemise'), 'Une blouse ou une chemise fluide', ['ecru', 'blanc', 'bleu-ciel'], 'Du bureau au dîner, rentrée ou sortie.');
    add(cat('robe', 'combinaison'), 'Une robe midi ou une combinaison', ['marine', 'noir', 'bordeaux', 'emeraude'], 'Une tenue entière en une pièce.');
    add(cat('pantalon'), 'Un pantalon taille haute', ['marine', 'noir', 'camel', 'anthracite'], 'Il allonge la jambe et va avec tous vos hauts.');
    add(cat('jupe') || !refined, 'Une jupe midi', ['camel', 'marine', 'noir'], 'Avec une maille l’hiver, un top l’été.');
    add(cat('escarpins', 'ballerines', 'chaussures'), prefersFlat(s) ? 'Des ballerines ou des mocassins' : 'Des ballerines, mocassins ou escarpins', [pal?.nude || 'noir', 'noir', 'marron'], pal?.nude ? 'Proches de votre carnation, ils prolongent la jambe.' : 'Ils font passer la même tenue du jour au soir.');
    add(has(i => i.category === 'manteau' && (i.formality || 0) >= 3), 'Un manteau en laine', ['camel', 'marine', 'anthracite'], 'La pièce que l’on voit le plus l’hiver.');
    add(cat('bijou'), 'Un bijou simple à porter tous les jours', [pal?.metals?.main || 'or'], 'Il finit une tenue simple sans effort.');
  } else {
  if (!has(i => i.category === 'chaussures'))
    out.push({ piece: 'Une paire de mocassins ou de derbies', color: pick(['marron', 'noir', 'bordeaux'], 'marron'), why: 'Indispensable pour élever un chino, un pantalon à pinces ou un costume ; aujourd’hui vos tenues habillées reposent sur des bottines ou des baskets.' });
  if (count(i => i.category === 'chemise') < 2)
    out.push({ piece: 'Une chemise oxford', color: pick(['bleu-ciel', 'blanc', 'ecru'], 'bleu-ciel'), why: 'La pièce la plus polyvalente : seule, sous un pull ou une veste, du week-end au bureau.' });
  if (refined && !has(i => i.category === 'veste' && (i.formality || 0) >= 3 && !['denim', 'technique', 'polyester'].includes(i.material)))
    out.push({ piece: 'Un blazer déstructuré', color: pick(['marine', 'camel', 'anthracite', 'beige'], 'marine'), why: 'Il structure instantanément une tenue casual chic et équilibre la silhouette' + (p?.morpho === 'a' ? ' (idéal pour votre morphologie A).' : '.') });
  if (!has(i => i.category === 'manteau' && (i.formality || 0) >= 3 && !['technique'].includes(i.material)))
    out.push({ piece: 'Un manteau en laine', color: pick(['camel', 'marine', 'anthracite'], 'marine'), why: 'Vos manteaux actuels sont surtout des doudounes et parkas : un manteau en laine habille l’hiver.' });
  if (count(i => i.category === 'pull' && ['laine', 'cachemire', 'maille'].includes(i.material)) < 3)
    out.push({ piece: 'Un pull fin en mérinos ou cachemire', color: pick(['marine', 'gris-clair', 'camel', 'bordeaux'], 'marine'), why: 'Se porte seul ou sur une chemise, c’est la base des looks quiet luxury et old money.' });
  if (!has(i => i.category === 'pantalon' && ['gris-clair', 'anthracite'].includes(i.colors?.[0])))
    out.push({ piece: 'Un pantalon de flanelle gris', color: 'gris', why: 'Le bas neutre le plus facile à associer avec vos pulls et vestes.' });
  }
  if (p?.season && pal && colorAudit(items, p).share < 40) {
    const missing = pal.best.filter(c => !items.some(i => i.colors?.[0] === c && NEAR_FACE.has(CAT[i.category]?.slot))).slice(0, 3);
    if (missing.length) out.push({ piece: `Des hauts dans vos couleurs`, color: missing.map(c => COLOR[c].label.toLowerCase()).join(', '), why: `Seuls ${colorAudit(items, p).share} % de vos hauts sont dans votre palette ${pal.label} : ces teintes mettraient votre visage en valeur.` });
  }
  return out;
}

/** Conseil du jour (accueil) : tourne chaque jour parmi les conseils personnalisés. */
export function tipOfTheDay(p) {
  const pool = [];
  if (p.season) { const pal = paletteFor(p); pool.push(`Vos neutres idéaux : ${pal.neutrals}.`, `Près du visage, misez sur ${pal.best.slice(0, 3).map(id => COLOR[id].label.toLowerCase()).join(', ')}.`); }
  if (p.morpho) pool.push(...MORPHO[p.morpho].tips);
  pool.push(...silhouetteTips(p));
  if (!pool.length) return null;
  const day = Math.floor(Date.now() / 86400000);
  return pool[day % pool.length];
}

