// DRESSING : liste filtrable, ajout (appareil photo / galerie), fiche détaillée, modification, suppression.
import { h, add, toast, openSheet, confirmSheet, pickImages, fmtDate, fill } from '../ui.js';
import * as store from '../store.js';
import { CATEGORIES, categoriesFor, CAT, COLORS, COLOR, SEASONS, SEASON, STYLES, STYLE, FORMALITY_LABEL } from '../data/catalog.js';
import { itemCard, lookCard, colorDot, emptyState, miniLook } from '../components.js';
import { floating } from '../board.js';
import { garment, ratio } from '../compose.js';
import { replaceHash, rerender, goBack } from '../app.js';
import { paint, groundFor, statusBar, PAPER } from './today.js';
import { le, Cap } from '../words.js';
import { processPhoto, reprocess } from '../images.js';
import { recognise, loadModel, deriveFromCategory } from '../recognition.js';
import { generateOutfits } from '../stylist.js';
import { itemForm } from './itemForm.js';
import { bestPartners, costPerWear, duplicates, euro, CONDITIONS } from '../insights.js';
import { tone } from '../colorlab.js';

// Filtres conservés le temps de la session
const filters = { q: '', dept: '', category: '', colors: [], seasons: [], styles: [] };

export async function render(el, params, { setTopbar, ready }) {
  if (params[0] === 'ajouter') { const off = renderList(el, setTopbar); setTimeout(startAdd, 60); return off; }
  if (params[0]) return renderDetail(el, params[0], setTopbar, ready);
  return renderList(el, setTopbar);
}

/* ============================ Catalogue ============================ */
/** Rayons du catalogue, dans l'ordre où l'on s'habille. */
const DEPTS = [
  { id: 'hauts', label: 'Hauts', slots: ['top'] }, { id: 'bas', label: 'Bas', slots: ['bottom'] }, { id: 'robes', label: 'Robes', slots: ['onepiece', 'suit'] },
  { id: 'vestes', label: 'Vestes', slots: ['outer'] }, { id: 'chaussures', label: 'Chaussures', slots: ['shoes'] }, { id: 'accessoires', label: 'Accessoires', slots: ['accessory'] },
];
const deptOf = (i) => DEPTS.find(d => d.slots.includes(CAT[i.category]?.slot));
const plainText = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
let shown = []; // ordre affiché : la fiche permet de passer à la pièce voisine
const openers = new Map(); // photo d'ouverture de chaque rayon, choisie une fois par jour

/** Ouverture d'un rayon : le mot, une pièce nette posée devant. */
function opener(dept, list) {
  const el = h('header.chap', h(`h2${dept.label.length > 7 ? '.long' : ''}`, dept.label), h('span.n', `${list.length} pièce${list.length > 1 ? 's' : ''}`));
  const day = Math.floor(Date.now() / 864e5);
  const place = ([it, f], quiet) => {
    const k = ratio(it, f), g = garment(it, f, 'g');
    el.style.setProperty('--k', k); el.style.setProperty('--w', `min(${dept.id === 'accessoires' || dept.id === 'chaussures' ? 74 : 82}cqw, calc(76cqh / ${k}))`); el.style.setProperty('--rot', `${day % 2 ? -6 : 6}deg`);
    if (!quiet) el.classList.add('in');
    el.append(g);
  };
  const kept = openers.get(dept.id);
  if (kept?.day === day && store.getItem(kept.pick[0].id) === kept.pick[0]) { place(kept.pick, true); return el; }
  const pool = list.filter(i => (i.image || i.thumb) && !i.drawn && i.resale?.status !== 'vendu');
  (async () => {
    for (let n = 0; n < Math.min(8, pool.length); n++) {
      const it = pool[(day * 5 + n) % pool.length], f = await floating(it);
      if (f.cut && f.src >= 380) { openers.set(dept.id, { day, pick: [it, f] }); if (el.isConnected) place([it, f]); return; }
    }
  })().catch(e => console.warn(e));
  return el;
}
/** Grille : deux par deux, puis une pièce en grand pour reprendre son souffle. */
const plate = (list, dept) => h('div.grid' + (['chaussures', 'accessoires'].includes(dept?.id) ? '.flatgrid' : ''), list.map((i, n) => itemCard(i, { big: list.length > 6 && n % 7 === 4 && (i.m?.ar || 0) > .62 })));

function renderList(el, setTopbar) {
  const n = store.items().length;
  setTopbar({ eyebrow: n ? `${n} pièce${n > 1 ? 's' : ''}` : '', title: 'Dressing', actions: n ? [h('button.link', { type: 'button', onclick: startAdd }, 'Ajouter')] : [] });
  const chaps = h('div.chaps'), rail = h('nav.rail', { 'aria-label': 'Rayons' }), sub = h('div.sub'), active = h('div.sub'), count = h('p.muted');
  const search = h('input.input', { type: 'search', placeholder: 'Chercher une pièce', 'aria-label': 'Chercher une pièce', enterkeyhint: 'search', autocomplete: 'off', value: filters.q, oninput: (e) => { filters.q = e.target.value; draw(); }, onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); } });

  function matches(i) {
    if (filters.dept && deptOf(i)?.id !== filters.dept) return false;
    if (filters.category && i.category !== filters.category) return false;
    if (filters.colors.length && !i.colors?.some(c => filters.colors.includes(c))) return false;
    if (filters.seasons.length && i.seasons?.length && !i.seasons.some(s => filters.seasons.includes(s))) return false;
    if (filters.styles.length && !i.styles?.some(s => filters.styles.includes(s))) return false;
    if (filters.q) {
      const hay = plainText([i.name, i.brand, i.size, i.material, i.notes, CAT[i.category]?.one, ...(i.colors || []).map(c => COLOR[c]?.label), ...(i.styles || []).map(s => STYLE[s]?.label), ...(i.features || [])].join(' '));
      if (!plainText(filters.q).split(/\s+/).every(w => hay.includes(w))) return false;
    }
    return true;
  }
  const reset = () => { Object.assign(filters, { colors: [], seasons: [], styles: [], category: '', dept: '', q: '' }); search.value = ''; draw(); };
  /** Un rayon choisi s'affiche depuis son début, sans perdre la barre des rayons. */
  const go = (patch) => { Object.assign(filters, patch); draw(); const first = [sub, active, count, chaps].find(x => !x.hidden), y = window.scrollY + first.getBoundingClientRect().top - document.getElementById('topbar').offsetHeight - rail.offsetHeight - 26; if (window.scrollY > y) window.scrollTo(0, y); };

  function draw() {
    const all = store.items();
    if (!all.length) {
      for (const x of [rail, sub, active, count]) x.hidden = true; find.hidden = true;
      fill(chaps, emptyState('Photographiez un vêtement, il entre dans votre catalogue.', 'La reconnaissance se fait sur votre téléphone. Vous pouvez aussi cocher vos basiques, sans photo.', h('button.btn', { type: 'button', onclick: startAdd }, 'Ajouter un vêtement')));
      return;
    }
    const used = DEPTS.filter(d => all.some(i => deptOf(i) === d)), dept = DEPTS.find(d => d.id === filters.dept);
    fill(rail, [{ id: '', label: 'Tout' }, ...used].map(d => h('button' + (filters.dept === d.id ? '.on' : ''), { type: 'button', 'aria-pressed': String(filters.dept === d.id), onclick: () => go({ dept: d.id, category: '' }) }, d.label)));
    const cats = dept ? CATEGORIES.filter(c => all.some(i => i.category === c.id && deptOf(i) === dept)) : [];
    sub.hidden = cats.length < 2;
    fill(sub, cats.map(c => h('button' + (filters.category === c.id ? '.on' : ''), { type: 'button', 'aria-pressed': String(filters.category === c.id), onclick: () => go({ category: filters.category === c.id ? '' : c.id }) }, c.label)));
    const drop = (key, id, label) => h('button.on', { type: 'button', 'aria-label': `Retirer le filtre ${label}`, onclick: () => { filters[key] = filters[key].filter(x => x !== id); draw(); } }, `${label} ×`);
    fill(active, filters.colors.map(c => drop('colors', c, COLOR[c].label)), filters.seasons.map(s => drop('seasons', s, SEASON[s].label)), filters.styles.map(s => drop('styles', s, STYLE[s].label)));
    active.hidden = !active.childElementCount;
    const list = all.filter(matches), plain = filters.q || filters.category || !active.hidden;
    count.hidden = !plain; count.textContent = `${list.length} pièce${list.length > 1 ? 's' : ''}`;
    if (!list.length) { shown = []; fill(chaps, emptyState('Rien à ce nom.', 'Aucune pièce ne correspond à cette recherche.', h('button.btn.secondary', { type: 'button', onclick: reset }, 'Tout afficher'))); return; }
    const groups = plain ? [] : used.map(d => [d, list.filter(i => deptOf(i) === d)]).filter(g => g[1].length);
    shown = (plain ? list : groups.flatMap(g => g[1])).map(i => i.id);
    fill(chaps, plain ? plate(list, dept) : groups.map(([d, its]) => [opener(d, its), plate(its, d)]));
  }

  function openFilters() {
    const block = (title, key, options, withDot) => {
      const wrap = h('div.chips.wrap');
      const d = () => fill(wrap, ...options.map(o => h('button.chip' + (filters[key].includes(o.id) ? '.on' : ''), {
        type: 'button', 'aria-pressed': String(filters[key].includes(o.id)), onclick: () => { filters[key] = filters[key].includes(o.id) ? filters[key].filter(x => x !== o.id) : [...filters[key], o.id]; d(); draw(); see(); },
      }, withDot ? colorDot(o.id) : null, o.label)));
      d();
      return h('div.field', h('span.eyebrow', { style: { marginBottom: '10px' } }, title), wrap);
    };
    const ok = h('button.btn.grow', { type: 'button' }), see = () => { const k = store.items().filter(matches).length; ok.textContent = k ? `Voir ${k} pièce${k > 1 ? 's' : ''}` : 'Aucune pièce'; };
    const owned = (key, options) => options.filter(o => store.items().some(i => i[key]?.includes(o.id)));
    openSheet({ title: 'Filtrer', content: (body, close) => { ok.onclick = close; see(); body.append(
      block('Couleur', 'colors', owned('colors', COLORS), true), block('Saison', 'seasons', SEASONS), block('Style', 'styles', owned('styles', STYLES)),
      h('div.sheet-foot', h('div.row', h('button.btn.secondary', { type: 'button', onclick: () => { reset(); close(); } }, 'Effacer'), ok))); } });
  }

  const find = h('div.find', search, h('button.text-btn', { type: 'button', onclick: openFilters }, 'Filtrer'));
  add(el, find, rail, sub, active, count, chaps);
  draw();
  return store.subscribe(k => { if (k === 'items' || k === 'all') draw(); });
}

/* ============================ Ajout ============================ */
async function startAdd() {
  const source = await new Promise(resolve => {
    let done = false;
    const close = openSheet({
      title: 'Ajouter', onClose: () => { if (!done) resolve(null); },
      content: h('div.toc', [['camera', 'Photographier', 'Un vêtement à plat, sur un fond uni et clair.'], ['gallery', 'Choisir des photos', 'Une ou plusieurs, depuis la photothèque.'], ['basics', 'Cocher mes basiques', 'Sans photo, en une minute.']].map(([v, label, hint]) =>
        h('button', { type: 'button', onclick: () => { done = true; close(); resolve(v); } }, label, h('small', hint)))),
    });
  });
  if (!source) { if (location.hash.endsWith('/ajouter')) history.replaceState(null, '', '#/dressing'); return; }
  if (source === 'basics') {
    if (location.hash.endsWith('/ajouter')) history.replaceState(null, '', '#/dressing');
    (await import('./basics.js')).basicsSheet();
    return;
  }
  const files = await pickImages({ capture: source === 'camera', multiple: source === 'gallery' });
  if (location.hash.endsWith('/ajouter')) history.replaceState(null, '', '#/dressing');
  if (!files.length) return;
  await processQueue(files);
}

async function processQueue(files) {
  const s = store.settings();
  const status = h('p.small.muted');
  const bar = h('div', { style: { width: '0%' } });
  const closeProgress = openSheet({
    title: files.length > 1 ? `${files.length} photos` : 'Un instant',
    content: h('div', h('div.progress', bar), status, h('p.small.muted', 'Vos photos restent sur votre téléphone.')),
  });
  const results = [];
  if (s.advancedRecognition) {
    status.textContent = 'Chargement du modèle de reconnaissance…';
    try { await loadModel(); } catch (e) { toast(e.message, 3500); }
  }
  for (let i = 0; i < files.length; i++) {
    status.textContent = files.length > 1 ? `Photo ${i + 1} sur ${files.length} : détourage et couleurs.` : 'Détourage et couleurs.';
    bar.style.width = `${(i / files.length) * 100}%`;
    try {
      const p = await processPhoto(files[i], { removeBackground: s.removeBackground, ai: s.aiCutout });
      const guess = await recognise(p.analysis, p.canvas, s.advancedRecognition);
      delete p.canvas; // libère la mémoire : l'iPhone en a peu quand on importe beaucoup de photos
      results.push({ p, guess });
    } catch (e) {
      console.error(e);
      toast(`Photo ${i + 1} ignorée : ${e.message}`, 3500);
    }
  }
  bar.style.width = '100%';
  closeProgress();
  if (!results.length) return;
  if (results.length > 1) return batchSheet(results);
  for (let i = 0; i < results.length; i++) {
    const saved = await reviewSheet(results[i], i, results.length);
    if (saved === 'stop') break;
  }
}

const SURE = 0.55; // au-dessus, le type est juste environ quatre fois sur cinq (mesuré sur 118 photos)
const savePiece = (r, v) => store.saveItem({ ...v, image: r.p.image, thumb: r.p.thumb, original: r.p.original, bgRemoved: r.p.analysis.bgRemoved, cutout: r.p.analysis.cutout === 'ia' ? 'ia' : null, source: r.guess.source });

/** Plusieurs photos : une seule liste à vérifier (type et couleur), un seul bouton. Le reste se complète plus tard, sur la fiche. */
function batchSheet(results) {
  const rows = results.map(r => ({ r, category: r.guess.category, color: r.guess.colors[0], second: r.guess.colors[1], url: URL.createObjectURL(r.p.thumb), keep: true, sure: r.guess.confidence >= SURE })).sort((a, b) => a.sure - b.sure); // les types douteux d'abord
  let saved = false;
  const cats = categoriesFor(store.settings().gender), btn = h('button.btn.block', { type: 'button' });
  const label = () => { const n = rows.filter(x => x.keep).length; btn.disabled = !n; btn.textContent = n ? `Enregistrer ${n} vêtement${n > 1 ? 's' : ''}` : 'Rien à enregistrer'; };
  const saveAll = async () => {
    btn.disabled = true;
    const list = rows.filter(x => x.keep);
    let n = 0;
    try {
      for (const x of list) {
        const colors = [x.color, x.second !== x.color ? x.second : null].filter(Boolean), same = x.category === x.r.guess.category && x.color === x.r.guess.colors[0];
        const v = same ? x.r.guess : { ...x.r.guess, ...deriveFromCategory(x.category, colors), category: x.category, colors, name: `${CAT[x.category].one} ${COLOR[x.color].label.toLowerCase()}` };
        const { confidence, others, source, modelError, ...fields } = v;
        await savePiece(x.r, fields); x.keep = false; n++;
      }
      saved = true; toast(`${n} vêtement${n > 1 ? 's ajoutés' : ' ajouté'}`);
    } catch (e) { console.error(e); toast(`${n} enregistré${n > 1 ? 's' : ''} sur ${list.length}. ${e.message}`, 5000); label(); }
    return saved;
  };
  // Les types les plus probables en tête de liste : la correction tient en deux touches
  const typeOptions = (x) => { const near = [x.r.guess.category, ...(x.r.guess.others || [])], opt = (id) => h('option', { value: id }, CAT[id].one); return [h('optgroup', { label: 'Le plus probable' }, near.map(opt)), h('optgroup', { label: 'Autres' }, cats.filter(c => !near.includes(c.id)).map(c => opt(c.id)))]; };
  const show = () => {
    const close = openSheet({
      title: `${rows.length} vêtements`,
      // Fermer par erreur ne doit pas faire perdre les photos analysées
      onClose: async () => {
        if (!saved && rows.some(x => x.keep)) {
          const n = rows.filter(x => x.keep).length;
          if (await confirmSheet({ title: 'Garder ces vêtements ?', message: `${n} vêtement${n > 1 ? 's ne sont' : ' n’est'} pas encore enregistré${n > 1 ? 's' : ''}.`, confirm: 'Enregistrer', cancel: 'Abandonner' })) await saveAll();
        }
        rows.forEach(x => URL.revokeObjectURL(x.url));
      },
      content: h('div', h('p.small.muted', { style: { marginTop: 0 } }, 'Vérifiez le type et la couleur. Marque, taille et matière pourront être complétées plus tard.'),
        rows.map(x => {
          const flag = x.sure ? null : h('div.small', { style: { color: 'var(--red)' } }, 'Type à vérifier');
          const row = h('div.batch', h('img', { src: x.url, alt: '' }), h('div.grow',
            h('select.select', { 'aria-label': 'Type', value: x.category, onchange: (e) => { x.category = e.target.value; flag?.remove(); } }, typeOptions(x)),
            h('select.select', { 'aria-label': 'Couleur', value: x.color, onchange: (e) => { x.color = e.target.value; } }, COLORS.map(c => h('option', { value: c.id, selected: c.id === x.color }, c.label))),
            h('div.row', h('span.grow', flag), h('button.link', { type: 'button', onclick: () => { x.keep = false; row.remove(); label(); } }, 'Retirer'))));
          return row;
        }), h('div.sheet-foot', btn)),
    });
    btn.onclick = async () => { if (await saveAll()) close(); };
    label();
  };
  show();
}

/** Fiche de validation : propositions automatiques modifiables. */
function reviewSheet({ p, guess }, index, total) {
  return new Promise(resolve => {
    let done = false;
    let current = p;
    const form = itemForm(guess, { derive: deriveFromCategory, quick: true });
    const img = h('img', { src: URL.createObjectURL(current.image), alt: 'Aperçu' });
    const bgToggle = h('label.row', { style: { marginTop: '10px' } },
      h('span.grow.small', current.analysis.bgDetectable ? 'Fond neutre (détourage)' : 'Détourage impossible : fond trop chargé'),
      h('span.switch', h('input', { type: 'checkbox', checked: current.analysis.bgRemoved, disabled: !current.analysis.bgDetectable, onchange: async (e) => {
        current = await reprocess(current.original, e.target.checked, store.settings().aiCutout);
        URL.revokeObjectURL(img.src);
        img.src = URL.createObjectURL(current.image);
      } }), h('span')));
    const close = openSheet({
      title: `${CAT[guess.category].one}, ${guess.colors.map(c => COLOR[c].label.toLowerCase()).join(' et ')} ?`,
      onClose: () => { URL.revokeObjectURL(img.src); if (!done) resolve(total > 1 ? 'stop' : null); },
      content: h('div',
        h('div.item-hero', img),
        h('p.small.muted', { style: { marginBottom: '22px' } }, guess.confidence < SURE ? 'Le type est à vérifier.' : 'Corrigez si besoin.', guess.modelError ? ` ${guess.modelError}` : null),
        form.el,
        bgToggle,
        h('div.sheet-foot.stack',
          h('button.btn.block', { type: 'button', onclick: async () => {
            const { confidence, others, modelError, ...v } = form.value();
            try { await store.saveItem({ ...v, image: current.image, thumb: current.thumb, original: current.original, bgRemoved: current.analysis.bgRemoved, cutout: current.analysis.cutout === 'ia' ? 'ia' : null, source: guess.source }); }
            catch (e) { toast(`Enregistrement impossible : ${e.message}`, 5000); return; }
            toast(`« ${v.name} » ajouté`);
            done = true; close(); resolve('saved');
          } }, total > 1 && index < total - 1 ? 'Enregistrer et suivant' : 'Enregistrer'),
          h('button.btn.block.ghost', { type: 'button', onclick: () => { done = true; close(); resolve('skip'); } }, total > 1 ? 'Ignorer cette photo' : 'Annuler'),
        ),
      ),
    });
  });
}

/* ============================ Fiche ============================ */
function renderDetail(el, id, setTopbar, ready) {
  document.body.classList.add('poster-on');
  buildDetail(el, id, setTopbar, ready);
  const un = store.subscribe(k => { if (k === 'items' && store.getItem(id)) { fill(el); buildDetail(el, id, setTopbar); } });
  return () => { un(); document.body.classList.remove('poster-on'); statusBar('#FFFFFF'); };
}

function buildDetail(el, id, setTopbar, ready) {
  const item = store.getItem(id);
  if (!item) {
    document.body.classList.remove('poster-on');
    setTopbar({ title: 'Introuvable', back: '#/dressing' });
    el.append(emptyState('Cette pièce n’est plus là.', 'Elle a peut-être été supprimée.', h('button.btn', { type: 'button', onclick: () => (location.hash = '#/dressing') }, 'Retour au dressing')));
    return;
  }
  const at = shown.indexOf(id), near = (d) => (at < 0 || shown.length < 2 ? null : shown[(at + d + shown.length) % shown.length]);
  const turn = (d) => { const to = near(d); if (to) { replaceHash(`#/dressing/${to}`); rerender(d > 0 ? 'next' : 'prev'); } };
  setTopbar({ bar: item.name, back: '#/dressing', actions: [h('button.link', { type: 'button', onclick: () => editSheet(item) }, 'Modifier'),
    near(1) ? h('button.link', { type: 'button', 'aria-label': 'Pièce suivante', style: { minWidth: '44px', textAlign: 'right' }, onclick: () => turn(1) }, h('span.arrow', { 'aria-hidden': 'true' }, '→')) : null] });
  const sold = item.resale?.status === 'vendu', word = le(item);
  const looksBox = h('div'), partners = h('div'), below = h('div');
  const poster = paint(h('section.poster.piece'), PAPER);
  const txt = h('div.poster-txt',
    h('h1.mode', { class: /\S{8,}/.test(word) ? 'long' : '' }, word), h('p.cap', item.name),
    h('div.poster-do', sold ? h('p', 'Pièce vendue : elle n’est plus proposée dans les tenues.') : [
      h('button', { type: 'button', onclick: () => compose(item, looksBox) }, 'Trois tenues avec'),
      h('button', { type: 'button', onclick: () => (location.hash = `#/atelier/composer/${item.id}`) }, 'Composer')]),
    h('button.poster-more', { type: 'button', onclick: () => below.scrollIntoView({ behavior: 'smooth' }) }, 'Voir la fiche'));
  // D'une pièce à l'autre d'un geste, dans l'ordre du catalogue. Les bords restent au geste « retour » de l'iPhone.
  let t0 = null;
  poster.addEventListener('touchstart', (e) => { const p = e.touches[0]; t0 = e.touches.length === 1 && p.clientX > 30 && p.clientX < innerWidth - 30 ? [p.clientX, p.clientY] : null; }, { passive: true });
  poster.addEventListener('touchend', (e) => { if (!t0) return; const p = e.changedTouches[0], dx = p.clientX - t0[0], dy = p.clientY - t0[1]; t0 = null; if (Math.abs(dx) > 56 && Math.abs(dx) > 1.8 * Math.abs(dy)) turn(dx < 0 ? 1 : -1); }, { passive: true });
  poster.append(h('div.veil'), txt);
  const show = (async () => {
    const f = await floating(item), k = ratio(item, f), g = garment(item, f, 'hero-g'), small = ['shoes', 'accessory'].includes(CAT[item.category]?.slot);
    const bg = groundFor(item, f, [PAPER, '#FFFFFF']); paint(poster, bg); statusBar(bg);
    poster.style.setProperty('--k', k); poster.style.setProperty('--w', `min(${small ? 78 : 100}cqw, calc((100cqh - 340px) / ${k}))`);
    g.style.viewTransitionName = 'piece'; g.querySelector('img').alt = item.name;
    poster.prepend(g);
  })();
  ready?.(show);

  const fact = (k, v) => (v ? h('div', h('div.k', k), h('div.v', v)) : null);
  const outfitsWith = store.outfits().filter(o => o.itemIds.includes(item.id));
  const t = tone(item), cpw = costPerWear(item), twins = duplicates().find(g => g.items.some(i => i.id === item.id))?.items.filter(i => i.id !== item.id) || [];
  const safeLink = /^https?:\/\//i.test(item.link || '') ? item.link : null;
  // Calcul différé : la fiche s'affiche d'abord
  setTimeout(() => { if (!partners.isConnected) return; const ps = sold ? [] : bestPartners(item); if (ps.length) partners.append(h('section.section', h('div.section-head', h('h2.h2', 'Avec quoi la porter')), h('div.hscroll', ps.map(p => itemCard(p.item))))); }, 60);
  const lack = [['marque', item.brand], ['taille', item.size], ['matière', item.material], ['coupe', item.fit || ['shoes', 'accessory'].includes(CAT[item.category]?.slot)]].filter(x => !x[1]).map(x => x[0]);

  fill(below,
    h('section.section', h('div.facts',
      fact('Marque', item.brand), fact('Taille', item.size),
      fact('Matière', item.material ? Cap(item.material) : ''), fact('Coupe', item.fit ? Cap(item.fit) : ''),
      fact('Couleurs', (item.colors || []).map(c => COLOR[c]?.label).join(', ')), fact('Teinte', t ? Cap([t.undertone, t.depth, t.chroma].filter((x, i) => !(i === 2 && t.undertone === 'neutre' && /neutre/.test(x))).join(', ')) : ''),
      fact('Saisons', (item.seasons || []).length === 4 ? 'Toutes' : (item.seasons || []).map(s => SEASON[s]?.label).join(', ') || 'Toutes'), fact('Formalité', FORMALITY_LABEL[item.formality]),
      fact('Styles', (item.styles || []).map(s => STYLE[s]?.label).join(', ')), fact('Détails', item.features?.join(', ')),
      item.price ? fact('Prix payé', euro(item.price)) : null,
      item.price ? fact('Coût par utilisation', cpw.cost ? euro(cpw.cost) : 'Après le premier port noté') : null,
      item.purchaseDate ? fact('Acheté le', fmtDate(item.purchaseDate, { day: 'numeric', month: 'long', year: 'numeric' })) : null,
      item.condition ? fact('État', CONDITIONS.find(c => c.id === item.condition)?.label) : null,
      item.composition ? fact('Composition', item.composition) : null,
      fact('Porté', item.wearCount ? `${item.wearCount} fois, le ${fmtDate(item.lastWorn, { day: 'numeric', month: 'long' })}` : 'Pas encore noté')),
      item.notes ? h('p.big', { style: { margin: '34px 0 0' } }, item.notes) : null,
      lack.length ? h('button.text-btn', { type: 'button', style: { marginTop: '16px' }, onclick: () => editSheet(item) }, `Compléter : ${lack.join(', ')}`) : null,
      safeLink ? h('p', { style: { marginTop: '14px' } }, h('a', { href: safeLink, target: '_blank', rel: 'noopener noreferrer', style: { textDecoration: 'underline', textUnderlineOffset: '.3em' } }, 'Voir la page du produit')) : null),
    partners,
    twins.length ? h('section.section', h('div.section-head', h('h2.h2', 'Proche de')), h('div.hscroll', twins.map(x => itemCard(x)))) : null,
    outfitsWith.length ? h('section.section', h('div.section-head', h('h2.h2', 'Dans vos looks')), h('div.look-tiles', outfitsWith.slice(0, 4).map(o => h('div.look-tile', miniLook(o, () => (location.hash = `#/tenues/looks/${o.id}`)), h('div.h3', o.name))))) : null,
    h('section.section.toc',
      sold ? null : h('button', { type: 'button', onclick: () => (location.hash = `#/styliste/${encodeURIComponent(`Comment porter ${item.name} ?`)}/${item.id}`) }, 'Demander au styliste'),
      h('button', { type: 'button', onclick: () => (location.hash = `#/atelier/revente/${item.id}`) }, item.resale?.status ? 'Voir l’annonce' : 'Préparer la revente'),
      h('button', { type: 'button', style: { color: 'var(--danger)' }, onclick: async () => {
        if (!(await confirmSheet({ title: 'Supprimer ce vêtement ?', message: `« ${item.name} » sera retiré du dressing et des looks qui le contiennent. Action définitive.`, confirm: 'Supprimer', danger: true }))) return;
        await store.deleteItem(item.id);
        toast('Vêtement supprimé');
        goBack('#/dressing');
      } }, 'Supprimer')));
  fill(el, poster, looksBox, below);
}

function compose(item, box) {
  const { outfits } = generateOutfits({ anchorId: item.id, count: 3, style: item.styles?.[0] });
  fill(box, h('section.section',
    h('div.section-head', h('h2.h2', 'Trois tenues')),
    outfits.length ? h('div', outfits.map((o, i) => h('div', { style: { marginTop: i ? '64px' : 0 } }, lookCard(o)))) : h('p.muted', 'Ajoutez des pièces complémentaires (haut, bas, chaussures) pour composer une tenue autour de celle-ci.'),
  ));
  box.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function editSheet(item) {
  const form = itemForm(item);
  let current = null, replaced = false;
  const img = h('img', { src: store.photoURL(item, 'image'), alt: '' });
  const canReprocess = !!item.original && !item.demo && !item.drawn;
  let bg = item.bgRemoved !== false;
  let ai = item.cutout === 'ia';
  const redo = async () => {
    try {
      if (ai && bg) toast('Détourage IA en cours…', 8000);
      current = await reprocess(replaced ? current.original : item.original, bg, ai && bg);
      img.src = URL.createObjectURL(current.image);
      if (bg && !current.analysis.bgDetectable) toast('Fond trop chargé pour un détourage propre');
      else if (ai && bg) toast('Détourage IA appliqué');
    } catch (err) { toast(err.message); }
  };
  openSheet({
    title: 'Modifier',
    content: (body, close) => add(body,
      h('div.item-hero', { style: { maxWidth: '260px', margin: '0 auto 12px' } }, img),
      h('button.btn.block.secondary', { type: 'button', style: { marginBottom: '18px' }, onclick: async () => {
        const [f] = await pickImages({ multiple: false }); if (!f) return;
        try { toast('Préparation de la photo…', 8000); const s = store.settings(); current = await processPhoto(f, { removeBackground: s.removeBackground, ai: s.aiCutout }); replaced = true; img.src = URL.createObjectURL(current.image); toast('Nouvelle photo prête. Enregistrez pour la garder.'); } catch (e) { toast(e.message, 4000); }
      } }, item.drawn ? 'Mettre ma photo' : 'Changer la photo'),
      canReprocess ? h('label.row', { style: { marginBottom: '16px' } }, h('span.grow.small', 'Fond neutre (détourage)'),
        h('span.switch', h('input', { type: 'checkbox', checked: bg, onchange: (e) => { bg = e.target.checked; redo(); } }), h('span'))) : null,
      canReprocess ? h('label.row', { style: { marginBottom: '16px' } },
        h('span.grow', h('div.small', 'Détourage IA pour cette pièce'), h('div.tiny.muted', 'Pour les pièces difficiles (semelle translucide, blanc sur blanc). ~45 Mo téléchargés la première fois.')),
        h('span.switch', h('input', { type: 'checkbox', checked: ai, onchange: (e) => { ai = e.target.checked; if (ai) bg = true; redo(); } }), h('span'))) : null,
      form.el,
      h('button.btn.block', { type: 'button', onclick: async () => {
        const patch = { ...form.value(), id: item.id };
        if (current) Object.assign(patch, { image: current.image, thumb: current.thumb, bgRemoved: current.analysis.bgRemoved, cutout: current.analysis.cutout === 'ia' ? 'ia' : null });
        if (replaced) Object.assign(patch, { original: current.original, drawn: false, demo: false });
        await store.saveItem(patch);
        toast('Modifications enregistrées');
        close();
      } }, 'Enregistrer'),
    ),
  });
}
