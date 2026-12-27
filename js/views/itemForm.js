// Formulaire de fiche vêtement (création après reconnaissance, ou modification).
import { h, fill } from '../ui.js';
import { categoriesFor, CAT, COLORS, SEASONS, STYLES, MATERIALS, FITS, FORMALITY_LABEL } from '../data/catalog.js';
import { CONDITIONS } from '../insights.js';
import * as store from '../store.js';

/**
 * @param {object} data  valeurs initiales
 * @param {{derive?: (category: string, colors: string[]) => object}} [opts]  recalcul automatique
 *        des champs non modifiés à la main quand le type change (création uniquement)
 * @returns {{el: HTMLElement, value: () => object}}
 */
export function itemForm(data, { derive, quick } = {}) {
  const touched = new Set();
  const redraw = {};
  const v = {
    name: '', category: 'tshirt', brand: '', size: '', colors: [], material: '', fit: '',
    seasons: [], styles: [], formality: 3, features: [], notes: '', ...data,
  };
  v.colors = [...(v.colors || [])];
  v.seasons = [...(v.seasons || [])];
  v.styles = [...(v.styles || [])];

  const input = (key, attrs = {}) => h('input.input', { value: v[key] || '', oninput: (e) => { v[key] = e.target.value; touched.add(key); }, ...attrs });
  const select = (key, options, onchange) => h('select.select', {
    value: v[key] || '', 'data-key': key, onchange: (e) => { v[key] = e.target.value; touched.add(key); onchange?.(); },
  }, options.map(([val, label]) => h('option', { value: val }, label)));

  const multi = (key, options) => {
    const wrap = h('div.chips.wrap');
    const draw = () => fill(wrap, ...options.map(o => h('button.chip' + (v[key].includes(o.id) ? '.on' : ''), {
      type: 'button', onclick: () => { v[key] = v[key].includes(o.id) ? v[key].filter(x => x !== o.id) : [...v[key], o.id]; touched.add(key); draw(); },
    }, o.label)));
    draw();
    redraw[key] = draw;
    return wrap;
  };

  const colorPicker = (idx) => {
    const wrap = h('div.swatches');
    const draw = () => fill(wrap, 
      ...(idx === 1 ? [h('button.swatch' + (!v.colors[1] ? '.on' : ''), { type: 'button', title: 'Aucune', 'aria-label': 'Aucune couleur secondaire', style: { background: 'linear-gradient(135deg,#fff 48%,#1B1B1A 48.500%,#1B1B1A 51.500%,#fff 52%)' }, onclick: () => { v.colors = [v.colors[0]].filter(Boolean); draw(); } })] : []),
      ...COLORS.map(c => h('button.swatch' + (v.colors[idx] === c.id ? '.on' : ''), {
        type: 'button', title: c.label, 'aria-label': c.label, style: { background: c.hex },
        onclick: () => { const cs = [...v.colors]; cs[idx] = c.id; v.colors = cs.filter(Boolean); draw(); label.textContent = labelText(); autoName(); },
      })),
    );
    draw();
    return wrap;
  };
  const labelText = () => v.colors.map(id => COLORS.find(c => c.id === id)?.label).filter(Boolean).join(' · ') || '—';
  const label = h('span.small.muted', labelText());

  const formalityLabel = h('span.small', FORMALITY_LABEL[v.formality]);
  const catHint = h('p.tiny.muted');
  const updateHint = () => { const c = CAT[v.category]; catHint.textContent = c ? `Emplacement dans une tenue : ${{ top: 'haut', bottom: 'bas', shoes: 'chaussures', outer: 'veste / manteau', accessory: 'accessoire', onepiece: 'robe ou combinaison', suit: 'costume' }[c.slot]}` : ''; };
  updateHint();

  const nameInput = input('name', { placeholder: 'Ex. Chemise Oxford bleue', maxlength: 60 });
  const formalityRange = h('input.range', { type: 'range', min: 1, max: 5, step: 1, value: v.formality, oninput: (e) => { v.formality = +e.target.value; formalityLabel.textContent = FORMALITY_LABEL[v.formality]; touched.add('formality'); } });
  const autoLabel = () => `${CAT[v.category].one}${v.colors[0] ? ' ' + COLORS.find(c => c.id === v.colors[0]).label.toLowerCase() : ''}`;
  function autoName() {
    if (!derive || touched.has('name')) return;
    v.name = autoLabel();
    nameInput.value = v.name;
  }
  function onCategory() {
    updateHint();
    if (!derive) return;
    autoName();
    const d = derive(v.category, v.colors);
    for (const k of ['seasons', 'styles']) if (!touched.has(k) && d[k]) { v[k] = d[k]; redraw[k]?.(); }
    if (!touched.has('formality') && d.formality) { v.formality = d.formality; formalityRange.value = d.formality; formalityLabel.textContent = FORMALITY_LABEL[d.formality]; }
    for (const k of ['material', 'fit']) if (!touched.has(k) && d[k] != null) { v[k] = d[k]; const sel = el.querySelector(`select[data-key="${k}"]`); if (sel) sel.value = d[k]; }
  }

  const featuresInput = h('input.input', { value: (v.features || []).join(', '), placeholder: 'Uni, rayures, boutons dorés…', oninput: (e) => { v.features = e.target.value.split(',').map(s => s.trim()).filter(Boolean); } });

  const nameField = h('label.field', h('span', 'Nom'), nameInput);
  const first = [
    quick ? null : nameField,
    h('label.field', h('span', 'Type de vêtement'), select('category', categoriesFor(store.settings().gender).map(c => [c.id, c.one]), onCategory), quick ? null : catHint),
    h('div.field', h('div.row', { style: { marginBottom: '10px' } }, h('span.grow.eyebrow', 'Couleur principale'), label), colorPicker(0)),
  ];
  const rest = [
    quick ? nameField : null,
    h('div.field', h('span.eyebrow', { style: { display: 'block', marginBottom: '6px' } }, 'Couleur secondaire'), colorPicker(1)),
    h('div.two',
      h('label.field', h('span', 'Marque'), input('brand', { placeholder: 'Facultatif', maxlength: 40 })),
      h('label.field', h('span', 'Taille'), input('size', { placeholder: 'M, 42…', maxlength: 12 })),
    ),
    h('div.two',
      h('label.field', h('span', 'Matière'), select('material', [['', '—'], ...MATERIALS.map(m => [m, m.charAt(0).toUpperCase() + m.slice(1)])])),
      h('label.field', h('span', 'Coupe'), select('fit', [['', '—'], ...FITS.map(f => [f, f.charAt(0).toUpperCase() + f.slice(1)])])),
    ),
    h('div.field', h('span.eyebrow', { style: { display: 'block', marginBottom: '6px' } }, 'Saisons'), multi('seasons', SEASONS)),
    h('div.field', h('span.eyebrow', { style: { display: 'block', marginBottom: '6px' } }, 'Styles'), multi('styles', STYLES)),
    h('div.field', h('div.row', h('span.grow.eyebrow', 'Formalité'), formalityLabel),
      formalityRange),
    h('label.field', h('span', 'Motif et détails'), featuresInput),
    h('details.more-fields', { open: !!(v.price || v.purchaseDate || v.condition || v.composition || v.link) }, h('summary', 'Achat et entretien'),
      h('div.two',
        h('label.field', h('span', 'Prix payé (€)'), h('input.input', { type: 'number', inputmode: 'decimal', min: 0, step: 'any', value: v.price ?? '', placeholder: 'Facultatif', oninput: (e) => { const n = parseFloat(e.target.value); v.price = n > 0 ? n : null; } })),
        h('label.field', h('span', 'Acheté le'), h('input.input', { type: 'date', value: v.purchaseDate || '', onchange: (e) => { v.purchaseDate = e.target.value || null; } }))),
      h('label.field', h('span', 'État'), select('condition', [['', '—'], ...CONDITIONS.map(c => [c.id, c.label])])),
      h('label.field', h('span', 'Composition (étiquette)'), input('composition', { placeholder: 'Ex. 80 % laine, 20 % polyamide', maxlength: 80 })),
      h('label.field', h('span', 'Lien du produit'), input('link', { type: 'url', placeholder: 'https://', maxlength: 400 }))),
    h('label.field', h('span', 'Notes'), h('textarea.textarea', { rows: 2, placeholder: 'Ex. à faire retoucher, cadeau…', oninput: (e) => { v.notes = e.target.value; } }, v.notes || '')),
  ];
  // À l'ajout : deux réponses suffisent, le reste est déjà proposé et se complète quand on veut
  const el = h('div', first, quick ? h('details.more-fields', h('summary', 'Compléter la fiche'), rest) : rest);

  return {
    el,
    value: () => ({ ...v, name: v.name.trim() || `${CAT[v.category].one}${v.colors[0] ? ' ' + COLORS.find(c => c.id === v.colors[0]).label.toLowerCase() : ''}` }),
  };
}
