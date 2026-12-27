// BASIQUES : cocher ce que l'on possède déjà, sans photo. Rien n'est ajouté sans être coché par l'utilisateur.
// Chaque pièce reçoit un dessin simple, à remplacer par une vraie photo quand on veut (fiche › Modifier).
import { h, fill, openSheet, toast } from '../ui.js';
import * as store from '../store.js';
import { deriveFromCategory } from '../recognition.js';
import { drawPiece, drawnImages } from '../data/demo.js';

const B = (cat, color, name, extra = {}) => ({ cat, color, name, ...extra });
const GROUPS = [
  ['Hauts', [
    B('tshirt', 'blanc', 'T-shirt blanc'), B('tshirt', 'noir', 'T-shirt noir'), B('tshirt', 'marine', 'T-shirt marine'),
    B('chemise', 'blanc', 'Chemise blanche'), B('chemise', 'bleu-ciel', 'Chemise bleu ciel'), B('polo', 'marine', 'Polo marine', { sex: 'h' }),
    B('top', 'noir', 'Top noir', { sex: 'f' }), B('blouse', 'ecru', 'Blouse écrue', { sex: 'f' }),
    B('pull', 'marine', 'Pull marine'), B('pull', 'gris-clair', 'Pull gris clair'), B('pull', 'ecru', 'Pull écru'), B('sweat', 'gris-clair', 'Sweat gris', { material: 'coton' }),
  ]],
  ['Bas et robes', [
    B('jean', 'denim', 'Jean bleu'), B('jean', 'noir', 'Jean noir'), B('pantalon', 'beige', 'Chino beige'), B('pantalon', 'marine', 'Chino marine', { sex: 'h' }),
    B('pantalon', 'noir', 'Pantalon noir'), B('pantalon', 'anthracite', 'Pantalon gris', { material: 'laine' }), B('short', 'beige', 'Short beige'),
    B('jupe', 'noir', 'Jupe midi noire', { sex: 'f' }), B('robe', 'noir', 'Robe midi noire', { sex: 'f' }),
  ]],
  ['Vestes et manteaux', [
    B('veste', 'marine', 'Blazer marine', { material: 'laine' }), B('veste', 'noir', 'Blazer noir', { material: 'laine', sex: 'f' }), B('veste', 'denim', 'Veste en jean', { material: 'denim' }),
    B('manteau', 'camel', 'Manteau camel'), B('manteau', 'marine', 'Manteau marine'), B('manteau', 'noir', 'Manteau noir'),
  ]],
  ['Chaussures et ceintures', [
    B('baskets', 'blanc', 'Baskets blanches', { material: 'cuir' }), B('chaussures', 'marron', 'Mocassins marron'), B('chaussures', 'noir', 'Chaussures noires'),
    B('bottes', 'marron', 'Bottines marron'), B('bottes', 'noir', 'Bottines noires'), B('escarpins', 'noir', 'Escarpins noirs', { sex: 'f' }), B('ballerines', 'noir', 'Ballerines noires', { sex: 'f' }),
    B('accessoire', 'marron', 'Ceinture en cuir marron', { material: 'cuir' }), B('accessoire', 'noir', 'Ceinture en cuir noir', { material: 'cuir' }),
  ]],
];

export function basicsSheet(done) {
  const g = store.settings().gender, hide = g === 'homme' ? 'f' : g === 'femme' ? 'h' : null;
  const picked = new Map(), save = h('button.btn.block', { type: 'button', disabled: true });
  const label = () => { save.disabled = !picked.size; save.textContent = picked.size ? `Ajouter ${picked.size} pièce${picked.size > 1 ? 's' : ''}` : 'Cochez vos vêtements'; };
  label();
  const has = (b) => store.items().some(i => i.name === b.name);
  const close = openSheet({ title: 'Qu’avez-vous déjà ?', content: (body) => {
    fill(body, h('p.small.muted', { style: { marginTop: 0 } }, 'Touchez seulement ce que vous possédez. Un dessin remplace la photo ; vous pourrez mettre la vraie plus tard.'),
      GROUPS.map(([title, list]) => {
        const vis = list.filter(b => b.sex !== hide || !hide).filter(b => !has(b));
        return vis.length ? h('section', h('div.eyebrow', title), h('div.basics', vis.map(b => {
          const btn = h('button.basic', { type: 'button', 'aria-pressed': 'false', onclick: () => { picked.has(b.name) ? picked.delete(b.name) : picked.set(b.name, b); btn.classList.toggle('on', picked.has(b.name)); btn.setAttribute('aria-pressed', String(picked.has(b.name))); label(); } },
            h('img', { src: drawPiece(b, 200).toDataURL('image/jpeg', 0.8), alt: '' }), b.name);
          return btn;
        }))) : null;
      }), h('div.sheet-foot', save));
  } });
  save.onclick = async () => {
    save.disabled = true;
    const n = picked.size;
    for (const b of picked.values()) {
      const { image, thumb } = await drawnImages(b), d = deriveFromCategory(b.cat, [b.color]);
      await store.saveItem({ ...d, material: b.material || d.material, category: b.cat, colors: [b.color], name: b.name, brand: '', size: '', features: ['Uni'], notes: '', image, thumb, original: image, drawn: true, source: 'coché à la main' });
    }
    close(); toast(`${n} pièce${n > 1 ? 's ajoutées' : ' ajoutée'}`); done?.();
  };
}
