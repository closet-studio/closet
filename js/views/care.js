// ENTRETIEN DU DRESSING : redécouvrir les pièces délaissées, repérer les doublons, préparer la revente (Vinted).
import { h, icon, toast, openSheet, fill, confirmSheet } from '../ui.js';
import * as store from '../store.js';
import { neglected, duplicates, resaleCandidates, listing, CONDITIONS, euro, owned, costPerWear } from '../insights.js';
import { generateOutfits } from '../stylist.js';
import { lookCard, itemCard, pickItem, emptyState } from '../components.js';
import { getWeather } from '../weather.js';
import { currentSeason, seasonFromTemp } from '../data/catalog.js';

export async function render(el, params, { setTopbar }) {
  const view = { redecouvrir: rediscover, doublons: dupes, revente: params[1] ? sell : resale }[params[0]];
  const draw = () => { fill(el); view(el, params, setTopbar); };
  draw();
  return store.subscribe(k => { if (['items', 'all'].includes(k)) draw(); });
}

/* ---------------- Redécouvrir ---------------- */
let page = 0;
function rediscover(el, _p, setTopbar) {
  setTopbar({ title: 'Redécouvrir', back: '#/atelier' });
  const list = neglected(), noted = store.wornHistory().length;
  if (!list.length) { el.append(emptyState('Rien ne dort dans votre dressing.', 'Toutes vos pièces de ville ont été portées récemment.')); return; }
  const box = h('div.stack'); let weather = null;
  el.append(h('p.muted', noted ? `${list.length} pièces n’ont pas été portées depuis 60 jours ou plus.` : `Aucun port n’est encore noté : la liste suit l’ancienneté dans l’app. Elle deviendra précise en notant vos tenues.`), box);
  const draw = () => {
    const season = weather ? seasonFromTemp(weather.feels) : currentSeason();
    // Priorité aux pièces portables en ce moment
    const order = [...list.filter(x => !x.item.seasons?.length || x.item.seasons.includes(season)), ...list.filter(x => x.item.seasons?.length && !x.item.seasons.includes(season))];
    const slice = order.slice(page, page + 3);
    fill(box, slice.map(({ item, since }) => {
      const st = (store.settings().favoriteStyles || []).find(x => item.styles?.includes(x)) || item.styles?.[0];
      const inSeason = !item.seasons?.length || item.seasons.includes(season);
      const o = generateOutfits({ anchorId: item.id, style: st, temp: inSeason ? weather?.feels ?? null : null, season: inSeason ? season : item.seasons[0], count: 1, seed: item.id }).outfits[0];
      return h('div', h('div', { style: { margin: '56px 0 14px' } }, h('h2.h2', item.name), h('div.small.muted', `${since == null ? 'Jamais noté comme porté' : `Pas porté depuis ${since} jours`}${inSeason ? '' : ', à ressortir à la bonne saison'}`)),
        o ? lookCard(o, { bare: true }) : h('p.muted', 'Aucune tenue cohérente trouvée : il lui manque peut-être un partenaire dans votre dressing.'));
    }), order.length > 3 ? h('button.btn.block.secondary', { type: 'button', style: { marginTop: '18px' }, onclick: () => { page = page + 3 >= order.length ? 0 : page + 3; draw(); window.scrollTo(0, 0); } }, page + 3 >= order.length ? 'Revenir au début' : 'Pièces suivantes') : null);
  };
  if (page >= list.length) page = 0;
  getWeather().then(w => { weather = w; }).catch(() => {}).finally(draw);
}

/* ---------------- Doublons ---------------- */
function dupes(el, _p, setTopbar) {
  setTopbar({ title: 'Doublons', back: '#/atelier' });
  const ignored = new Set(store.settings().notDupes || []), key = (g) => g.items.map(i => i.id).sort().join('|');
  const groups = duplicates().filter(g => !ignored.has(key(g)));
  el.append(h('p.muted', groups.length ? 'Pièces de même type, de même couleur et de matière proche. Comparez l’usure et la coupe avant de décider : deux basiques identiques peuvent être un choix.' : 'Aucun doublon évident.'));
  for (const g of groups) el.append(h('section.section', { style: { marginTop: '26px' } },
    h('div.section-head', h('h2.h2', `${g.items.length} pièces proches`), h('span.small.muted', `ressemblance ${g.score} %`)),
    h('div.hscroll', g.items.map(i => itemCard(i))),
    h('div.row', h('span.grow.small.muted', g.why.join(', ')), h('button.link', { type: 'button', onclick: async () => { await store.saveSettings({ notDupes: [...ignored, key(g)] }); toast('Groupe masqué'); fill(el); dupes(el, _p, setTopbar); } }, 'Ce n’en sont pas'))));
  if (ignored.size) el.append(h('button.link', { type: 'button', style: { marginTop: '18px' }, onclick: async () => { await store.saveSettings({ notDupes: [] }); fill(el); dupes(el, _p, setTopbar); } }, ignored.size > 1 ? `Réafficher les ${ignored.size} groupes masqués` : 'Réafficher le groupe masqué'));
}

/* ---------------- Revente ---------------- */
function resale(el, _p, setTopbar) {
  setTopbar({ title: 'Revente', back: '#/atelier' });
  const all = store.items(), on = all.filter(i => i.resale?.status === 'a-vendre'), sold = all.filter(i => i.resale?.status === 'vendu'), cand = resaleCandidates();
  const go = (i) => (location.hash = `#/atelier/revente/${i.id}`);
  const row = (i, sub, right) => h('button.slot', { type: 'button', onclick: () => go(i) }, h('span.ph', h('img', { src: store.photoURL(i), alt: '' })), h('span.grow', h('div.small', i.name), h('div.tiny.muted', sub)), right ? h('span.small', right) : null, h('span.chev', '›'));
  el.append(h('p.muted', 'L’app prépare l’annonce ; vous la publiez vous-même sur Vinted. Aucun compte n’est relié et rien n’est envoyé.'),
    h('button.btn.block', { type: 'button', onclick: async () => { const i = await pickItem({ title: 'Quelle pièce vendre ?', filter: x => !x.resale?.status }); if (i) go(i); } }, icon('tag'), 'Préparer une annonce'));
  const sec = (t, kids) => h('section.section', h('div.section-head', h('h2.h2', t)), h('div.slots', kids));
  if (on.length) el.append(sec('En vente', on.map(i => row(i, i.resale.at ? `depuis le ${new Date(i.resale.at).toLocaleDateString('fr-FR')}` : '', i.resale.price ? euro(i.resale.price) : ''))));
  if (cand.length) el.append(sec('À envisager', cand.slice(0, 12).map(x => row(x.item, x.why.join(', ')))));
  if (sold.length) el.append(sec(`Vendues, ${euro(sold.reduce((s, i) => s + (i.resale.price || 0), 0))} au total`, sold.map(i => row(i, 'Exclue des tenues', i.resale.price ? euro(i.resale.price) : ''))));
}

function sell(el, params, setTopbar) {
  const it = store.getItem(params[1]);
  setTopbar({ title: 'Annonce', back: '#/atelier/revente' });
  if (!it) { el.append(emptyState('Cette pièce n’est plus là.', 'Elle a peut-être été supprimée.')); return; }
  const v = { condition: it.condition || '', flaws: it.flaws || '', measures: it.measures || '', composition: it.composition || '', size: it.size || '', brand: it.brand || '', price: it.resale?.price || '' };
  const out = h('div'), cpw = costPerWear(it);
  const cur = () => ({ ...it, ...v });
  const field = (k, label, ph, attrs = {}) => h('label.field', h('span', label), h('input.input', { value: v[k], placeholder: ph, ...attrs, oninput: (e) => { v[k] = e.target.value; preview(); } }));
  const preview = () => { const l = listing(cur()); fill(out, h('div.pre', h('b', l.title), '\n\n', l.text), l.missing.length ? h('p.tiny.muted', { style: { marginTop: '8px' } }, `À compléter pour vendre plus vite : ${l.missing.join(', ')}.`) : null); };
  const save = (status = it.resale?.status || null) => store.saveItem({ id: it.id, condition: v.condition, flaws: v.flaws, measures: v.measures, composition: v.composition, size: v.size, brand: v.brand, resale: status || +v.price ? { status, price: +v.price || null, at: it.resale?.at || Date.now() } : null });
  const copy = async () => { const l = listing(cur()); await save(); try { await navigator.clipboard.writeText(`${l.title}\n\n${l.text}`); toast('Annonce copiée : collez-la dans Vinted'); } catch { openSheet({ title: 'Copier le texte', content: h('textarea.textarea', { rows: 12 }, `${l.title}\n\n${l.text}`) }); } };
  const photo = async () => {
    const files = [['photo', it.original || it.image], ['fond-blanc', it.image]].filter(([, b], i, a) => b && a.findIndex(x => x[1] === b) === i).map(([n, b]) => new File([b], `${it.name.replace(/[^\wÀ-ÿ]+/g, '-')}-${n}.jpg`, { type: 'image/jpeg' }));
    if (navigator.canShare?.({ files })) { try { await navigator.share({ files }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    for (const f of files) { const a = h('a', { href: URL.createObjectURL(f), download: f.name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
    toast('Photos enregistrées dans vos téléchargements');
  };
  el.append(h('div.item-hero', { style: { maxWidth: '240px', margin: '0 auto 18px' } }, h('img', { src: store.photoURL(it, 'image'), alt: it.name })), h('h2.h2', { style: { textAlign: 'center', marginBottom: '18px' } }, it.name),
    h('div.two', field('brand', 'Marque', 'Marque', { maxlength: 40 }), field('size', 'Taille', 'M, 42…', { maxlength: 12 })),
    h('div.field', h('span', 'État'), h('div.chips.wrap', CONDITIONS.map(c => h('button.chip' + (v.condition === c.id ? '.on' : ''), { type: 'button', onclick: (e) => { v.condition = c.id; e.currentTarget.parentNode.querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x === e.currentTarget)); preview(); } }, c.label)))),
    field('composition', 'Composition (étiquette)', it.material ? `Ex. 100 % ${it.material}` : 'Ex. 100 % laine', { maxlength: 80 }), field('measures', 'Mesures à plat', 'Aisselle à aisselle 54 cm, longueur 70 cm', { maxlength: 120 }), field('flaws', 'Défauts à signaler', 'Aucun, bouloches légères…', { maxlength: 120 }),
    h('label.field', h('span', 'Votre prix (€)'), h('input.input', { type: 'number', inputmode: 'decimal', min: 0, value: v.price, oninput: (e) => { v.price = e.target.value; } }), h('p.tiny.muted', { style: { marginTop: '6px' } }, `${it.price ? `Payé ${euro(it.price)}${cpw?.cost ? `, soit ${euro(cpw.cost)} par port` : ''}. ` : ''}L’app ne connaît pas les prix du marché : comparez avec des annonces similaires et vendues.`)),
    h('div.eyebrow', { style: { margin: '20px 0 8px' } }, 'Annonce'), out,
    h('div.stack', { style: { marginTop: '18px' } },
      h('button.btn.block', { type: 'button', onclick: copy }, icon('copy'), 'Copier l’annonce'), h('button.btn.block.secondary', { type: 'button', onclick: photo }, icon('share'), 'Exporter les photos'),
      it.resale?.status !== 'a-vendre' ? h('button.btn.block.secondary', { type: 'button', onclick: async () => { await save('a-vendre'); toast('Marquée « à vendre »'); location.hash = '#/atelier/revente'; } }, 'Marquer « à vendre »') : null,
      it.resale?.status !== 'vendu' ? h('button.btn.block.ghost', { type: 'button', onclick: async () => { if (await confirmSheet({ title: 'Marquer comme vendue ?', message: 'Elle ne sera plus proposée dans les tenues. Sa fiche et sa photo sont conservées, et vous pouvez revenir en arrière.', confirm: 'Oui, vendue' })) { await save('vendu'); toast('Marquée vendue'); location.hash = '#/atelier/revente'; } } }, 'Marquer « vendue »') : null,
      it.resale?.status ? h('button.btn.block.ghost', { type: 'button', onclick: async () => { await store.saveItem({ id: it.id, resale: null }); toast('De retour dans le dressing'); location.hash = '#/atelier/revente'; } }, 'Remettre dans le dressing') : null));
  preview();
}
