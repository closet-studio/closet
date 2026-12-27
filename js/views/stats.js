// STATISTIQUES : uniquement des chiffres réels (fiches et tenues notées comme portées).
import { h, icon, toast, openSheet, fill } from '../ui.js';
import * as store from '../store.js';
import { CAT, COLOR, STYLE } from '../data/catalog.js';
import { stats, owned, euro } from '../insights.js';
import { emptyState } from '../components.js';

export async function render(el, _p, { setTopbar }) {
  setTopbar({ title: 'Statistiques', back: '#/atelier' });
  const draw = () => { fill(el); build(el); };
  draw();
  return store.subscribe(k => { if (['items', 'calendar', 'all'].includes(k)) draw(); });
}
const bars = (rows, max = 6) => { const top = rows.slice(0, max), m = top[0]?.[1] || 1; return h('div', top.map(([l, n, sub]) => h('div.hbar', h('span', l), h('span.track', h('i', { style: { width: `${n / m * 100}%` } })), h('span', sub || n)))); };
const section = (t, ...kids) => h('section.section', h('div.section-head', h('h2.h2', t)), ...kids);
const line = (i, right, sub) => h('button.slot', { type: 'button', onclick: () => (location.hash = `#/dressing/${i.id}`) },
  h('span.ph', h('img', { src: store.photoURL(i), alt: '' })), h('span.grow', h('div.small', i.name), sub ? h('div.tiny.muted', sub) : null), h('span.small', right));

function build(el) {
  const s = stats();
  if (!s.total) { el.append(emptyState('Rien à compter pour l’instant.', 'Les statistiques apparaîtront avec vos premières pièces.')); return; }
  const kpi = (n, l) => h('div', h('div.n', n), h('div.small.muted', l));
  el.append(h('div.kpis', kpi(s.total, 'pièces'), s.days ? [kpi(s.days, `jour${s.days > 1 ? 's' : ''} de tenue noté${s.days > 1 ? 's' : ''}`), kpi(`${Math.round(s.worn / s.total * 100)} %`, 'du dressing déjà porté')] : null, s.priced ? kpi(euro(s.value), `valeur d’achat, ${s.priced} pièce${s.priced > 1 ? 's' : ''} renseignée${s.priced > 1 ? 's' : ''}`) : null));
  if (!s.days) el.append(h('p.muted', { style: { marginTop: '16px' } }, 'Touchez « Porter aujourd’hui » sur une tenue : les ports, les pièces favorites et le coût par utilisation se rempliront d’eux-mêmes.'));

  // Coût par utilisation
  el.append(section('Coût par utilisation', s.cpw.length
    ? h('div.slots', s.cpw.slice(0, 5).map(x => line(x.item, euro(x.cost), `${euro(x.item.price)} pour ${x.item.wearCount} port${x.item.wearCount > 1 ? 's' : ''}`)), s.cpw.length > 6 ? h('p.small.muted', { style: { margin: '14px 0 4px' } }, 'Les moins amorties') : null, s.cpw.length > 6 ? s.cpw.slice(-3).reverse().map(x => line(x.item, euro(x.cost), `${euro(x.item.price)} pour ${x.item.wearCount} port${x.item.wearCount > 1 ? 's' : ''}`)) : null)
    : h('p.muted', s.priced ? 'Il manque des ports notés sur les pièces dont le prix est renseigné.' : 'Prix d’achat divisé par le nombre de ports. Renseignez quelques prix pour commencer.'),
  s.missing.prix ? h('button.btn.block.secondary', { type: 'button', style: { marginTop: '14px' }, onclick: priceSheet }, icon('tag'), `Renseigner des prix (${s.missing.prix} manquants)`) : null));

  if (s.top.length) el.append(section('Les plus portées', h('div.slots', s.top.slice(0, 6).map(i => line(i, `${i.wearCount} fois`)))));
  el.append(section('Par type', bars(s.cats.map(([c, n]) => [CAT[c].label, n]), 8)));
  const dots = h('div.strip', { role: 'img', 'aria-label': 'Répartition des couleurs' }, s.colors.map(([c, n]) => h('i', { style: { background: COLOR[c].hex, width: `${n / s.total * 100}%` }, title: `${COLOR[c].label} : ${n}` })));
  el.append(section('Couleurs', dots, h('div', { style: { marginTop: '12px' } }, bars(s.colors.map(([c, n]) => [COLOR[c].label, n, `${Math.round(n / s.total * 100)} %`]), 6))));
  el.append(section('Matières', bars(s.materials.map(([m, n]) => [m.charAt(0).toUpperCase() + m.slice(1), n]), 7)));
  el.append(section('Styles', bars(s.styles.map(([x, n]) => [STYLE[x]?.label || x, n]), 7), h('p.tiny.muted', { style: { marginTop: '8px' } }, 'Une pièce peut compter dans plusieurs styles.')));
  if (s.brands.length) el.append(section('Marques', bars(s.brands, 8)));
  el.append(section('Fiches à compléter', h('p.muted', `Coupe manquante sur ${s.missing.coupe} vêtements, taille sur ${s.missing.taille} pièces, matière sur ${s.missing.matiere}. La coupe compte dans la note des tenues.`)));
}

/** Saisie rapide des prix, pièce après pièce. */
function priceSheet() {
  const list = owned().filter(i => !(i.price > 0));
  openSheet({ title: 'Prix d’achat', content: (b, close) => {
    const inputs = new Map();
    b.append(h('p.small.muted', 'Laissez vide ce que vous ne savez pas. Rien n’est estimé à votre place.'),
      h('div.slots', list.map(i => { const x = h('input.input', { type: 'number', inputmode: 'decimal', min: 0, placeholder: '€', 'aria-label': `Prix de ${i.name}`, style: { width: '96px' } }); inputs.set(i.id, x); return h('div.slot', h('span.ph', h('img', { src: store.photoURL(i), alt: '', loading: 'lazy' })), h('span.grow.small', i.name), x); })),
      h('div', { style: { position: 'sticky', bottom: '0', padding: '14px 0 4px', background: 'var(--cream)' } }, h('button.btn.block', { type: 'button', onclick: async () => {
        const vals = [...inputs].map(([id, x]) => [id, parseFloat(x.value)]).filter(([, v]) => v > 0);
        close(); for (const [id, price] of vals) await store.saveItem({ id, price });
        toast(vals.length ? `${vals.length} prix enregistré${vals.length > 1 ? 's' : ''}` : 'Aucun prix saisi');
      } }, 'Enregistrer')));
  } });
}
