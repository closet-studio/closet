// PASSEPORT STYLISTIQUE : synthèse visuelle du profil et du dressing réel, exportable en image.
import { h, icon, toast, fill } from '../ui.js';
import * as store from '../store.js';
import { COLOR, STYLE, CAT, FORMALITY_LABEL, colorFamily, formalityOf } from '../data/catalog.js';
import { profile, paletteFor, SEASON12, COLOR_SEASONS, MORPHO, silhouetteTips, colorAudit } from '../personal.js';
import { owned, stats } from '../insights.js';
import { tone } from '../colorlab.js';
import { learned, describeFeature, MIN_SIGNALS, bannedPairs, allowPair } from '../taste.js';
import { scoreOutfit, contextOf, colorPair } from '../score.js';
import { materialRule } from '../data/rules.js';
import { generateOutfits } from '../stylist.js';
import { miniLook, itemCard } from '../components.js';

const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');

/** Cinq accords au plus, une même couleur deux fois au maximum. */
function varied(list) { const n = {}; return list.filter(a => (n[a.a] || 0) < 2 && (n[a.b] || 0) < 2 && (n[a.a] = (n[a.a] || 0) + 1, n[a.b] = (n[a.b] || 0) + 1)).slice(0, 5); }

/** Faits calculés, réutilisés par la page et par l'image exportée. */
function facts() {
  const its = owned(), p = profile(), pal = paletteFor(p), s = stats();
  const city = its.filter(i => CAT[i.category].slot !== 'accessory' && !(i.styles?.length && i.styles.every(x => ['sport', 'rando'].includes(x))));
  const ts = city.map(tone).filter(Boolean), share = (fn) => ts.length ? Math.round(ts.filter(fn).length / ts.length * 100) : 0;
  const looks = (store.settings().favoriteStyles || []).slice(0, 3).flatMap(st => generateOutfits({ style: st, count: 1, seed: 'passeport' }).outfits);
  // Accords réellement présents dans le dressing, classés par règle puis par nombre de pièces
  const fam = new Map(); city.forEach(i => { const f = colorFamily(i.colors?.[0]); if (f) fam.set(f, [...(fam.get(f) || []), i]); });
  const fs = [...fam.keys()], accords = [];
  for (let i = 0; i < fs.length; i++) for (let j = i + 1; j < fs.length; j++) { const r = colorPair(fam.get(fs[i])[0], fam.get(fs[j])[0]); if (r?.v >= 2) accords.push({ a: fs[i], b: fs[j], why: r.why, n: Math.min(fam.get(fs[i]).length, fam.get(fs[j]).length), pal: pal ? [fs[i], fs[j]].reduce((n, c) => n + (pal.best.includes(c) ? 1 : pal.avoid.includes(c) ? -1 : 0), 0) : 0 }); }
  const mats = [...new Set(city.map(i => i.material).filter(Boolean))], mp = [];
  for (let i = 0; i < mats.length; i++) for (let j = i + 1; j < mats.length; j++) { const r = materialRule(mats[i], mats[j]); if (r?.v >= 2) mp.push({ a: mats[i], b: mats[j], why: r.why, n: Math.min(...[mats[i], mats[j]].map(m => city.filter(x => x.material === m).length)) }); }
  const form = city.length ? Math.round(city.reduce((a, i) => a + formalityOf(i), 0) / city.length) : null;
  return { its, p, pal, s, looks, warm: share(t => t.undertone === 'chaud'), cold: share(t => t.undertone === 'froid'), dark: share(t => t.L < 30), light: share(t => t.L > 75), accords: varied(accords.sort((x, y) => y.pal - x.pal || y.n - x.n)), mats: mp.sort((x, y) => y.n - x.n).slice(0, 4), form, audit: colorAudit(its, p) };
}

export async function render(el, _p, { setTopbar }) {
  setTopbar({ title: 'Passeport', back: '#/atelier' });
  const draw = () => { fill(el); build(el); };
  draw();
  return store.subscribe(k => { if (['settings', 'items', 'all', 'measures'].includes(k)) draw(); });
}
function build(el) {
  const f = facts(), st = store.settings(), L = learned();
  const swatch = (ids) => h('div.strip', ids.map(c => h('i', { style: { background: COLOR[c].hex, flex: 1 }, title: COLOR[c].label })));
  const duo = (a, b) => h('span', { style: { display: 'flex', flex: 'none' } }, [a, b].map(c => h('i', { style: { width: '26px', height: '40px', background: COLOR[c].hex, boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.06)' } })));
  const link = (t, to) => h('button.link.more', { type: 'button', onclick: () => (location.hash = to) }, t);
  const seasonName = f.p.season ? (f.p.season12 ? SEASON12[f.p.season12].label : COLOR_SEASONS[f.p.season].label) : null;
  el.append(h('article.passport',
    h('div.eyebrow', st.name || 'Passeport stylistique'), h('h2.display', (st.favoriteStyles || []).slice(0, 2).map(x => STYLE[x]?.label).filter(Boolean).join(', ') || 'Style à définir'),
    f.looks[0] ? h('div.two-imgs', f.looks.slice(0, 2).map(o => miniLook(o, () => (location.hash = '#/tenues/generer')))) : null,
    h('section', h('h3.h2', 'Vos couleurs'), f.pal ? [h('p.small.muted', { style: { margin: '4px 0 12px' } }, `${seasonName}. Près du visage :`), swatch(f.pal.best), h('p.small', { style: { marginTop: '10px' } }, f.pal.best.slice(0, 8).map(c => COLOR[c].label.toLowerCase()).join(', ')), h('p.small.muted', { style: { margin: '14px 0 8px' } }, 'À garder loin du visage :'), h('div', { style: { width: '60%' } }, swatch(f.pal.avoid)),
      f.audit?.total ? h('p.small', { style: { marginTop: '12px' } }, `${f.audit.share} % de vos hauts et vestes sont dans votre palette.`) : null] : [h('p.small.muted', 'Colorimétrie non renseignée.'), link('Faire le test', '#/profil/style')]),
    h('section', h('h3.h2', 'Votre dressing en couleurs'), h('div', { style: { margin: '12px 0' } }, h('div.strip', f.s.colors.map(([c, n]) => h('i', { style: { background: COLOR[c].hex, width: `${n / f.s.total * 100}%` } })))),
      h('p.small', `${f.warm} % de tons chauds, ${f.cold} % de froids, le reste neutre. ${f.dark} % de pièces très foncées, ${f.light} % de claires.`)),
    f.accords.length ? h('section', h('h3.h2', 'Vos meilleurs accords'), f.accords.map(a => h('div.row', { style: { padding: '9px 0' } }, duo(a.a, a.b), h('div.grow', h('div.small', `${COLOR[a.a].label} et ${COLOR[a.b].label.toLowerCase()}`), h('div.tiny.muted', cap(a.why) + '.'))))) : null,
    f.mats.length ? h('section', h('h3.h2', 'Vos matières'), f.mats.map(m => h('div', { style: { padding: '9px 0' } }, h('div.small', `${cap(m.a)} et ${m.b}`), h('div.tiny.muted', cap(m.why) + '.')))) : null,
    h('section', h('h3.h2', 'Votre silhouette'), f.p.morpho ? [h('p.small', { style: { marginTop: '8px' } }, `Morphologie ${MORPHO[f.p.morpho].label}. ${MORPHO[f.p.morpho].advice.reco}`)] : [h('p.small.muted', { style: { margin: '8px 0 0' } }, 'Morphologie non renseignée.'), link('La choisir', '#/profil/style')], silhouetteTips(f.p).map(t => h('p.small', t)), f.form ? h('p.small.muted', `Registre moyen de vos vêtements de ville : ${FORMALITY_LABEL[f.form].toLowerCase()}.`) : null),
    h('section', h('h3.h2', 'Ce que vos retours m’ont appris'), L.n < MIN_SIGNALS ? h('p.small.muted', { style: { marginTop: '8px' } }, `${L.n} retour${L.n > 1 ? 's' : ''} sur ${MIN_SIGNALS} nécessaires. Utilisez « J’aime » et « Pas pour moi » sur les tenues.`)
      : [h('p.small', { style: { marginTop: '8px' } }, L.liked.length ? `Vous aimez ${L.liked.slice(0, 5).map(r => describeFeature(r.t, r.v)).join(', ')}.` : 'Pas encore de préférence nette.'), L.disliked.length ? h('p.small', `Vous aimez moins ${L.disliked.slice(0, 5).map(r => describeFeature(r.t, r.v)).join(', ')}.`) : null, L.formalShift ? h('p.small.muted', L.formalShift > 0 ? 'Vous préférez un cran plus habillé.' : 'Vous préférez un cran plus décontracté.') : null],
      bannedPairs().length ? h('div', { style: { marginTop: '16px' } }, h('div.eyebrow', 'Jamais ensemble'), bannedPairs().map(([a, b]) => { const row = h('div.row', { style: { padding: '9px 0' } }, h('span.grow.small', `${a.name} et ${b.name}`), h('button.link.more', { type: 'button', onclick: async () => { await allowPair(a.id, b.id); row.remove(); } }, 'Autoriser')); return row; })) : null),
  ), h('div.stack', { style: { marginTop: '18px' } }, h('button.btn.block', { type: 'button', onclick: () => share(f, seasonName) }, icon('share'), 'Exporter en image'), link('Modifier mon profil', '#/profil/style')));
  if (f.audit?.good.length) el.append(h('section.section', h('div.section-head', h('h2.h2', 'Ce qui vous va le mieux')), h('div.hscroll', f.audit.good.slice(0, 10).map(i => itemCard(i)))));
}

/** Image 1080 × 1920, dessinée sur l'appareil. */
async function share(f, seasonName) {
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1920;
  const x = c.getContext('2d'), st = store.settings(), D = '"Hanken Grotesk", "Helvetica Neue", Arial, sans-serif', S = D;
  x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, 1080, 1920); x.fillStyle = '#1B1B1A';
  const text = (t, y, font, color = '#1B1B1A') => { x.font = font; x.fillStyle = color; const words = t.split(' '); let l = ''; for (const w of words) { if (x.measureText(l + w).width > 920 && l) { x.fillText(l.trim(), 80, y); y += parseInt(font) * 1.3 || 44; l = ''; } l += w + ' '; } x.fillText(l.trim(), 80, y); return y; };
  const size = (n, fam) => `${n}px ${fam}`;
  let y = text(st.name || 'Passeport stylistique', 150, size(34, S), '#595754');
  y = text((st.favoriteStyles || []).slice(0, 2).map(k => STYLE[k]?.label).filter(Boolean).join(', ') || 'Mon style', y + 90, size(84, D)) + 80;
  const strip = (ids, h2, ws) => { let px = 80; ids.forEach((id, i) => { const w = ws ? ws[i] * 920 : 920 / ids.length; x.fillStyle = COLOR[id].hex; x.fillRect(px, y, w + 1, h2); px += w; }); y += h2; };
  if (f.pal) { y = text(`Mes couleurs, ${seasonName}`, y, size(46, D)) + 34; strip(f.pal.best, 170); y = text(f.pal.best.slice(0, 8).map(id => COLOR[id].label.toLowerCase()).join(', '), y + 50, size(30, S), '#595754') + 100; }
  y = text('Mon dressing', y, size(46, D)) + 34; strip(f.s.colors.map(k => k[0]), 110, f.s.colors.map(k => k[1] / f.s.total)); y = text(`${f.s.total} pièces, ${f.warm} % de tons chauds, ${f.cold} % de froids`, y + 50, size(30, S), '#595754') + 100;
  if (f.accords.length) { y = text('Mes accords', y, size(46, D)) + 40; for (const a of f.accords.slice(0, 4)) { x.fillStyle = COLOR[a.a].hex; x.fillRect(80, y, 60, 84); x.fillStyle = COLOR[a.b].hex; x.fillRect(140, y, 60, 84); x.font = size(32, S); x.fillStyle = '#1B1B1A'; x.fillText(`${COLOR[a.a].label} et ${COLOR[a.b].label.toLowerCase()}`, 236, y + 54); y += 108; } y += 60; }
  if (f.mats.length && y < 1640) { y = text('Mes matières', y, size(46, D)) + 54; text(f.mats.slice(0, 3).map(m => `${m.a} et ${m.b}`).join(', '), y, size(32, S)); }
  const blob = await new Promise(r => c.toBlob(r, 'image/png')), file = new File([blob], 'passeport-stylistique.png', { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = h('a', { href: URL.createObjectURL(blob), download: file.name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast('Image enregistrée');
}
export { scoreOutfit, contextOf };
