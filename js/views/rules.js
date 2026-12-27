// RÈGLES DE STYLE : chaque accord de couleurs ou de matières, et le poids de chaque critère, sont consultables et modifiables.
import { h, icon, toast, fill, confirmSheet, iconBtn } from '../ui.js';
import * as store from '../store.js';
import { COLOR, COLORS, MATERIALS } from '../data/catalog.js';
import { COLOR_RULES, MATERIAL_RULES, WEIGHTS, weightOf, pairKey } from '../data/rules.js';

const LEVELS = [[-2, 'À éviter'], [-1, 'Délicat'], [0, 'Neutre'], [1, 'Bon'], [2, 'Excellent']];
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
let tab = 'color', focus = { color: 'marine', material: 'laine' };

export async function render(el, _p, { setTopbar }) {
  const rules = () => store.settings().rules || {};
  // Tableau remplacé en entier : permet aussi de retirer un réglage personnel
  const save = async (key, k, v) => { const cur = { ...rules()[key] }; if (v == null) cur[k] = null; else cur[k] = v; await store.saveSettings({ rules: { [key]: cur }, daily: null }); };
  setTopbar({ title: 'Règles', back: '#/atelier', actions: [iconBtn('refresh', 'Rétablir les règles d’origine', async () => {
    if (!(await confirmSheet({ title: 'Rétablir les règles d’origine ?', message: 'Vos réglages personnels de couleurs, de matières et de poids seront effacés.', confirm: 'Rétablir' }))) return;
    const r = rules(), blank = (o) => Object.fromEntries(Object.keys(o || {}).map(k => [k, null]));
    await store.saveSettings({ rules: { color: blank(r.color), material: blank(r.material), weights: blank(r.weights) }, daily: null }); toast('Règles d’origine rétablies'); draw();
  })] });
  const box = h('div'); el.append(box);
  function draw() {
    const seg = h('div.seg', { style: { marginBottom: '18px' } }, [['color', 'Couleurs'], ['material', 'Matières'], ['weights', 'Critères']].map(([id, l]) => h('button' + (id === tab ? '.on' : ''), { type: 'button', onclick: () => { tab = id; draw(); } }, l)));
    if (tab === 'weights') {
      fill(box, seg, h('p.muted', 'Le poids décide de l’influence de chaque critère dans la note. À 0, il est ignoré.'), Object.entries(WEIGHTS).map(([id, w]) => {
        const val = h('span.small', String(weightOf(id)));
        return h('div.crit', h('div.row', h('span.grow', w.label), weightOf(id) !== w.w ? h('span.tiny.muted', `origine ${w.w}`) : null, val), h('input.range', { type: 'range', min: 0, max: 30, step: 1, value: weightOf(id), 'aria-label': `Poids : ${w.label}`, oninput: (e) => { val.textContent = e.target.value; }, onchange: async (e) => { await save('weights', id, +e.target.value === w.w ? null : +e.target.value); draw(); } }));
      }));
      return;
    }
    const isC = tab === 'color', all = isC ? COLORS.filter(c => c.family === c.id).map(c => c.id) : MATERIALS, base = isC ? COLOR_RULES : MATERIAL_RULES, name = (x) => (isC ? COLOR[x].label : cap(x)), cur = focus[tab], mine = rules()[tab] || {};
    const rows = all.filter(x => x !== cur || !isC).map(x => { const k = pairKey(cur, x); return { x, k, v: mine[k] ?? base[k]?.v ?? null, why: base[k]?.why, custom: mine[k] != null }; }).sort((a, b) => (b.v ?? -9) - (a.v ?? -9));
    fill(box, seg, h('p.muted', isC ? 'Choisissez une couleur, puis ajustez ses accords. Les nuances (cognac, taupe…) suivent la règle de leur famille.' : 'Choisissez une matière, puis ajustez ses accords.'),
      h('div.chips', { style: { marginBottom: '10px' } }, all.map(x => h('button.chip' + (x === cur ? '.on' : ''), { type: 'button', onclick: () => { focus[tab] = x; draw(); } }, isC ? h('span.dot', { style: { background: COLOR[x].hex } }) : null, name(x)))),
      rows.map(r => h('div.crit', h('div.row', isC ? h('span.dot', { style: { background: COLOR[r.x].hex, width: '18px', height: '18px' } }) : null, h('span.grow', name(r.x)),
        h('select.select', { 'aria-label': `${name(cur)} avec ${name(r.x)}`, style: { width: '132px', height: '40px' }, value: r.v == null ? '' : String(r.v), onchange: async (e) => { const v = e.target.value === '' ? null : +e.target.value; await save(tab, r.k, v === (base[r.k]?.v ?? null) ? null : v); draw(); } }, base[r.k] ? null : h('option', { value: '' }, isC ? 'Calculé' : 'Neutre'), LEVELS.map(([v, l]) => h('option', { value: String(v) }, l)))),
      h('p.small.muted', r.custom ? `Votre règle.${base[r.k] ? ` Origine : ${LEVELS.find(l => l[0] === base[r.k].v)[1].toLowerCase()}.` : ''}` : r.why ? `${cap(r.why)}.` : isC ? 'Pas de règle écrite : calculé d’après l’écart de teinte et de saturation.' : 'Pas de règle écrite.'))));
  }
  draw();
  void icon;
}
