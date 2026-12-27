// PROFIL : préférences, localisation, reconnaissance, IA facultative, sauvegarde / restauration, suppression.
import { h, icon, toast, openSheet, confirmSheet, pickFile, isoDate, fill } from '../ui.js';
import * as store from '../store.js';
import { STYLES } from '../data/catalog.js';
import { searchCity, currentPosition, getWeather } from '../weather.js';
import { humanSize, reprocess } from '../images.js';
import { storageEstimate } from '../db.js';
import { loadModel } from '../recognition.js';
import { editAge, editSize, editMorpho, colorQuiz, bodySummary, editBudget, editLifestyle, editColorPrefs, editBrands, editComfort, editMeasures, editNeeds } from './bodyProfile.js';
import { profile, colorAudit } from '../personal.js';
import { word } from '../components.js';
import { floating } from '../board.js';
import { garment, ratio } from '../compose.js';

const body = () => store.settings().body || {};

const APP_VERSION = '3.0.0';

export async function render(el, params, { setTopbar }) {
  if (params[0] === 'style') return (await import('./styleGuide.js')).render(el, params, { setTopbar });
  let pending = null;
  const redraw = () => { if (pending) return; pending = Promise.resolve().then(async () => { pending = null; const box = h('div'); await draw(box, params[0] === 'lieu' ? [] : params, setTopbar); fill(el, ...box.childNodes); }); };
  await draw(el, params, setTopbar);
  return store.subscribe(k => { if (k === 'settings' || k === 'items' || k === 'all') redraw(); });
}

/** Retraite les pièces avec le détourage IA, en tâche de fond, avec avancement. */
async function redoCutouts(list) {
  let done = 0, failed = 0;
  for (const it of list) {
    try {
      const p = await reprocess(it.original, true, true);
      await store.saveItem({ id: it.id, image: p.image, thumb: p.thumb, bgRemoved: p.analysis.bgRemoved, cutout: p.analysis.cutout === 'ia' ? 'ia' : null });
    } catch (e) { failed++; console.warn(e); }
    done++;
    if (done % 5 === 0 || done === list.length) toast(`Détourage IA : ${done} / ${list.length}`, 4000);
  }
  toast(failed ? `Terminé. ${failed} pièce(s) non traitée(s)` : 'Dressing redétouré', 4000);
}

const row = (label, value, onclick) => h('button.li', { type: 'button', onclick }, h('span.grow', label), value ? h('span.small.muted', value) : null);
const toggleRow = (label, hint, checked, onchange) => h('label.li', h('span.grow', h('div', label), hint ? h('div.tiny.muted', hint) : null),
  h('span.switch', h('input', { type: 'checkbox', checked, onchange: (e) => onchange(e.target.checked, e.target) }), h('span')));
const group = (title, ...kids) => h('section.section', h('h2.eyebrow', title), ...kids);
const stylesOf = (s) => (s.favoriteStyles || []).map(id => STYLES.find(x => x.id === id)?.label).filter(Boolean);

async function draw(el, params, setTopbar) {
  const page = { reglages, donnees, moi }[params[0]] || portrait;
  await page(el, setTopbar);
  if (params[0] === 'lieu') setTimeout(() => locationSheet(), 50);
}

/** Portrait : une phrase écrite avec vos vraies réponses, chaque mot souligné se change. */
async function portrait(el, setTopbar) {
  const s = store.settings(), b = body(), n = store.items().length, sum = bodySummary(), st = stylesOf(s);
  setTopbar({ eyebrow: n ? `${n} pièce${n > 1 ? 's' : ''}, ${store.outfits().length} look${store.outfits().length > 1 ? 's' : ''}` : '', title: s.name || 'Profil', bar: 'Profil', actions: [h('button.link', { type: 'button', onclick: () => editName() }, s.name ? 'Prénom' : 'Ajouter mon prénom')] });
  const low = (x) => x.charAt(0).toLowerCase() + x.slice(1);
  el.append(h('p.say', 'Un style ', word(st.length ? st.slice(0, 3).map(low).join(', ') : 'à choisir', 'Styles préférés', editStyles), '. Une silhouette ', word(b.morpho ? low(sum.morpho) : 'à préciser', 'Morphologie', editMorpho),
    ', une palette ', word(b.season ? low(sum.season.replace(/ \(.*/, '')) : 'à découvrir', 'Colorimétrie', colorQuiz), '. À ', word(s.location ? (s.location.name === 'Ma position' ? 'votre position' : s.location.name) : 'votre ville', 'Ville', () => locationSheet()), '.'));
  // Une pièce réellement dans la palette de la personne, jamais une image d'ambiance
  const good = b.season ? colorAudit(store.items(), profile())?.good || [] : [];
  if (good.length) {
    const fig = h('span.pf-g'), box = h('button.pf', { type: 'button' }, fig, h('span.cap')); el.append(box);
    const day = Math.floor(Date.now() / 864e5);
    for (let k = 0; k < Math.min(8, good.length); k++) {
      const it = good[(day + k) % good.length], f = await floating(it);
      if (!f.cut || f.src < 420) continue;
      fig.append(garment(it, f, 'fit')); fig.style.setProperty('--k', ratio(it, f)); box.lastChild.append(h('b', it.name), ' Dans vos couleurs, près du visage.');
      box.onclick = () => (location.hash = `#/dressing/${it.id}`); break;
    }
    if (!fig.childElementCount) box.remove();
  }
  const go = (label, hint, to) => h('button', { type: 'button', onclick: () => (location.hash = to) }, label, h('small', hint));
  el.append(h('nav.toc', { 'aria-label': 'Profil' },
    go('Guide de style', 'Vos couleurs, vos coupes, les pièces à ajouter', '#/profil/style'),
    go('Passeport', 'Votre style en une page, à garder ou à partager', '#/atelier/passeport'),
    go('À propos de vous', 'Taille, mode de vie, besoins, budget', '#/profil/moi'),
    go('Réglages', 'Accueil, météo, photos, styliste', '#/profil/reglages'),
    go('Sauvegarde', 'Exporter, restaurer, effacer', '#/profil/donnees')));
}

/** Tout ce que le styliste sait de vous, sur une page. */
function moi(el, setTopbar) {
  setTopbar({ title: 'À propos', back: '#/profil' });
  const s = store.settings(), sum = bodySummary();
  el.append(h('p.lead', 'Le styliste adapte couleurs, coupes et proportions à vos réponses. Elles restent sur cet appareil, et aucune n’est obligatoire.'),
    group('Vous', h('div.list', row('Prénom', s.name || 'Non renseigné', () => editName()), row('Âge', sum.age, editAge), row('Taille et poids', sum.size, editSize), row('Mensurations', sum.measures, editMeasures), row('Morphologie', sum.morpho, editMorpho), row('Colorimétrie', sum.season, colorQuiz))),
    group('Vos goûts', h('div.list', row('Coupes proposées', { homme: 'Masculines', femme: 'Féminines', mixte: 'Mixtes' }[s.gender], editGender), row('Styles préférés', stylesOf(s).join(', ') || 'Aucun', editStyles), row('Couleurs', sum.colors, editColorPrefs), row('Marques appréciées', sum.brands, editBrands))),
    group('Votre quotidien', h('div.list', row('Mode de vie', sum.lifestyle, editLifestyle), row('Besoins particuliers', sum.needs, editNeeds), row('Confort', sum.comfort, editComfort), row('Budget', sum.budget, editBudget))));
}

function reglages(el, setTopbar) {
  setTopbar({ title: 'Réglages', back: '#/profil' });
  const s = store.settings(), isStandalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  el.append(
    group('Tenues', h('div.list',
        toggleRow('Accueil magazine', 'Une couverture et vos tenues par moment de la journée. Désactivé : une seule tenue, sur fond blanc.', s.homeStyle !== 'classique', v => { if (!v) localStorage.removeItem('mca-cover'); return store.saveSettings({ homeStyle: v ? 'couleur' : 'classique' }); }),
        row('Éviter les répétitions', `${s.avoidRepeatDays} jours`, editRepeat),
        row('Règles de style', 'Couleurs, matières', () => (location.hash = '#/atelier/regles')),
        row('Ville', s.location?.name || 'Non définie', () => locationSheet()))),
    group('Photos de vêtements', h('div.list',
        toggleRow('Fond neutre automatique', 'Détoure le vêtement sur fond blanc quand le fond est uni.', s.removeBackground, v => store.saveSettings({ removeBackground: v })),
        toggleRow('Détourage IA pour toutes les nouvelles photos', 'Modèle exécuté sur l’iPhone (~45 Mo, téléchargé une fois) ; vos photos ne sont jamais envoyées. Aussi disponible pièce par pièce : fiche › Modifier.', s.aiCutout, async (v, input) => {
          if (!v) { await store.saveSettings({ aiCutout: false }); return; }
          input.disabled = true;
          try {
            const { loadSegmenter } = await import('../segment.js');
            toast('Téléchargement du modèle de détourage…', 8000);
            let last = -10;
            await loadSegmenter((pct) => { if (pct >= last + 10) { last = pct; toast(`Téléchargement du modèle : ${pct} %`, 8000); } });
            await store.saveSettings({ aiCutout: true });
            toast('Détourage prêt. Il fonctionne hors connexion');
            const own = store.items().filter(i => i.original && !i.demo && !i.drawn);
            if (own.length && await confirmSheet({ title: 'Redétourer le dressing ?', message: `Appliquer le détourage IA à vos ${own.length} pièces déjà enregistrées (quelques secondes par pièce, l’app doit rester ouverte).`, confirm: 'Redétourer' })) redoCutouts(own);
          } catch (e) { input.checked = false; toast('Téléchargement impossible : vérifiez la connexion.', 4000); console.warn(e); }
          finally { input.disabled = false; }
        }),
        toggleRow('Reconnaissance avancée', 'Modèle open source MobileNet exécuté sur l’iPhone (~14 Mo, téléchargé une fois).', s.advancedRecognition, async (v, input) => {
          if (!v) { await store.saveSettings({ advancedRecognition: false }); return; }
          toast('Téléchargement du modèle…', 6000);
          try { await loadModel(); await store.saveSettings({ advancedRecognition: true }); toast('Modèle prêt. Il fonctionne hors connexion'); }
          catch (e) { input.checked = false; toast(e.message, 4000); }
        }),
      )),
    group('Styliste', h('div.list', row('Réponses par Claude', s.ai?.enabled && s.ai.apiKey ? 'Activées' : 'Désactivées', aiSheet)),
      h('p.small.muted', { style: { marginTop: '6px' } }, 'Facultatif. Sans cela, le styliste répond gratuitement et hors connexion.')),
    group('Application', h('div.list',
        row('Installer sur l’iPhone', isStandalone ? 'Installée' : 'Voir comment', installGuide),
        row('Version', APP_VERSION, () => toast(navigator.onLine ? 'En ligne' : 'Hors connexion')))));
}

async function donnees(el, setTopbar) {
  setTopbar({ title: 'Sauvegarde', back: '#/profil' });
  const items = store.items(), demoCount = items.filter(i => i.demo).length, est = await storageEstimate();
  el.append(h('p.lead', `Vos ${items.length} pièces et leurs photos ne sont que sur cet appareil. Une copie de temps en temps les protège en cas de perte.`),
    h('button.btn.block', { type: 'button', style: { marginTop: '14px' }, onclick: exportData }, 'Exporter mon dressing'),
    h('div.list', { style: { marginTop: '18px' } },
        row('Restaurer une sauvegarde', '', importData),
        row('Points de restauration', 'Fiches et réglages', snapshotSheet),
        demoCount ? row('Retirer les exemples', `${demoCount} pièces`, removeDemo) : row('Charger un dressing d’exemple', '', loadDemo),
        h('button.li', { type: 'button', onclick: wipe }, h('span.grow', { style: { color: 'var(--danger)' } }, 'Supprimer toutes mes données'))),
    h('p.small.muted', { style: { marginTop: '18px' } }, `Espace utilisé : ${est?.usage ? humanSize(est.usage) : 'inconnu'}. Rien n’est envoyé à un serveur sans votre accord.`));
}

/* ---------- Éditeurs ---------- */
export function editName(after) {
  const input = h('input.input', { value: store.settings().name, placeholder: 'Votre prénom', maxlength: 30, autocomplete: 'given-name' });
  openSheet({ title: 'Prénom', content: (b, close) => b.append(h('label.field', h('span', 'Prénom'), input),
    h('button.btn.block', { type: 'button', onclick: async () => { await store.saveSettings({ name: input.value.trim() }); close(); if (typeof after === 'function') after(); } }, 'Enregistrer')) });
}

function editGender() {
  const opts = [['homme', 'Masculine'], ['femme', 'Féminine'], ['mixte', 'Mixte']];
  openSheet({ title: 'Orientation stylistique', content: (b, close) => b.append(
    h('p.small.muted', 'Oriente certaines règles (coupes, robes, jupes). Le styliste n’utilise de toute façon que vos pièces.'),
    h('div.list', opts.map(([v, l]) => h('button.li', { type: 'button', onclick: async () => { await store.saveSettings({ gender: v }); close(); } }, h('span.grow', l), store.settings().gender === v ? icon('check') : null)))) });
}

function editStyles() {
  const sel = new Set(store.settings().favoriteStyles || []);
  const wrap = h('div.chips.wrap');
  const draw = () => fill(wrap, ...STYLES.map(st => h('button.chip' + (sel.has(st.id) ? '.on' : ''), { type: 'button', onclick: () => { sel.has(st.id) ? sel.delete(st.id) : sel.add(st.id); draw(); } }, st.label)));
  draw();
  openSheet({ title: 'Styles préférés', content: (b, close) => b.append(
    h('p.small.muted', 'Le premier style choisi sert pour la tenue du jour.'), wrap,
    h('button.btn.block', { type: 'button', style: { marginTop: '18px' }, onclick: async () => { await store.saveSettings({ favoriteStyles: [...sel], daily: null }); close(); } }, 'Enregistrer')) });
}

function editRepeat() {
  const val = h('span.small', `${store.settings().avoidRepeatDays} jours`);
  const range = h('input.range', { type: 'range', min: 0, max: 30, value: store.settings().avoidRepeatDays, oninput: (e) => { val.textContent = `${e.target.value} jours`; } });
  openSheet({ title: 'Éviter les répétitions', content: (b, close) => b.append(
    h('p.small.muted', 'Le styliste évite de reproposer des pièces et associations portées pendant cette période.'),
    h('div.row', h('span.grow.eyebrow', 'Période'), val), range,
    h('button.btn.block', { type: 'button', style: { marginTop: '18px' }, onclick: async () => { await store.saveSettings({ avoidRepeatDays: +range.value }); close(); } }, 'Enregistrer')) });
}

export function locationSheet(after) {
  const input = h('input.input', { type: 'search', placeholder: 'Rechercher une ville', enterkeyhint: 'search' });
  const results = h('div.list', { style: { marginTop: '12px' } });
  let timer;
  const choose = async (loc, close) => {
    await store.saveSettings({ location: { name: loc.name, latitude: loc.latitude, longitude: loc.longitude }, daily: null });
    close();
    if (typeof after === 'function') setTimeout(after, 0);
    try { const w = await getWeather({ force: true }); toast(`${w.place} : ${Math.round(w.temp)}°C`); } catch (e) { toast(e.message); }
  };
  openSheet({
    title: 'Localisation',
    content: (b, close) => {
      input.addEventListener('input', () => {
        clearTimeout(timer);
        const q = input.value.trim();
        if (q.length < 2) { fill(results); return; }
        timer = setTimeout(async () => {
          try {
            const list = await searchCity(q);
            fill(results, ...(list.length ? list.map(r => h('button.li', { type: 'button', onclick: () => choose(r, close) }, h('span.grow', h('div', r.name), h('div.tiny.muted', r.detail)))) : [h('div.li.muted', 'Aucun résultat')]));
          } catch (e) { fill(results, h('div.li.muted', navigator.onLine ? e.message : 'Connexion requise pour rechercher une ville.')); }
        }, 300);
      });
      b.append(
        input, results,
        h('button.btn.block.secondary', { type: 'button', style: { marginTop: '14px' }, onclick: async () => {
          try { const p = await currentPosition(); await choose(p, close); } catch (e) { toast(e.message, 3500); }
        } }, icon('pin'), 'Utiliser ma position'),
        h('p.tiny.muted', { style: { marginTop: '10px' } }, 'Données météo : Open-Meteo, service gratuit sans compte ni clé. Seules les coordonnées de la ville sont transmises.'),
      );
      setTimeout(() => input.focus(), 250);
    },
  });
}

function aiSheet() {
  const ai = { ...store.settings().ai };
  const key = h('input.input', { type: 'password', value: ai.apiKey || '', placeholder: 'sk-ant-…', autocomplete: 'off', spellcheck: false });
  const model = h('select.select', { value: ai.model || 'claude-opus-5-5' },
    h('option', { value: 'claude-opus-5-5' }, 'Claude Opus 5.5 (recommandé)'),
    h('option', { value: 'claude-sonnet-5-5' }, 'Claude Sonnet 5.5 (plus économique)'),
    h('option', { value: 'claude-haiku-5-5' }, 'Claude Haiku 5.5 (le moins cher)'));
  const enabled = h('input', { type: 'checkbox', checked: !!ai.enabled });
  const status = h('p.small.muted');
  openSheet({
    title: 'Styliste IA externe',
    content: (b, close) => b.append(
      h('div.banner', { style: { marginBottom: '16px' } },
        'Totalement facultatif. Avec votre clé API personnelle Anthropic, le styliste répond avec Claude. ',
        h('b', 'Seules les descriptions textuelles de vos pièces sont envoyées, jamais vos photos. '),
        'L’usage est facturé par Anthropic à votre compte (paiement à l’usage, sans abonnement). Sans clé ou sans réseau, le moteur local prend le relais automatiquement.'),
      h('label.row', { style: { marginBottom: '14px' } }, h('span.grow', 'Activer l’IA externe'), h('span.switch', enabled, h('span'))),
      h('label.field', h('span', 'Clé API Anthropic'), key, h('p.tiny.muted', { style: { marginTop: '6px' } }, 'Stockée uniquement sur cet appareil (jamais dans le code). Créez-la sur console.anthropic.com.')),
      h('label.field', h('span', 'Modèle'), model),
      status,
      h('div.stack',
        h('button.btn.block', { type: 'button', onclick: async () => {
          await store.saveSettings({ ai: { enabled: enabled.checked && !!key.value.trim(), apiKey: key.value.trim(), model: model.value, provider: 'anthropic' } });
          toast('Réglages IA enregistrés'); close();
        } }, 'Enregistrer'),
        h('button.btn.block.secondary', { type: 'button', onclick: async () => {
          status.textContent = 'Test en cours…';
          const prev = store.settings().ai;
          await store.saveSettings({ ai: { enabled: true, apiKey: key.value.trim(), model: model.value, provider: 'anthropic' } });
          try {
            const { aiReply } = await import('../chat.js');
            const r = await aiReply('Réponds simplement que la connexion fonctionne, sans proposer de tenue.', {});
            status.textContent = `Connexion réussie : « ${r.text.slice(0, 80)} »`;
          } catch (e) { status.textContent = `Échec : ${e.message}`; }
          await store.saveSettings({ ai: prev });
        } }, 'Tester la connexion'),
        h('button.btn.block.ghost', { type: 'button', onclick: async () => { await store.saveSettings({ ai: { enabled: false, apiKey: '', model: model.value, provider: 'anthropic' } }); toast('Clé supprimée'); close(); } }, 'Supprimer la clé'),
      ),
    ),
  });
}

/* ---------- Sauvegarde ---------- */
export async function exportData() {
  toast('Préparation de la sauvegarde…');
  try {
    const { buildBackup, markExported, diskBackup } = await import('../backup.js');
    const saved = await diskBackup();
    if (saved) { toast(`Sauvegarde enregistrée : ${saved}`, 5000); return; }
    const { blob, fname } = await buildBackup();
    const file = new File([blob], fname, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) {
      const res = await new Promise(resolve => {
        let done = false;
        const end = (v) => { if (done) return; done = true; close(); resolve(v); };
        const close = openSheet({ title: 'Sauvegarde prête', onClose: () => { if (!done) { done = true; resolve('annulé'); } }, content: h('div',
          h('p.muted', `${store.items().length} pièces, ${humanSize(blob.size)}. Choisissez « Enregistrer dans Fichiers » pour la garder.`),
          h('button.btn.block', { type: 'button', onclick: async () => { try { await navigator.share({ files: [file] }); end('ok'); } catch (e) { if (e.name !== 'AbortError') end('échec'); } } }, 'Enregistrer la sauvegarde')) });
      });
      if (res === 'ok') { await markExported(); toast('Sauvegarde transmise'); return; }
      if (res === 'annulé') return;
    }
    const a = h('a', { href: URL.createObjectURL(blob), download: fname });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    await markExported();
    toast(`Sauvegarde exportée (${humanSize(blob.size)})`);
  } catch (e) { toast('Export impossible : ' + e.message, 4000); }
}

export async function importData() {
  const file = await pickFile('application/json,.json');
  if (!file) return;
  let data;
  try { data = JSON.parse(await file.text()); } catch { toast('Fichier illisible'); return; }
  const { checkBackup, restoreBackup, takeSnapshot } = await import('../backup.js');
  const bad = checkBackup(data);
  if (bad) { toast(bad, 4000); return; }
  const mode = await new Promise(resolve => {
    let done = false;
    const close = openSheet({ title: 'Restaurer', onClose: () => { if (!done) resolve(null); }, content: h('div.stack',
      h('p.muted', `${data.items.length} vêtement${data.items.length > 1 ? 's' : ''}, ${data.outfits?.length || 0} look${data.outfits?.length > 1 ? 's' : ''}, sauvegarde du ${new Date(data.exportedAt).toLocaleDateString('fr-FR')}.`),
      h('button.btn.block', { type: 'button', onclick: () => { done = true; close(); resolve('replace'); } }, 'Remplacer mes données actuelles'),
      h('button.btn.block.secondary', { type: 'button', onclick: () => { done = true; close(); resolve('merge'); } }, 'Ajouter au dressing actuel')) });
  });
  if (!mode) return;
  try {
    await takeSnapshot('Avant restauration');
    const n = await restoreBackup(data, mode, (i, total) => toast(`Restauration : ${i} sur ${total}`, 60000));
    toast(`Sauvegarde restaurée : ${n} pièces`);
    location.hash = '#/dressing';
  } catch (e) { toast('Restauration impossible : ' + e.message, 4000); }
}

/** Points de restauration conservés dans l'app : fiches, looks, calendrier et réglages (pas les photos). */
async function snapshotSheet() {
  const { snapshots, takeSnapshot, restoreSnapshot } = await import('../backup.js');
  const list = await snapshots();
  openSheet({ title: 'Points de restauration', content: (b, close) => b.append(
    h('p.small.muted', 'Un point conserve vos fiches, looks, calendrier et réglages, sans les photos. Pour une copie complète, utilisez « Exporter mon dressing ».'),
    list.length ? h('div.list', list.map(s => h('button.li', { type: 'button', onclick: async () => {
      if (!(await confirmSheet({ title: 'Revenir à ce point ?', message: `${s.items.length} fiches du ${new Date(s.at).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}. L’état actuel est d’abord enregistré ; les pièces ajoutées depuis et toutes les photos sont conservées.`, confirm: 'Restaurer' }))) return;
      try {
        const r = await restoreSnapshot(s.id);
        toast(`${r.restored} fiches rétablies${r.lost ? ` ; ${r.lost} pièce(s) supprimée(s) depuis ne peuvent pas revenir sans export` : ''}`, 5000); close();
      } catch (e) { toast(e.message, 4000); }
    } }, h('span.grow', h('div', s.label), h('div.tiny.muted', new Date(s.at).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }))), h('span.small.muted', `${s.items.length} pièces`)))) : h('p.muted.small', 'Aucun point enregistré.'),
    h('button.btn.block', { type: 'button', style: { marginTop: '16px' }, onclick: async () => { const s = await takeSnapshot('Point manuel'); toast(s ? 'Point de restauration créé' : 'Dressing vide : rien à enregistrer'); close(); } }, 'Créer un point maintenant')) });
}

async function loadDemo() {
  const { demoItems } = await import('../data/demo.js');
  const list = await demoItems();
  await store.mergeItems(list);
  toast(`${list.length} pièces d'exemple ajoutées`);
}

async function removeDemo() {
  const demo = store.items().filter(i => i.demo);
  if (!(await confirmSheet({ title: 'Retirer les exemples ?', message: `${demo.length} pièces d’exemple seront retirées. Vos propres vêtements ne sont pas touchés.`, confirm: 'Retirer', danger: true }))) return;
  for (const i of demo) await store.deleteItem(i.id);
  await store.saveSettings({ daily: null });
  toast('Exemples retirés');
}

async function wipe() {
  if (!(await confirmSheet({ title: 'Tout supprimer ?', message: 'Vêtements, photos, looks, calendrier, historique et réglages seront effacés de cet appareil. Action irréversible : exportez d’abord une sauvegarde si besoin.', confirm: 'Tout supprimer définitivement', danger: true }))) return;
  (await import('../backup.js')).markWiped();
  await store.wipeAll();
  try { const keys = await caches.keys(); await Promise.all(keys.filter(k => k.startsWith('mca-runtime')).map(k => caches.delete(k))); } catch { /* facultatif */ }
  await store.init();
  toast('Toutes les données ont été supprimées');
  location.hash = '#/accueil';
}

export function installGuide() {
  openSheet({ title: 'Installer sur l’iPhone', content: h('div',
    h('ol', { style: { paddingLeft: '20px', lineHeight: '1.7' } },
      h('li', 'Ouvrez l’adresse de l’application dans ', h('b', 'Safari'), '.'),
      h('li', 'Touchez le bouton ', h('b', 'Partager'), ' (carré avec une flèche).'),
      h('li', 'Choisissez ', h('b', 'Sur l’écran d’accueil'), ', puis ', h('b', 'Ajouter'), '.'),
      h('li', 'Ouvrez My Closet AI depuis sa nouvelle icône.'),
      h('li', 'Ajoutez vos vêtements, ou restaurez votre sauvegarde, ', h('b', 'à cet endroit seulement'), '.')),
    h('p.small', 'Safari et l’application installée ne partagent pas leurs données : ce que vous ajoutez dans Safari n’apparaît pas dans l’application.'),
    h('p.small.muted', 'Une fois installée, iOS conserve vos données durablement. Exportez tout de même une sauvegarde de temps en temps.')) });
}
