// Reconnaissance des vêtements, 100 % locale.
// 1) Forme du vêtement (silhouette.js) : règles générales + ressemblance avec les pièces déjà rangées. Hors connexion.
// 2) Option : modèle open source MobileNet v2 (TensorFlow.js, Apache 2.0) exécuté dans le navigateur.
//    Téléchargé une seule fois (~14 Mo) puis mis en cache. Les photos ne quittent jamais l'appareil.
import { CAT, COLOR } from './data/catalog.js';
import * as store from './store.js';
import { guessType } from './silhouette.js';

const TFJS_URL = 'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js';
const MOBILENET_URL = 'https://cdn.jsdelivr.net/npm/@tensorflow-models/mobilenet@2.1.1/dist/mobilenet.min.js';

// Correspondances classes ImageNet → catégories du dressing.
const IMAGENET_MAP = [
  [/jersey|t-shirt|tee shirt/i, 'tshirt'],
  [/sweatshirt/i, 'sweat'],
  [/cardigan|wool/i, 'pull'],
  [/suit\b|suit of clothes/i, 'costume'],
  [/jean|blue jean|denim/i, 'jean'],
  [/trench coat|fur coat|cloak|poncho/i, 'manteau'],
  [/lab coat|military uniform|bulletproof vest|vestment/i, 'veste'],
  [/swimming trunks|bathing trunks/i, 'short'],
  [/miniskirt|overskirt|hoopskirt|sarong/i, 'jupe'],
  [/gown|abaya|kimono/i, 'robe'],
  [/running shoe|tennis shoe/i, 'baskets'],
  [/sandal/i, 'sandales'],
  [/loafer|clog|shoe shop/i, 'chaussures'],
  [/cowboy boot|boot/i, 'bottes'],
  [/digital watch|stopwatch/i, 'montre'],
  [/backpack|purse|mailbag|wallet|handbag/i, 'sac'],
  [/necklace/i, 'bijou'],
  [/sunglass|bow tie|windsor tie|stole|cowboy hat|sombrero|mitten|sock|bonnet|belt/i, 'accessoire'],
];

let modelPromise = null;
function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) return resolve();
    const s = document.createElement('script');
    s.src = src; s.async = true; s.crossOrigin = 'anonymous';
    s.onload = resolve;
    s.onerror = () => reject(new Error('Téléchargement du modèle impossible (connexion requise la première fois).'));
    document.head.append(s);
  });
}
export function loadModel() {
  if (!modelPromise) {
    modelPromise = (async () => {
      await loadScript(TFJS_URL);
      await loadScript(MOBILENET_URL);
      return window.mobilenet.load({ version: 2, alpha: 1.0 });
    })().catch(e => { modelPromise = null; throw e; });
  }
  return modelPromise;
}
export const modelLoaded = () => !!modelPromise;

async function classifyWithModel(canvas) {
  const model = await loadModel();
  const preds = await model.classify(canvas, 5);
  for (const p of preds) {
    const hit = IMAGENET_MAP.find(([re]) => re.test(p.className));
    if (hit && p.probability >= 0.25) return { category: hit[1], confidence: p.probability, label: p.className };
  }
  return null;
}

/** Type d'après la silhouette. Les pièces dessinées ne servent pas de modèle : seules de vraies photos comptent. */
function guessCategory(a) {
  const refs = store.items().filter(i => i.m?.shape && !i.drawn && !i.demo).map(i => ({ category: i.category, shape: i.m.shape }));
  return guessType(a.shape, { color: a.colors[0]?.id, gradient: a.gradient, contrast: a.lumStd }, refs) || { category: 'tshirt', confidence: 0.15 };
}

function guessMaterial(a, category) {
  const primary = a.colors[0]?.id;
  if (category === 'jean' || primary === 'denim') return 'denim';
  if (['chaussures', 'bottes', 'sac', 'escarpins', 'ballerines', 'sandales'].includes(category)) return 'cuir';
  if (['montre', 'bijou'].includes(category)) return '';
  if (['pull'].includes(category) || a.gradient > 18) return 'maille';
  if (category === 'manteau' || category === 'costume') return 'laine';
  return 'coton';
}

function guessSeasons(category, material) {
  const w = (CAT[category]?.warmth ?? 1) + ({ lin: -1, laine: 1, cachemire: 1, maille: 0.5 }[material] || 0);
  if (w <= 0) return ['printemps', 'ete'];
  if (w <= 1) return material === 'lin' ? ['printemps', 'ete'] : ['printemps', 'automne'];
  if (w <= 2) return ['automne', 'hiver'];
  return ['hiver', 'automne'];
}

function guessStyles(category, colorId) {
  const base = {
    tshirt: ['casual', 'minimaliste'], chemise: ['casual-chic', 'business'], polo: ['casual-chic', 'old-money'],
    pull: ['casual-chic', 'quiet-luxury'], sweat: ['casual', 'streetwear'], robe: ['elegant', 'soiree'],
    veste: ['casual-chic', 'elegant'], manteau: ['elegant', 'quiet-luxury'], pantalon: ['casual-chic', 'business'],
    jean: ['casual', 'streetwear'], short: ['casual', 'vacances'], jupe: ['casual-chic', 'elegant'],
    costume: ['business', 'elegant'], chaussures: ['elegant', 'business'], baskets: ['casual', 'streetwear'],
    bottes: ['casual-chic'], accessoire: ['casual-chic'], sac: ['casual-chic'], montre: ['elegant', 'casual-chic'],
    top: ['casual', 'minimaliste'], blouse: ['casual-chic', 'business'], combinaison: ['casual-chic', 'soiree'], escarpins: ['elegant', 'business', 'soiree'],
    ballerines: ['casual-chic', 'old-money'], sandales: ['vacances', 'mediterraneen'], bijou: ['elegant', 'casual-chic'],
  }[category] || ['casual'];
  const out = [...base];
  if (['blanc', 'ecru', 'beige', 'bleu-ciel'].includes(colorId) && ['chemise', 'polo', 'pantalon', 'short'].includes(category)) out.push('mediterraneen');
  if (['marine', 'camel', 'beige', 'ecru'].includes(colorId) && ['pull', 'chemise', 'pantalon', 'veste'].includes(category) && !out.includes('old-money')) out.push('old-money');
  return [...new Set(out)].slice(0, 3);
}

function features(a) {
  const f = [];
  if (a.lumStd > 42 && a.gradient > 14) f.push('Motif / imprimé'); else f.push('Uni');
  if (a.gradient > 18) f.push('Texture marquée');
  const L = a.colors[0]?.rgb ? (a.colors[0].rgb[0] * 0.3 + a.colors[0].rgb[1] * 0.59 + a.colors[0].rgb[2] * 0.11) : 128;
  f.push(L > 170 ? 'Teinte claire' : L < 70 ? 'Teinte foncée' : 'Teinte moyenne');
  if (a.colors.length >= 3 && a.colors[2].share > 0.15) f.push('Plusieurs couleurs');
  return f;
}

/**
 * Propose les attributs d'un vêtement à partir de l'analyse d'image.
 * @param {object} analysis  résultat de images.processPhoto().analysis
 * @param {HTMLCanvasElement} canvas  image traitée (pour le modèle optionnel)
 * @param {boolean} useModel
 */
export async function recognise(analysis, canvas, useModel) {
  let guess = guessCategory(analysis);
  let source = 'forme du vêtement';
  let modelError = null;
  if (useModel && canvas) {
    try {
      const m = await classifyWithModel(canvas);
      if (m && (m.confidence >= 0.5 || m.confidence > guess.confidence)) { guess = m; source = 'modèle local'; }
    } catch (e) { modelError = e.message; }
  }
  const primary = analysis.colors[0]?.id || 'noir';
  const secondary = analysis.colors.find((c, i) => i > 0 && c.share > 0.14 && c.id !== primary)?.id || '';
  const material = guessMaterial(analysis, guess.category);
  const cat = CAT[guess.category];
  return {
    category: guess.category,
    confidence: guess.confidence, others: guess.others || [],
    source, modelError,
    colors: [primary, secondary].filter(Boolean),
    material,
    seasons: guessSeasons(guess.category, material),
    styles: guessStyles(guess.category, primary),
    formality: Math.round((cat.formality[0] + cat.formality[1]) / 2),
    fit: cat.fit || '',
    features: features(analysis),
    name: `${cat.one} ${COLOR[primary]?.label.toLowerCase() || ''}`.trim(),
  };
}

/** Attributs déduits d'un type et d'une couleur (utilisé quand l'utilisateur corrige le type). */
export function deriveFromCategory(category, colors = []) {
  const cat = CAT[category];
  const material = category === 'jean' ? 'denim' : ['chaussures', 'bottes', 'sac', 'escarpins', 'ballerines', 'sandales'].includes(category) ? 'cuir' : category === 'pull' ? 'maille' : ['manteau', 'costume'].includes(category) ? 'laine' : ['montre', 'bijou'].includes(category) ? '' : 'coton';
  return {
    material,
    fit: cat.fit || '',
    seasons: guessSeasons(category, material),
    styles: guessStyles(category, colors[0]),
    formality: Math.round((cat.formality[0] + cat.formality[1]) / 2),
  };
}
