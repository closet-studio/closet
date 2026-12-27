// Styliste conversationnel.
// Mode par défaut : compréhension locale du français + moteur de règles (gratuit, hors connexion).
// Mode optionnel : Claude (Anthropic) avec la clé API personnelle de l'utilisateur. Seules des descriptions
// TEXTUELLES des pièces sont envoyées, jamais les photos. En cas d'échec, retour automatique au mode local.
import { CAT, COLOR, COLORS, STYLE, STYLES, OCCASION, FORMALITY_LABEL, colorFamily } from './data/catalog.js';
import { generateOutfits, wardrobeGaps } from './stylist.js';
import { colorAdvice } from './colors.js';
import { profile, paletteFor, COLOR_SEASONS, SEASON12, seasonNote, MORPHO, BUDGETS, LIFESTYLES, colorAudit, personalGaps, silhouetteTips } from './personal.js';
import { GUIDES, FACE } from './data/guides.js';
import { sizes } from './fit.js';
import { FASHION_AUTHORITY, APP_RULES } from './data/persona.js';
import * as store from './store.js';

const norm = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/['’]/g, ' ');

const CAT_WORDS = [
  [/\b(pantalons?|chinos?)\b/, 'pantalon'], [/\bjeans?\b/, 'jean'], [/\b(vestes?|blazers?|blousons?|perfecto)\b/, 'veste'],
  [/\b(manteaux?|manteau|trench|parka|caban)\b/, 'manteau'], [/\bchemises?\b/, 'chemise'], [/\b(t ?-?shirts?|tee ?shirts?|tees?)\b/, 'tshirt'],
  [/\bpolos?\b/, 'polo'], [/\b(pulls?|cardigans?|mailles?|col roule)\b/, 'pull'], [/\b(sweats?|hoodies?|sweat-shirts?)\b/, 'sweat'],
  [/\b(shorts?|bermudas?)\b/, 'short'], [/\bcostumes?\b/, 'costume'], [/\b(chaussures|mocassins?|derbys?|derbies|richelieus?)\b/, 'chaussures'],
  [/\b(baskets?|sneakers?|tennis)\b/, 'baskets'], [/\b(bottes?|bottines?|boots?)\b/, 'bottes'], [/\bsacs?\b/, 'sac'], [/\bmontres?\b/, 'montre'],
  [/\bblouses?\b/, 'blouse'], [/\b(tops?|debardeurs?|caracos?|bodys?)\b/, 'top'], [/\bcombinaisons?\b/, 'combinaison'], [/\b(escarpins?|talons?)\b/, 'escarpins'], [/\bballerines?\b/, 'ballerines'], [/\b(sandales?|mules?|nu-pieds)\b/, 'sandales'],
  [/\b(bijoux?|colliers?|boucles? d oreilles?|bracelets?|bagues?)\b/, 'bijou'], [/\brobes?\b/, 'robe'], [/\bjupes?\b/, 'jupe'], [/\b(ceintures?|echarpes?|cravates?|lunettes?|casquettes?|bonnets?|foulards?)\b/, 'accessoire'],
];
const COLOR_WORDS = [
  ...COLORS.map(c => [new RegExp(`\\b${norm(c.label)}s?\\b`), c.id]),
  [/\bbleu marine\b/, 'marine'], [/\bcreme\b/, 'ecru'], [/\bgris\b/, 'gris-clair'], [/\bbrun\b/, 'marron'], [/\bchocolat\b/, 'marron'],
  [/\bvert bouteille\b/, 'vert'], [/\bbrut\b/, 'denim'], [/\bnoire?s?\b/, 'noir'], [/\bblanche?s?\b/, 'blanc'],
];
const STYLE_WORDS = [
  [/casual chic|chic decontracte|smart casual/, 'casual-chic'], [/old money/, 'old-money'], [/quiet luxury|luxe discret/, 'quiet-luxury'],
  [/mediterraneen|riviera|cote d azur|italien/, 'mediterraneen'], [/minimal/, 'minimaliste'], [/street/, 'streetwear'],
  [/elegant|chic|habille/, 'elegant'],
  [/business|bureau|professionnel|travail|reunion|entretien/, 'business'], [/rando|trek|montagne|sentier/, 'rando'], [/sport|salle|running|footing|courir|cardio|muscu/, 'sport'],
  [/soiree|ce soir|sortir|club|fete|bar\b/, 'soiree'], [/vacances|plage|voyage/, 'vacances'],
  [/casual|decontracte|cool|detente/, 'casual'],
];
const OCC_WORDS = [
  [/mariage|ceremonie|bapteme|gala/, 'mariage'], [/rendez-vous pro|rdv pro|rendez vous pro|entretien|client|reunion/, 'rdv-pro'],
  [/bureau|travail|boulot/, 'travail'], [/diner|rendez-vous|rendez vous|date|restaurant/, 'diner'], [/soiree|ce soir|sortir|fete|cocktail/, 'soiree'],
  [/week-end|weekend|dimanche|samedi/, 'weekend'], [/vacances|plage/, 'vacances'], [/voyage|avion|train/, 'voyage'], [/rando|trek|montagne|sentier/, 'rando'], [/sport|salle|running|footing|courir|cardio|muscu/, 'sport'],
];

function detect(list, text) { for (const [re, id] of list) if (re.test(text)) return id; return null; }

function findItems(text, contextItemId) {
  const cat = detect(CAT_WORDS, text);
  const colorIds = COLOR_WORDS.filter(([re]) => re.test(text)).map(([, id]) => id);
  const items = store.items();
  const scored = items.map(it => {
    let s = 0;
    if (cat && it.category === cat) s += 3;
    if (cat && it.category !== cat) s -= 5;
    if (colorIds.length && it.colors?.some(c => colorIds.includes(c) || colorIds.includes(colorFamily(c)))) s += 2;
    if (it.brand && text.includes(norm(it.brand))) s += 2;
    for (const w of norm(it.name).split(/\s+/).filter(w => w.length > 3)) if (text.includes(w)) s += 0.5;
    return { it, s };
  }).filter(x => x.s > 0).sort((a, b) => b.s - a.s);
  const ctx = contextItemId && store.getItem(contextItemId);
  const deictic = /\b(ce|cet|cette|ces|mon|ma|mes)\b/.test(text);
  if (ctx && deictic && (!cat || ctx.category === cat)) return { cat, colorIds, matches: [{ it: ctx, s: 10 }] };
  return { cat, colorIds, matches: scored };
}

const STYLE_LABEL = (id) => STYLE[id]?.label.toLowerCase() || '';

/** Réponse locale. Renvoie { text, outfits, chips, source }. */
export function localReply(message, { weather, contextItemId } = {}) {
  const t = norm(message);
  const items = store.items();
  const temp = weather?.feels ?? null;
  const rain = weather?.rainSoon || /pluie|pleut/.test(t);
  const base = { outfits: [], chips: [], source: 'Styliste local' };

  if (!items.length) {
    return { ...base, text: 'Votre dressing est encore vide. Ajoutez quelques pièces (un haut, un bas, des chaussures) et je compose vos tenues avec elles.', chips: [{ label: 'Ajouter un vêtement', action: 'add' }] };
  }
  if (/^(bonjour|salut|hello|coucou|bonsoir)\b/.test(t) && t.length < 25) {
    return { ...base, text: `Bonjour${store.settings().name ? ' ' + store.settings().name : ''}. Je connais les ${items.length} pièces de votre dressing. Demandez-moi une tenue pour une occasion, un style, ou comment porter une pièce précise.`, chips: SUGGESTIONS.slice(0, 4).map(s => ({ label: s, prompt: s })) };
  }
  const prof = profile();
  const toGuide = { label: 'Mon guide de style', action: 'guide' };
  const lab = (ids) => ids.map(id => COLOR[id].label.toLowerCase()).join(', ');
  // Couleurs personnelles : « quelles couleurs me vont ? »
  if (/couleurs? (qui )?(me|m) (va|vont|mettent|avantage)|ma colorimetrie|mes couleurs|ma saison|mon teint/.test(t)) {
    if (!prof.season) return { ...base, text: 'Je ne connais pas encore votre colorimétrie. Faites le test (Profil › Mon profil stylistique › Colorimétrie) : je saurai quelles couleurs mettre près de votre visage.', chips: [toGuide] };
    const s = paletteFor(prof), a = colorAudit(items, prof);
    const name = prof.season12 ? SEASON12[prof.season12].label : `${s.label} (${s.sub})`;
    return { ...base, text: `Colorimétrie : ${name}. ${prof.season12 ? seasonNote(prof.season12, prof.refined) : s.desc}\n\nCe que je recommande : près du visage, ${lab(s.best.slice(0, 6))}.\nPourquoi : ${s.desc.split('. ').slice(-1)[0]}\nComment le porter : vos neutres idéaux sont ${s.neutrals} ; gardez la couleur forte en haut, près du visage.\nAvec quoi : ${a.good.length ? `vos pièces stars — ${a.good.slice(0, 4).map(i => i.name).join(', ')}` : 'des hauts dans ces teintes (il en manque dans votre dressing)'}.\nÀ éviter : ${lab(s.avoid)} près du visage — réservez-les aux bas et aux chaussures.\n\n${a.share} % de vos hauts et vestes sont dans votre palette.`,
      chips: [...a.good.slice(0, 2).map(o => ({ label: o.name, prompt: `Comment porter ${o.name} ?`, anchorId: o.id })), toGuide] };
  }
  // Morphologie / silhouette
  if (/morpho|silhouette|mon corps|mettre en valeur|m'avantage|ma carrure/.test(t)) {
    const tips = silhouetteTips(prof);
    const a = prof.morpho ? MORPHO[prof.morpho].advice : null;
    if (!tips.length && !a) return { ...base, text: 'Indiquez votre morphologie, votre taille et votre poids dans Profil › Mon profil stylistique : je vous donnerai les coupes et proportions qui vous mettent en valeur.', chips: [toGuide] };
    const five = a ? `Morphologie ${MORPHO[prof.morpho].label}\n\nCe que je recommande : ${a.reco}\nPourquoi : ${a.why}\nComment le porter : ${a.how}\nAvec quoi : ${a.with}\nÀ éviter : ${a.avoid}` : '';
    return { ...base, text: `${five}${tips.length ? `${five ? '\n\n' : ''}• ${tips.join('\n• ')}` : ''}\n\nJ'applique déjà ces règles quand je compose vos tenues.`, chips: [toGuide] };
  }
  if (/manque|acheter|investir|analyse|completer mon dressing|que devrais|shopping/.test(t)) {
    const pg = personalGaps(items, prof);
    if (pg.length) return { ...base, text: `${summary()}\n\nPièces à ajouter en priorité (idées d'achat, pas des pièces que vous possédez) :\n${pg.slice(0, 5).map((g, i) => `${i + 1}. ${g.piece}, ${g.color}. ${g.why}`).join('\n')}`, chips: [toGuide] };
    const gaps = wardrobeGaps();
    const stats = summary();
    return { ...base, text: gaps.length
      ? `${stats}\n\nPour gagner en possibilités, il vous manque surtout (idées d'achat, pas des pièces que vous possédez) :\n• ${gaps.slice(0, 5).join('\n• ')}`
      : `${stats}\n\nVotre dressing couvre toutes les bases essentielles. Bravo.` };
  }
  if (/combien/.test(t)) return { ...base, text: summary() };

  // « Quelle est ma taille ? »
  if (/(quelle est |connaitre |c est quoi )?ma (taille|pointure)|quelle (taille|pointure)|mes mensurations/.test(t)) {
    const g = store.settings().gender, l = sizes(prof.measures || {}, g === 'femme' ? 'femme' : 'homme');
    return { ...base, text: l.length ? `Vos tailles de départ, d’après vos mensurations :\n• ${l.map(x => `${x.label} : ${x.size}`).join('\n• ')}\n\nChaque marque a son barème, vérifiez le sien.` : 'Je n’ai pas vos mensurations. Prenez-les dans « Mon guide de style » : je vous donnerai votre taille par type de vêtement.', chips: [toGuide] };
  }
  // Fiches conseil : seulement si la personne demande un conseil, pas une tenue
  if (!/tenue|look|propose|compose|trouve|habille.?moi/.test(t)) {
    const hit = GUIDES.find(x => x.re.test(t));
    if (hit) {
      const f = hit.id === 'visage' ? FACE[prof.face] : null;
      const body = f ? `Visage ${f.label.toLowerCase()}\n\nLunettes : ${f.glasses}\nEncolures : ${f.collar}\nBijoux : ${f.jewel}` : hit.points ? `${hit.title}\n\n${hit.points.map(([k, v]) => `${k} : ${v}`).join('\n')}\nÀ éviter : ${hit.avoid}` : 'Indiquez la forme de votre visage dans la fiche : j’en tire les lunettes, les cols et les bijoux.';
      return { ...base, text: body, chips: [...(hit.ask ? [{ label: 'Une tenue avec mon dressing', prompt: hit.ask }] : []), { label: 'Ouvrir la fiche', action: `guide:${hit.id}` }] };
    }
  }

  const { cat, colorIds, matches } = findItems(t, contextItemId);
  const asksHow = /comment (porter|associer|assortir|mettre|accorder)|avec quoi|que (mettre|porter) avec|associer|assortir|va avec/.test(t);

  // Conseil couleur pur : « quelles couleurs avec le marine ? »
  if (!cat && colorIds.length && /couleur|teinte|va avec|associer/.test(t)) {
    const adv = colorAdvice(colorIds[0]);
    const owned = items.filter(i => i.colors?.some(c => c === colorIds[0] || colorFamily(c) === colorIds[0]));
    return { ...base, text: `Le ${adv.label.toLowerCase()} s'associe très bien avec : ${adv.good.join(', ')}.` + (adv.bad.length ? ` Plus délicat : ${adv.bad.slice(0, 4).join(', ')}.` : '') + (owned.length ? `\n\nVous avez ${owned.length} pièce(s) ${adv.label.toLowerCase()}. Voulez-vous une tenue autour de l'une d'elles ?` : ''),
      chips: owned.slice(0, 3).map(o => ({ label: o.name, prompt: `Comment porter ${o.name} ?`, anchorId: o.id })) };
  }

  const style = detect(STYLE_WORDS, t);
  const occasion = detect(OCC_WORDS, t);

  let anchor = null;
  let intro = '';
  if (cat && (asksHow || matches.length)) {
    if (!matches.length) {
      const sameCat = items.filter(i => i.category === cat);
      const wanted = `${CAT[cat].one.toLowerCase()}${colorIds.length ? ' ' + COLOR[colorIds[0]].label.toLowerCase() : ''}`;
      return { ...base, text: sameCat.length
        ? `Je ne trouve pas de ${wanted} dans votre dressing. Je ne veux pas inventer : voici vos ${CAT[cat].label.toLowerCase()} disponibles.`
        : `Vous n'avez pas encore de ${CAT[cat].one.toLowerCase()} dans votre dressing. Pensez à en ajouter, ou demandez-moi une tenue sans.`,
        chips: sameCat.slice(0, 4).map(o => ({ label: o.name, prompt: `Comment porter ${o.name} ?`, anchorId: o.id })) };
    }
    const colorMiss = colorIds.length && !matches[0].it.colors?.some(c => colorIds.includes(c) || colorIds.includes(colorFamily(c)));
    anchor = matches[0].it;
    intro = colorMiss
      ? `Je n'ai pas trouvé exactement cette couleur ; je pars de votre pièce « ${anchor.name} ».`
      : `Autour de votre pièce « ${anchor.name} »`;
  }

  // « en 5 pièces », « 4 pieces », « trois pièces »…
  const WORDN = { trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7 };
  const pm = t.match(/(?:^|[^0-9a-z])([3-7]|trois|quatre|cinq|six|sept)\s*pi[eè]ces?(?![a-z])/);
  const pieces = pm ? (WORDN[pm[1]] || +pm[1]) : null;
  const res = generateOutfits({ style, occasion, temp, rain, pieces, anchorId: anchor?.id, count: 3, seed: Date.now() });
  const ctx = res.ctx;
  if (!res.outfits.length) {
    return { ...base, text: 'Je ne parviens pas à composer une tenue cohérente avec ces critères et les pièces actuelles. Essayez un autre style, ou ajoutez des pièces complémentaires (chaussures, bas, haut).' };
  }
  const what = [occasion && OCCASION[occasion].label.toLowerCase(), style && `style ${STYLE_LABEL(style)}`].filter(Boolean).join(', ');
  const w = weather ? ` Il fait ${Math.round(weather.feels)}°C ressentis à ${weather.place}${rain ? ', avec un risque de pluie' : ''}.` : '';
  const text = anchor
    ? `${intro}, voici ${res.outfits.length} façons de porter cette pièce${what ? ` (${what})` : ''}.${w}`
    : `Voici ${res.outfits.length} tenue${res.outfits.length > 1 ? 's' : ''} ${what ? `pour : ${what}` : `en ${STYLE_LABEL(ctx.style)}`}, uniquement avec vos pièces. Niveau : ${FORMALITY_LABEL[ctx.formality].toLowerCase()}.${pieces ? ` Objectif : ${pieces} pièces.` : ''}${w}`;
  return { ...base, text, outfits: res.outfits, chips: [{ label: 'Autres propositions', prompt: message, anchorId: anchor?.id }] };
}

function summary() {
  const items = store.items();
  const byCat = {};
  for (const i of items) byCat[i.category] = (byCat[i.category] || 0) + 1;
  const parts = Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([c, n]) => (CAT[c].slot === 'shoes' ? `${n} paire${n > 1 ? 's' : ''} de ${CAT[c].label.toLowerCase()}` : `${n} ${(n > 1 ? CAT[c].label : CAT[c].one).toLowerCase()}`));
  return `Votre dressing compte ${items.length} pièce${items.length > 1 ? 's' : ''} : ${parts.join(', ')}.`;
}

export const SUGGESTIONS = [
  'Propose-moi une tenue élégante pour sortir ce soir',
  'Compose-moi une tenue casual chic',
  'Propose-moi une tenue pour un rendez-vous professionnel',
  'Trouve-moi une tenue pour un mariage',
  'Comment porter mon pantalon beige ?',
  'Comment associer ma veste ?',
  'Une tenue old money pour le week-end',
  'Que me manque-t-il dans mon dressing ?',
  'Quelles couleurs me vont le mieux ?',
  'Comment mettre ma silhouette en valeur ?',
];

/* ======================= Mode IA externe (optionnel) ======================= */

const SDK_URL = 'https://esm.sh/@anthropic-ai/sdk@1.3.0';
let sdkPromise = null;
const loadSDK = () => (sdkPromise ||= import(/* @vite-ignore */ SDK_URL).catch(e => { sdkPromise = null; throw e; }));

const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    message: { type: 'string' },
    outfits: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          item_ids: { type: 'array', items: { type: 'string' } },
          explanation: { type: 'array', items: { type: 'string' } },
        },
        required: ['title', 'item_ids', 'explanation'],
        additionalProperties: false,
      },
    },
  },
  required: ['message', 'outfits'],
  additionalProperties: false,
};

function wardrobeForAI() {
  return store.items().map(i => ({
    id: i.id, type: CAT[i.category]?.one, nom: i.name, marque: i.brand || undefined,
    couleurs: (i.colors || []).map(c => COLOR[c]?.label), matiere: i.material || undefined, coupe: i.fit || undefined,
    styles: (i.styles || []).map(s => STYLE[s]?.label), saisons: i.seasons, formalite: i.formality, porte_le: i.lastWorn || undefined,
  }));
}

/** Profil personnel résumé pour l'IA externe : catégories seulement (jamais le poids ni la taille exacts). */
function personalForAI() {
  const p = profile();
  const parts = [];
  if (p.season) parts.push(`colorimétrie ${p.season12 ? SEASON12[p.season12].label : COLOR_SEASONS[p.season].label} (${COLOR_SEASONS[p.season].sub}) — couleurs flatteuses près du visage : ${paletteFor(p).best.map(c => COLOR[c]?.label || c).join(', ')} ; à éviter près du visage : ${paletteFor(p).avoid.map(c => COLOR[c]?.label || c).join(', ')}`);
  if (p.morpho) parts.push(`morphologie ${MORPHO[p.morpho].label}`);
  if (p.stature) parts.push(`stature ${p.stature}`);
  if (p.silhouette) parts.push(`silhouette ${p.silhouette}`);
  if (p.age != null) parts.push(`tranche d'âge ${Math.floor(p.age / 10) * 10}-${Math.floor(p.age / 10) * 10 + 9} ans`);
  const pr = store.settings().prefs || {};
  if (pr.budget) parts.push(`budget par pièce : ${BUDGETS.find(b => b.id === pr.budget)?.label}`);
  if (pr.lifestyle?.length) parts.push(`mode de vie : ${pr.lifestyle.map(id => LIFESTYLES.find(l => l.id === id)?.label).filter(Boolean).join(', ')}`);
  if (pr.liked?.length) parts.push(`couleurs aimées : ${pr.liked.map(c => COLOR[c]?.label).join(', ')}`);
  if (pr.avoided?.length) parts.push(`couleurs qu'il/elle ne porte pas : ${pr.avoided.map(c => COLOR[c]?.label).join(', ')}`);
  if (pr.brands) parts.push(`marques appréciées : ${pr.brands}`);
  if (pr.comfort) parts.push(`contraintes de confort : ${pr.comfort}`);
  return parts.length ? `Profil personnel (adapte couleurs, coupes et proportions, avec bienveillance) : ${parts.join(' ; ')}.` : '';
}

function systemPrompt(weather, contextItemId) {
  const s = store.settings();
  const ctxItem = contextItemId && store.getItem(contextItemId);
  return [
    FASHION_AUTHORITY,
    APP_RULES,
    `Profil : ${s.name ? `prénom ${s.name}, ` : ''}orientation ${s.gender}, styles préférés : ${(s.favoriteStyles || []).map(x => STYLE[x]?.label).join(', ') || 'non précisés'}.`,
    personalForAI(),
    weather ? `Météo actuelle à ${weather.place} : ${Math.round(weather.temp)}°C (ressenti ${Math.round(weather.feels)}°C), ${weather.label.toLowerCase()}, vent ${Math.round(weather.wind)} km/h, pluie probable ${weather.maxPop}%. Min ${Math.round(weather.min)}°C / max ${Math.round(weather.max)}°C.` : 'Météo inconnue.',
    ctxItem ? `L’utilisateur regarde actuellement la pièce d’identifiant ${ctxItem.id} (« ${ctxItem.name} »).` : '',
    `Dressing (JSON) : ${JSON.stringify(wardrobeForAI())}`,
  ].filter(Boolean).join('\n\n');
}

/** Réponse via Claude. Lève une erreur explicite en cas de problème (l'appelant bascule en local). */
export async function aiReply(message, { weather, contextItemId, history = [] } = {}) {
  const cfg = store.settings().ai;
  if (!cfg?.enabled || !cfg.apiKey) throw new Error('IA externe non configurée.');
  if (!navigator.onLine) throw new Error('Hors connexion.');
  const { default: Anthropic } = await loadSDK();
  const client = new Anthropic({ apiKey: cfg.apiKey, dangerouslyAllowBrowser: true, maxRetries: 1 });
  const messages = [
    ...history.slice(-8).map(m => ({ role: m.role === 'me' ? 'user' : 'assistant', content: m.text })).filter(m => m.content),
    { role: 'user', content: message },
  ];
  // Fusionne les rôles consécutifs identiques (l'API exige une alternance).
  const merged = [];
  for (const m of messages) {
    if (merged.length && merged.at(-1).role === m.role) merged.at(-1).content += '\n' + m.content;
    else merged.push({ ...m });
  }
  while (merged.length && merged[0].role !== 'user') merged.shift();

  const model = cfg.model || 'claude-opus-5-5';
  const params = {
    model,
    max_tokens: 16000,
    system: systemPrompt(weather, contextItemId),
    messages: merged,
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: RESPONSE_SCHEMA } },
  };
  let response;
  try {
    // Repli serveur en cas de refus (non disponible sur Haiku).
    response = model.startsWith('claude-haiku')
      ? await client.messages.create(params)
      : await client.beta.messages.create({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new Error('Clé API refusée. Vérifiez-la dans Profil › Intelligence artificielle.');
    if (e instanceof Anthropic.PermissionDeniedError) throw new Error('Cette clé API n’a pas accès à ce modèle.');
    if (e instanceof Anthropic.RateLimitError) throw new Error('Limite d’utilisation atteinte, réessayez plus tard.');
    if (e instanceof Anthropic.BadRequestError) throw new Error('Requête refusée par l’API : ' + (e.message || '').slice(0, 140));
    if (e instanceof Anthropic.APIConnectionError) throw new Error('Connexion à l’API impossible.');
    throw e;
  }
  if (response.stop_reason === 'refusal') throw new Error('Le modèle a décliné cette demande.');
  const text = response.content.filter(b => b.type === 'text').map(b => b.text).join('');
  let parsed;
  try { parsed = JSON.parse(text); } catch { throw new Error('Réponse IA illisible.'); }

  // Garde-fou : on retire tout identifiant qui n'existe pas dans le dressing.
  const valid = new Set(store.items().map(i => i.id));
  let dropped = 0;
  const outfits = (parsed.outfits || []).map(o => {
    const ids = [...new Set(o.item_ids)].filter(id => { const ok = valid.has(id); if (!ok) dropped++; return ok; });
    return { name: o.title, itemIds: ids, explanation: o.explanation || [], source: 'ia' };
  }).filter(o => o.itemIds.length >= 2);
  return {
    text: parsed.message + (dropped ? `\n\n(${dropped} référence(s) inconnue(s) ont été ignorées : je n'utilise que vos pièces.)` : ''),
    outfits, chips: [], source: `Claude · ${model}`,
  };
}

/** Réduit une photo (1280 px max) et la renvoie en JPEG base64, orientation EXIF respectée par le navigateur. */
async function photoToBase64(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.85).split(',')[1];
  } finally { URL.revokeObjectURL(url); }
}

/**
 * Analyse stylistique d'une photo de tenue par Claude (« The Fashion Authority »).
 * N'est appelée qu'après l'accord explicite de l'utilisateur (la photo est envoyée à Anthropic).
 */
export async function analyzeOutfitPhoto(file, note = '') {
  const cfg = store.settings().ai;
  if (!cfg?.enabled || !cfg.apiKey) throw new Error('Le styliste IA (Claude) n’est pas configuré.');
  if (!navigator.onLine) throw new Error('Hors connexion.');
  const data = await photoToBase64(file);
  const { default: Anthropic } = await loadSDK();
  const client = new Anthropic({ apiKey: cfg.apiKey, dangerouslyAllowBrowser: true, maxRetries: 1 });
  const model = cfg.model || 'claude-opus-5-5';
  const system = [
    FASHION_AUTHORITY,
    'Tu réponds en français et tu tutoies l’utilisateur. Tu analyses la photo de tenue envoyée selon ta méthode d’analyse photo (coupe, proportions, couleurs, matières, associations, morphologie, occasion, cohérence) : ce qui fonctionne, ce qui ne fonctionne pas, les changements à faire, les alternatives plus élégantes. Note sur 10 seulement si pertinent. Si la lumière fausse les couleurs, dis-le. Quand tu proposes un remplacement, cite d’abord une pièce de SON dressing (par son nom exact, liste ci-dessous) ; sinon présente-la clairement comme idée d’achat. Texte brut structuré avec de courts titres, sans markdown lourd, 250 mots maximum.',
    personalForAI(),
    `Pièces de son dressing : ${store.items().map(i => i.name).join(' ; ')}`,
  ].filter(Boolean).join('\n\n');
  const params = {
    model, max_tokens: 4000, system,
    messages: [{ role: 'user', content: [
      { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } },
      { type: 'text', text: note ? `Analyse cette tenue. Contexte : ${note}` : 'Analyse cette tenue.' },
    ] }],
    output_config: { effort: 'medium' },
  };
  let response;
  try {
    response = model.startsWith('claude-haiku')
      ? await client.messages.create(params)
      : await client.beta.messages.create({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new Error('Clé API refusée. Vérifiez-la dans Profil › Intelligence artificielle.');
    if (e instanceof Anthropic.RateLimitError) throw new Error('Limite d’utilisation atteinte, réessayez plus tard.');
    if (e instanceof Anthropic.BadRequestError) throw new Error('Photo refusée par l’API : ' + (e.message || '').slice(0, 140));
    if (e instanceof Anthropic.APIConnectionError) throw new Error('Connexion à l’API impossible.');
    throw e;
  }
  if (response.stop_reason === 'refusal') throw new Error('Le modèle a décliné l’analyse de cette photo.');
  const text = response.content.filter(b => b.type === 'text').map(b => b.text).join('').trim();
  if (!text) throw new Error('Réponse vide.');
  return { text, outfits: [], chips: [], source: `Claude · ${model} · analyse photo` };
}

/** Point d'entrée : IA externe si activée, sinon (ou en cas d'échec) moteur local. */
export async function reply(message, opts) {
  const cfg = store.settings().ai;
  if (cfg?.enabled && cfg.apiKey) {
    try { return await aiReply(message, opts); } catch (e) {
      const r = localReply(message, opts);
      return { ...r, notice: `IA externe indisponible (${e.message}). Réponse du styliste local.` };
    }
  }
  return localReply(message, opts);
}

export { STYLES };
