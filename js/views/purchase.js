// AVANT D'ACHETER : ce qu'une pièce envisagée apporterait au dressing réel, simulé par le moteur de tenues.
import { h, icon, toast, fill, pickImages, confirmSheet } from '../ui.js';
import * as store from '../store.js';
import { categoriesFor, CAT, COLORS, COLOR, MATERIALS, FITS, STYLES, STYLE, FORMALITY_LABEL } from '../data/catalog.js';
import { deriveFromCategory, recognise } from '../recognition.js';
import { processPhoto, blobToDataURL, dataURLToBlob } from '../images.js';
import { measureBlob } from '../measure.js';
import { boardEl } from '../board.js';
import { profile } from '../personal.js';
import { sizeFor } from '../fit.js';
import { evaluatePurchase, euro } from '../insights.js';

const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
const fresh = () => ({ name: '', category: 'pull', colors: [], material: '', fit: '', styles: [], formality: null, price: '', wears: '', image: null, thumb: null, m: null });
let d = fresh(), wishId = null;
const wishes = () => store.settings().wishlist || [];

export async function render(el, _p, { setTopbar }) {
  setTopbar({ title: 'Avant d’acheter', back: '#/atelier' });
  const box = h('div'), result = h('div'), list = h('div'); el.append(box, result, list);
  const touched = new Set();
  let busy = false;

  function form() {
    const select = (key, opts, label) => h('label.field', h('span', label), h('select.select', { value: d[key] || '', onchange: (e) => { d[key] = e.target.value; touched.add(key); if (key === 'category') { wishId = null; form(); } } }, opts.map(([v, l]) => h('option', { value: v }, l))));
    const num = (key, label, ph) => h('label.field', h('span', label), h('input.input', { type: 'number', inputmode: 'decimal', min: 0, value: d[key], placeholder: ph, oninput: (e) => { d[key] = e.target.value; } }));
    const sw = h('div.swatches'), lab = h('span.small.muted', COLOR[d.colors[0]]?.label || 'À choisir');
    const drawSw = () => { lab.textContent = COLOR[d.colors[0]]?.label || 'À choisir'; fill(sw, COLORS.map(c => h('button.swatch' + (d.colors[0] === c.id ? '.on' : ''), { type: 'button', 'aria-label': c.label, title: c.label, style: { background: c.hex }, onclick: () => { d.colors = [c.id]; drawSw(); } }))); };
    drawSw();
    const st = h('div.chips.wrap'), drawSt = () => fill(st, STYLES.map(s => h('button.chip' + (d.styles.includes(s.id) ? '.on' : ''), { type: 'button', 'aria-pressed': String(d.styles.includes(s.id)), onclick: () => { d.styles = d.styles.includes(s.id) ? d.styles.filter(x => x !== s.id) : [...d.styles, s.id]; drawSt(); } }, s.label)));
    drawSt();
    fill(box,
      h('p.muted', 'Décrivez la pièce qui vous tente. L’app simule des tenues avec votre vrai dressing et vous dit ce qu’elle changerait. L’analyse de la photo reste sur votre appareil.'),
      d.thumb ? h('div.item-hero', { style: { maxWidth: '220px', margin: '0 auto 14px' } }, h('img', { src: store.photoURL({ id: `achat-${d.stamp}`, image: d.image, thumb: d.thumb }, 'image'), alt: 'Pièce envisagée' })) : null,
      h('button.btn.block.secondary', { type: 'button', style: { marginBottom: '18px' }, onclick: photo }, icon('image'), d.thumb ? 'Changer la photo' : 'Ajouter une photo ou une capture'),
      h('label.field', h('span', 'Nom'), h('input.input', { value: d.name, maxlength: 60, placeholder: 'Ex. Blazer marine en laine', oninput: (e) => { d.name = e.target.value; } })),
      select('category', categoriesFor(store.settings().gender).map(c => [c.id, c.one]), 'Type'),
      h('div.field', h('div.row', { style: { marginBottom: '8px' } }, h('span.grow.eyebrow', 'Couleur'), lab), sw),
      h('div.two', select('material', [['', 'Non précisée'], ...MATERIALS.map(m => [m, cap(m)])], 'Matière'), select('fit', [['', 'Non précisée'], ...FITS.map(f => [f, cap(f)])], 'Coupe')),
      h('label.field', h('span', 'Formalité'), h('select.select', { value: d.formality || '', onchange: (e) => { d.formality = +e.target.value || null; } }, h('option', { value: '' }, 'Habituelle pour ce type'), [1, 2, 3, 4, 5].map(n => h('option', { value: n }, FORMALITY_LABEL[n])))),
      h('div.field', h('span', 'Styles (facultatif)'), st),
      h('div.two', num('price', 'Prix (€)', 'Facultatif'), num('wears', 'Ports par an', 'Votre estimation')),
      h('button.btn.block', { type: 'button', onclick: run }, icon('compare'), 'Évaluer cet achat'));
  }
  async function photo() {
    if (busy) return;
    const [f] = await pickImages({ multiple: false }); if (!f) return;
    busy = true; toast('Analyse de la photo sur votre appareil…', 6000);
    try {
      const s = store.settings(), p = await processPhoto(f, { removeBackground: s.removeBackground, ai: s.aiCutout }), g = await recognise(p.analysis, p.canvas, s.advancedRecognition);
      Object.assign(d, { image: p.image, thumb: p.thumb, stamp: Date.now(), category: g.category, colors: g.colors.slice(0, 2), m: await measureBlob(p.thumb, g.colors[0]) });
      if (!touched.has('material')) d.material = g.material || '';
      toast('Vérifiez le type et la couleur : la reconnaissance reste approximative.', 4000);
    } catch (e) { toast(`Photo illisible : ${e.message}`, 4000); }
    busy = false; form();
  }
  function draft() {
    const base = deriveFromCategory(d.category, d.colors);
    return { name: d.name.trim() || `${CAT[d.category].one}${d.colors[0] ? ' ' + COLOR[d.colors[0]].label.toLowerCase() : ''}`, category: d.category, colors: d.colors, material: d.material || '', fit: d.fit || '', styles: d.styles.length ? d.styles : base.styles || [], seasons: base.seasons || [], formality: d.formality || base.formality, price: +d.price || null, image: d.image, thumb: d.thumb, m: d.m && d.m.ref === d.colors[0] ? d.m : null };
  }
  function run() {
    if (!d.colors.length) { toast('Choisissez au moins la couleur'); return; }
    fill(result, h('div.skeleton', { style: { height: '160px', marginTop: '24px' } }));
    setTimeout(() => {
      const r = evaluatePurchase(draft(), { wearsPerYear: +d.wears || null });
      show(r); result.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 30);
  }
  function show(r) {
    const pieces = (o) => o.itemIds.map(id => ({ it: r.pool.find(p => p.id === id), role: o.roles[id] }));
    const strip = (t, kids) => h('section.section', h('div.section-head', h('h2.h2', t)), kids);
    fill(result, h('section.section', h('div.eyebrow', r.it.name), h('h2.display', { style: { margin: '4px 0 6px' } }, r.verdict[0]), h('p', r.verdict[1]),
      h('ul.plain', r.pros.map(t => h('li', t)), r.cons.map(t => h('li', { style: { color: 'var(--danger)' } }, t))),
      ((z) => (z ? h('p.small', { style: { marginTop: '12px' } }, `Votre taille de départ : ${z.size} (${z.why}). Vérifiez le barème de la marque.`) : null))(sizeFor(r.it.category, profile().measures || {}, store.settings().gender === 'femme' ? 'femme' : 'homme')),
      r.cost ? h('p.small', { style: { marginTop: '12px' } }, `Coût par utilisation, selon votre estimation : ${euro(r.cost.one)} la première année, ${euro(r.cost.three)} sur trois ans.`) : h('p.small.muted', { style: { marginTop: '12px' } }, 'Indiquez le prix et un nombre de ports par an pour calculer le coût par utilisation.'),
      h('button.btn.block.secondary', { type: 'button', style: { marginTop: '12px' }, onclick: () => saveWish(r) }, wishId ? 'Mettre à jour dans mes envies' : 'Garder dans mes envies'),
      h('button.btn.block.ghost', { type: 'button', style: { marginTop: '8px' }, onclick: () => { d = fresh(); wishId = null; touched.clear(); form(); fill(result); window.scrollTo({ top: 0, behavior: 'smooth' }); } }, 'Évaluer une autre pièce')),
    r.looks.length ? strip('Tenues qu’elle ouvrirait', h('div.hscroll', r.looks.slice(0, 6).map(o => h('div', { style: { width: '210px' } }, boardEl(pieces(o)), h('div.small', { style: { marginTop: '6px' } }, `${STYLE[o.style].label}, note ${o.harmony}`))))) : null,
    r.looks.length ? h('p.tiny.muted', `« ${r.it.name} » n’est pas dans votre dressing : ces planches sont des simulations. Les autres pièces sont les vôtres.${r.it.thumb ? '' : ' Sans photo, la pièce envisagée apparaît en aplat de couleur.'}`) : null,
    r.twins.length ? strip('Vous possédez déjà', h('div.slots', r.twins.map(t => h('button.slot', { type: 'button', onclick: () => (location.hash = `#/dressing/${t.item.id}`) }, h('span.ph', h('img', { src: store.photoURL(t.item), alt: '' })), h('span.grow', h('div.small', t.item.name), h('div.tiny.muted', t.sim.why.join(', ') || 'rôle proche')), h('span.tiny.muted', `ressemblance ${t.sim.score} %`))))) : null);
  }
  async function saveWish(r) {
    const { image, thumb, m, ...rest } = r.it;
    const w = { ...rest, id: wishId || `envie-${Date.now()}`, at: Date.now(), wears: +d.wears || null, verdict: r.verdict[0], looks: r.looks.length, photo: thumb ? await blobToDataURL(thumb) : null };
    await store.saveSettings({ wishlist: [w, ...wishes().filter(x => x.id !== w.id)].slice(0, 60) });
    wishId = w.id; toast('Ajouté à vos envies'); drawList();
  }
  function drawList() {
    const ws = wishes();
    fill(list, ws.length ? h('section.section', h('div.section-head', h('h2.h2', 'Mes envies')), h('div.slots', ws.map(w => h('div.slot',
      h('span.ph', { style: w.photo ? {} : { background: COLOR[w.colors[0]]?.hex } }, w.photo ? h('img', { src: w.photo, alt: '' }) : null),
      h('button.grow', { type: 'button', style: { border: 0, background: 'none', textAlign: 'left', cursor: 'pointer', padding: '6px 0' }, onclick: async () => {
        const thumb = w.photo ? await dataURLToBlob(w.photo) : null;
        d = { ...fresh(), ...w, price: w.price || '', wears: w.wears || '', image: thumb, thumb, stamp: w.id }; wishId = w.id; form(); fill(result); window.scrollTo({ top: 0, behavior: 'smooth' });
      } }, h('div.small', w.name), h('div.tiny.muted', [w.verdict, `${w.looks} tenues`, w.price ? euro(w.price) : null].filter(Boolean).join(' · '))),
      h('button.icon-btn', { type: 'button', 'aria-label': `Retirer ${w.name} des envies`, onclick: async () => { if (await confirmSheet({ title: 'Retirer cette envie ?', message: w.name, confirm: 'Retirer', danger: true })) { await store.saveSettings({ wishlist: wishes().filter(x => x.id !== w.id) }); if (wishId === w.id) wishId = null; drawList(); } } }, icon('trash')))))) : null);
  }
  form(); drawList();
  if (!store.items().length) fill(result, h('p.muted', 'Votre dressing est vide : la simulation a besoin de vos vêtements.'));
}
