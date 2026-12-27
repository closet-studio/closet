// STUDIO : composition libre. Glisser une pièce depuis le bas, la déplacer, la redimensionner ; note calculée en direct.
import { h, icon, iconBtn, toast, openSheet, fill } from '../ui.js';
import * as store from '../store.js';
import { CAT } from '../data/catalog.js';
import { layout, naturalSize, pieceImage, applyCutout } from '../board.js';
import { orderedPieces, analysisSheet } from '../components.js';
import { scoreOutfit, contextOf } from '../score.js';

const st = { spots: {}, id: null, name: '', style: null, ctx: null, z: 1 };
const GROUPS = [['top', 'Hauts'], ['bottom', 'Bas'], ['outer', 'Vestes'], ['shoes', 'Chaussures'], ['accessory', 'Accessoires'], ['onepiece', 'Robes'], ['suit', 'Costumes']];
let group = 'top';

export function openStudio(o) {
  const pieces = orderedPieces(o), spots = o.layout && pieces.every(p => o.layout[p.it.id]) ? { ...o.layout } : Object.fromEntries(layout(pieces).map((s, i) => [s.it.id, { x: s.x, y: s.y, w: s.w, h: s.h, z: i + 1 }]));
  Object.assign(st, { spots, id: o.id || null, name: o.name || '', style: o.style || null, ctx: o.ctx || null, z: pieces.length + 1 });
  location.hash = '#/atelier/studio';
}

export async function render(el, _p, { setTopbar }) {
  for (const id of Object.keys(st.spots)) if (!store.getItem(id)) delete st.spots[id];
  let sel = null;
  setTopbar({ title: 'Studio', back: '#/atelier', actions: [iconBtn('trash', 'Vider la planche', () => { st.spots = {}; st.id = null; st.name = ''; sel = null; draw(); })] });
  const board = h('div.studio-board', { 'aria-label': 'Planche de composition' }), bar = h('div.toolbar'), info = h('div'), chips = h('div.chips'), tray = h('div.tray');
  const items = () => Object.keys(st.spots).map(store.getItem).filter(Boolean);
  const look = () => ({ id: st.id, name: st.name || 'Mon look', itemIds: Object.keys(st.spots), style: st.style, ctx: st.ctx, layout: { ...st.spots } });
  const clampSpot = (s) => { s.x = Math.max(-s.w * 0.4, Math.min(100 - s.w * 0.6, s.x)); s.y = Math.max(-s.h * 0.4, Math.min(100 - s.h * 0.6, s.y)); return s; };

  function draw() { drawBoard(); drawBar(); drawInfo(); drawTray(); }
  function place(node, s) { Object.assign(node.style, { left: `${s.x}%`, top: `${s.y}%`, width: `${s.w}%`, height: `${s.h}%`, zIndex: s.z }); }
  function drawBoard() {
    const its = items();
    fill(board, its.length ? null : h('p.small.muted', { style: { position: 'absolute', inset: '42% 30px auto', textAlign: 'center' } }, 'Touchez une pièce ci-dessous, ou faites-la glisser ici.'),
      its.map(it => {
        const s = st.spots[it.id], node = h('div.pc' + (sel === it.id ? '.sel' : ''), { role: 'button', tabindex: 0, 'aria-label': `${it.name}. Flèches pour déplacer, plus et moins pour redimensionner`, onkeydown: (e) => key(e, it.id) }, pieceImage(it, 'image', it.name));
        place(node, s); applyCutout(node, it);
        node.addEventListener('pointerdown', (e) => drag(e, node, it.id, 'move'));
        if (sel === it.id) { const g = h('span.grip', { 'aria-hidden': 'true' }); g.addEventListener('pointerdown', (e) => drag(e, node, it.id, 'size')); node.append(g); }
        return node;
      }));
  }
  function key(e, id) {
    const s = st.spots[id], m = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] }[e.key];
    if (m) { s.x += m[0]; s.y += m[1]; } else if (['+', '-'].includes(e.key)) scale(id, e.key === '+' ? 1.08 : 1 / 1.08, false);
    else if (['Delete', 'Backspace'].includes(e.key)) { remove(id); return; } else if (e.key === 'Enter') sel = id; else return;
    e.preventDefault(); clampSpot(s); sel = id; drawBoard(); drawBar(); board.querySelector('.sel')?.focus();
  }
  /** Sélectionne sans recréer l'élément : le geste en cours sur l'écran tactile n'est pas interrompu. */
  function select(node, id) {
    board.querySelectorAll('.sel').forEach(n => { n.classList.remove('sel'); n.querySelector('.grip')?.remove(); });
    node.classList.add('sel');
    const g = h('span.grip', { 'aria-hidden': 'true' }); g.addEventListener('pointerdown', (e) => drag(e, node, id, 'size')); node.append(g);
  }
  function scale(id, k, redraw = true) { const s = st.spots[id], w = Math.max(8, Math.min(95, s.w * k)), r = w / s.w; s.x -= (w - s.w) / 2; s.y -= s.h * (r - 1) / 2; s.w = w; s.h *= r; clampSpot(s); if (redraw) drawBoard(); }
  function remove(id) { delete st.spots[id]; sel = null; draw(); }

  function drag(e, node, id, mode) {
    e.preventDefault(); e.stopPropagation();
    const rect = board.getBoundingClientRect(), s = st.spots[id], o = { ...s }, sx = e.clientX, sy = e.clientY; let moved = false;
    if (sel !== id) { sel = id; s.z = ++st.z; select(node, id); drawBar(); }
    const mv = (ev) => {
      const dx = (ev.clientX - sx) / rect.width * 100, dy = (ev.clientY - sy) / rect.height * 100; moved ||= Math.abs(dx) + Math.abs(dy) > 0.8;
      if (mode === 'move') { s.x = o.x + dx; s.y = o.y + dy; } else { const k = Math.max(8 / o.w, Math.min(95 / o.w, 1 + (dx / o.w + dy / o.h) / 2)); s.w = o.w * k; s.h = o.h * k; }
      clampSpot(s); place(node, s);
    };
    const up = (ev) => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      if (mode === 'move' && moved && (ev.clientY > rect.bottom + 30 || ev.clientY < rect.top - 60)) { remove(id); toast('Pièce retirée'); }
    };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  }
  function drop(it, cx = 50, cy = 50) { const n = naturalSize(it); st.spots[it.id] = clampSpot({ x: cx - n.w / 2, y: cy - n.h / 2, ...n, z: ++st.z }); sel = it.id; draw(); }
  function freeSpot() { const n = Object.keys(st.spots).length; return [[30, 30], [70, 30], [30, 72], [70, 72], [50, 50], [20, 50], [80, 50]][n % 7]; }

  function drawBar() {
    const it = sel && store.getItem(sel);
    fill(bar, it ? [iconBtn('plus', 'Agrandir', () => scale(sel, 1.12)),
      h('button.icon-btn', { type: 'button', 'aria-label': 'Réduire', onclick: () => scale(sel, 1 / 1.12) }, h('span', { style: { fontSize: '22px', lineHeight: 1 } }, '−')),
      iconBtn('layers', 'Mettre derrière', () => { const zs = Object.values(st.spots).map(s => s.z); st.spots[sel].z = Math.min(...zs) - 1; const m = Math.min(...Object.values(st.spots).map(s => s.z)); if (m < 0) Object.values(st.spots).forEach(s => { s.z -= m; }); drawBoard(); }),
      iconBtn('trash', 'Retirer de la planche', () => remove(sel))] : h('span.tiny.muted', { style: { alignSelf: 'center' } }, items().length ? 'Touchez une pièce pour l’ajuster.' : ''));
  }
  function drawInfo() {
    const its = items(), sc = its.length >= 2 ? scoreOutfit(its, contextOf(look())) : null;
    fill(info, sc ? h('div.look-head', { style: { marginTop: '4px' } }, h('div.grow', h('div.small', sc.criteria.find(c => c.id === 'couleurs')?.why[0] || ''), sc.penalties[0] ? h('div.small.muted', sc.penalties[0].msg) : null),
      h('button.score-pill', { type: 'button', 'aria-label': 'Voir l’analyse', onclick: () => analysisSheet(look()) }, h('b', sc.total), h('span', sc.verdict))) : null,
      its.length >= 2 ? h('button.btn.block', { type: 'button', style: { marginTop: '12px' }, onclick: save }, icon('check'), st.id ? 'Mettre à jour le look' : 'Enregistrer ce look') : null);
  }
  function drawTray() {
    const all = store.items().filter(i => i.resale?.status !== 'vendu');
    fill(chips, GROUPS.filter(([s]) => all.some(i => CAT[i.category].slot === s)).map(([s, l]) => h('button.chip' + (s === group ? '.on' : ''), { type: 'button', onclick: () => { group = s; tray.scrollLeft = 0; drawTray(); } }, l)));
    fill(tray, all.filter(i => CAT[i.category].slot === group).map(it => {
      const used = !!st.spots[it.id];
      const c = h('button.cell' + (used ? '.used' : ''), { type: 'button', 'aria-label': used ? `${it.name}, déjà sur la planche` : `Ajouter ${it.name}` }, h('img', { src: store.photoURL(it), alt: '', draggable: 'false', loading: 'lazy' }));
      let ghost = null, start = null, dragged = false;
      c.addEventListener('click', () => { if (dragged) { dragged = false; return; } if (used) remove(it.id); else drop(it, ...freeSpot()); });
      // Glisser vers le haut : la pièce suit le doigt (le défilement horizontal du tiroir reste possible)
      c.addEventListener('pointerdown', (e) => {
        if (used) return; start = [e.clientX, e.clientY]; dragged = false;
        const mv = (ev) => {
          const dx = ev.clientX - start[0], dy = ev.clientY - start[1];
          if (!ghost && Math.hypot(dx, dy) > 10 && (ev.pointerType === 'mouse' || Math.abs(dy) > Math.abs(dx))) { ghost = h('div.ghost-pc', h('img', { src: store.photoURL(it), alt: '' })); document.body.append(ghost); dragged = true; }
          if (ghost) { ghost.style.left = `${ev.clientX}px`; ghost.style.top = `${ev.clientY}px`; }
        };
        const up = (ev) => {
          window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
          if (ghost) { ghost.remove(); ghost = null; const r = board.getBoundingClientRect(); if (ev.type === 'pointerup' && ev.clientX > r.left && ev.clientX < r.right && ev.clientY > r.top && ev.clientY < r.bottom) drop(it, (ev.clientX - r.left) / r.width * 100, (ev.clientY - r.top) / r.height * 100); }
        };
        window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
      });
      return c;
    }));
  }
  function save() {
    const input = h('input.input', { value: st.name, placeholder: 'Ex. Dîner du vendredi', maxlength: 50 });
    openSheet({ title: 'Nom du look', content: (b, close) => b.append(h('label.field', h('span', 'Nom'), input), h('button.btn.block', { type: 'button', onclick: async () => {
      const { wearingAdvice } = await import('../advice.js');
      const o = await store.saveOutfit({ ...look(), id: st.id && store.getOutfit(st.id) ? st.id : undefined, name: input.value.trim() || 'Mon look', roles: undefined, explanation: wearingAdvice(items(), contextOf(look()), 4), source: 'studio' });
      close(); st.spots = {}; st.id = null; toast('Look enregistré'); location.hash = `#/tenues/looks/${o.id}`;
    } }, 'Enregistrer')) });
  }
  board.addEventListener('pointerdown', (e) => { if (e.target === board && sel) { sel = null; drawBoard(); drawBar(); } });
  el.append(board, bar, h('div', { style: { marginTop: '8px' } }, chips), tray, info);
  draw();
}
