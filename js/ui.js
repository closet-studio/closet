// Petites briques d'interface : création d'éléments, icônes, feuilles modales, toasts.

/** h('div.card.pad', {onclick}, ...enfants) */
export function h(tag, props, ...children) {
  if (props == null || typeof props !== 'object' || props instanceof Node || Array.isArray(props)) {
    if (props != null) children.unshift(props);
    props = {};
  }
  const [name, ...classes] = tag.split('.');
  const el = document.createElement(name || 'div');
  if (classes.length) el.className = classes.join(' ');
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false || k === 'value') continue;
    if (k === 'class') el.className += (el.className ? ' ' : '') + v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  append(el, children);
  if (props.value != null) el.value = props.value; // après les <option> d'un <select>
  return el;
}
function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false || c === '') continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

const ICONS = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  camera: '<path d="M4 8h3l2-2.5h6L17 8h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.6"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="m21 16-5-5-9 9"/>',
  heart: '<path d="M12 20s-7.5-4.6-9.2-9.3C1.6 7.3 3.9 4 7.3 4c2 0 3.6 1.1 4.7 2.7C13.1 5.1 14.7 4 16.7 4c3.4 0 5.7 3.3 4.5 6.7C19.5 15.4 12 20 12 20z"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4"/>',
  trash: '<path d="M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13"/>',
  send: '<path d="M4 12 20 4l-6 16-2.5-6.5z"/>',
  sparkle: '<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6"/>',
  filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  pin: '<path d="M12 21s-6.5-6.1-6.5-11a6.5 6.5 0 0 1 13 0c0 4.9-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
  compare: '<rect x="3" y="4" width="7.5" height="16" rx="1.5"/><rect x="13.5" y="4" width="7.5" height="16" rx="1.5"/>',
  wand: '<path d="m4 20 11-11M14 4v3M17.5 6.5l-2 2M20 10h-3M12.5 5.5l2 2"/>',
  share: '<path d="M12 3v12M7 8l5-5 5 5M5 14v6h14v-6"/>',
  up: '<path d="M7 11v9H4v-9zM7 11l4-7.5c1.6 0 2.6 1.2 2.3 2.8L12.7 9.5H19a1.8 1.8 0 0 1 1.8 2.2l-1.5 6.7A2 2 0 0 1 17.3 20H7"/>',
  down: '<path d="M17 13V4h3v9zM17 13l-4 7.5c-1.6 0-2.6-1.2-2.3-2.8l.6-3.2H5a1.8 1.8 0 0 1-1.8-2.2l1.5-6.7A2 2 0 0 1 6.7 4H17"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
  unlock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 7.6-1.8"/>',
  layers: '<path d="m12 3.5 9 5-9 5-9-5zM3.5 12.8l8.5 4.7 8.5-4.7M3.5 16.6l8.5 4.7 8.5-4.7"/>',
  chart: '<path d="M4 20h16M6.5 20v-7M12 20V5M17.5 20v-10"/>',
  suitcase: '<rect x="4" y="7.5" width="16" height="12.5" rx="2"/><path d="M9 7.5V4.5h6v3M9 11v5.5M15 11v5.5"/>',
  bag: '<path d="M5.5 8h13l1 12.5h-15zM8.5 8V7a3.5 3.5 0 0 1 7 0v1"/>',
  tag: '<path d="M3.5 12.5V4.5h8L20.5 13.5l-8 8z"/><circle cx="8" cy="9" r="1.4"/>',
  sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  copy: '<rect x="8.5" y="8.5" width="11.5" height="12" rx="2"/><path d="M15.5 8.5V5a1.5 1.5 0 0 0-1.5-1.5H5.5A1.5 1.5 0 0 0 4 5v9.500a1.500 1.500 0 0 0 1.500 1.500h3"/>',
  history: '<path d="M4 12a8 8 0 1 0 2.600-5.900M4 4.500v4h4M12 7.500V12l3 2"/>',
  passport: '<rect x="5" y="3" width="14" height="18" rx="2"/><circle cx="12" cy="10.500" r="3.200"/><path d="M9 17h6"/>',
  twins: '<rect x="3.500" y="6.500" width="11" height="14" rx="1.500"/><path d="M8 6.500V4.500A1.500 1.500 0 0 1 9.500 3H19a1.500 1.500 0 0 1 1.500 1.500v11.500A1.500 1.500 0 0 1 19 17.500h-4.500"/>',
  more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
};
export function icon(name) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = ICONS[name] || '';
  return s;
}

export function iconBtn(name, label, onclick, cls = '') {
  return h('button.icon-btn' + (cls ? '.' + cls : ''), { type: 'button', 'aria-label': label, title: label, onclick }, icon(name));
}

/* ---------------- Toast ---------------- */
let toastTimer;
export function toast(msg, ms = 2400) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

/* ---------------- Feuilles modales ---------------- */
const sheetStack = [];
export function openSheet({ title, content, onClose, actions }) {
  const root = document.getElementById('sheet-root');
  const backdrop = h('div.sheet-backdrop');
  const body = h('div.sheet-body');
  const sheet = h('div.sheet', { role: 'dialog', 'aria-modal': 'true', 'aria-label': title || 'Fenêtre' },
    h('div.grab'),
    title ? h('div.sheet-head', h('h2', title), actions || null, iconBtn('close', 'Fermer', () => close())) : null,
    body,
  );
  const close = () => {
    backdrop.classList.add('out'); sheet.classList.add('out'); sheet.inert = true;
    setTimeout(() => { backdrop.remove(); sheet.remove(); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 220);
    const i = sheetStack.indexOf(close); if (i >= 0) sheetStack.splice(i, 1);
    if (!sheetStack.length) document.body.style.overflow = '';
    onClose?.();
  };
  backdrop.addEventListener('click', close);
  // Glisser vers le bas pour fermer
  let startY = null;
  // Seul l'en-tête sert de poignée : faire défiler un formulaire ne le ferme plus par accident
  sheet.addEventListener('touchstart', e => { if (sheet.scrollTop <= 0 && e.touches[0].clientY - sheet.getBoundingClientRect().top < 76) startY = e.touches[0].clientY; }, { passive: true });
  sheet.addEventListener('touchmove', e => {
    if (startY == null) return;
    const dy = e.touches[0].clientY - startY;
    if (dy > 0) sheet.style.transform = `translateY(${dy}px)`;
  }, { passive: true });
  sheet.addEventListener('touchend', e => {
    if (startY == null) return;
    const dy = e.changedTouches[0].clientY - startY;
    startY = null;
    if (dy > 110) close(); else sheet.style.transform = '';
  });
  if (typeof content === 'function') content(body, close); else if (content) body.append(content);
  root.append(backdrop, sheet);
  document.body.style.overflow = 'hidden';
  sheetStack.push(close);
  return close;
}
export function closeAllSheets() { [...sheetStack].reverse().forEach(c => c()); }

export function confirmSheet({ title, message, confirm = 'Confirmer', cancel = 'Annuler', danger = false }) {
  return new Promise(resolve => {
    let done = false;
    const close = openSheet({
      title,
      onClose: () => { if (!done) resolve(false); },
      content: h('div',
        h('p.muted', message),
        h('div.stack', { style: { marginTop: '18px' } },
          h('button.btn.block' + (danger ? '.danger' : ''), { type: 'button', onclick: () => { done = true; close(); resolve(true); } }, confirm),
          h('button.btn.block.secondary', { type: 'button', onclick: () => close() }, cancel),
        )),
    });
  });
}

/** Choix dans une liste (renvoie la valeur ou null). */
export function pickSheet(title, options) {
  return new Promise(resolve => {
    let done = false;
    const close = openSheet({
      title, onClose: () => { if (!done) resolve(null); },
      content: h('div.list', options.map(o => h('button.li', { type: 'button', onclick: () => { done = true; close(); resolve(o.value); } },
        h('span.grow', o.label), o.hint ? h('span.muted.small', o.hint) : null))),
    });
  });
}

/* ---------------- Formats ---------------- */
export const fmtDate = (d, opts = { weekday: 'long', day: 'numeric', month: 'long' }) =>
  new Date(typeof d === 'string' ? d + 'T12:00:00' : d).toLocaleDateString('fr-FR', opts);
export const isoDate = (d = new Date()) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
};
export const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');

/** Sélecteur de fichier image. capture=true ouvre directement l'appareil photo sur iPhone. */
export function pickImages({ capture = false, multiple = true } = {}) {
  return new Promise(resolve => {
    const input = h('input', { type: 'file', accept: 'image/*', style: { display: 'none' } });
    if (capture) input.setAttribute('capture', 'environment');
    if (multiple && !capture) input.multiple = true;
    input.addEventListener('change', () => { resolve([...input.files]); input.remove(); });
    input.addEventListener('cancel', () => { resolve([]); input.remove(); });
    document.body.append(input);
    input.click();
  });
}

export function pickFile(accept) {
  return new Promise(resolve => {
    const input = h('input', { type: 'file', accept, style: { display: 'none' } });
    input.addEventListener('change', () => { resolve(input.files[0] || null); input.remove(); });
    input.addEventListener('cancel', () => { resolve(null); input.remove(); });
    document.body.append(input);
    input.click();
  });
}

/** Remplace le contenu d'un élément en ignorant les valeurs vides (null, false, ''). */
export function fill(el, ...children) {
  el.replaceChildren();
  append(el, children);
  return el;
}

/** Ajoute des enfants en ignorant les absents (Node.append afficherait « null »). */
export function add(el, ...children) { append(el, children); return el; }
