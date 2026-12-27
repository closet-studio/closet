// État applicatif : cache mémoire au-dessus d'IndexedDB + notifications de changement.
import { db, uid } from './db.js';

const DEFAULT_SETTINGS = {
  name: '',
  gender: 'mixte',          // homme | femme | mixte : oriente certaines règles de stylisme
  favoriteStyles: ['casual-chic'],
  homeStyle: 'couleur',     // couleur | classique : écran d'ouverture
  dayLooks: null,           // tenues du jour par moment (travail, dîner…), recalculées chaque jour
  editions: [],             // tenues déjà proposées { d, m, ids } : évite de montrer deux fois la même chose
  location: null,           // { name, latitude, longitude }
  units: 'C',
  removeBackground: true,
  aiCutout: false, // détourage IA local (RMBG-1.4, téléchargé une seule fois)
  advancedRecognition: false, // modèle MobileNet local (téléchargé une seule fois)
  ai: { enabled: false, provider: 'anthropic', apiKey: '', model: 'claude-opus-5-5' },
  avoidRepeatDays: 10,
  onboarded: false,
  dataVersion: 1,
  feedback: [],             // retours sur les tenues : { t, itemIds, style, v: 1 | -1, reasons: [] }
  rules: { color: {}, material: {}, weights: {} }, // réglages personnels des règles de style (vide = valeurs d'origine)
  wishlist: [],             // pièces envisagées à l'achat (jamais utilisées comme si elles étaient possédées)
  trips: [],                // valises enregistrées
};

const state = { items: [], outfits: [], calendar: [], settings: { ...DEFAULT_SETTINGS }, ready: false };
const listeners = new Set();
const urlCache = new Map(); // `${id}:${kind}` -> objectURL

export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit(kind) { listeners.forEach(fn => { try { fn(kind); } catch (e) { console.error(e); } }); }

export async function init() {
  const [items, outfits, calendar, settings] = await Promise.all([
    db.all('items'), db.all('outfits'), db.all('calendar'), db.get('settings', 'main'),
  ]);
  state.items = items.sort((a, b) => b.createdAt - a.createdAt);
  state.outfits = outfits.sort((a, b) => b.createdAt - a.createdAt);
  state.calendar = calendar;
  state.settings = deepMerge(DEFAULT_SETTINGS, settings || {});
  state.ready = true;
}

function deepMerge(base, over) {
  const out = { ...base };
  for (const [k, v] of Object.entries(over)) {
    out[k] = v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Blob) && base[k] && typeof base[k] === 'object'
      ? deepMerge(base[k], v) : v;
  }
  return out;
}

/* ---------------- Paramètres ---------------- */
export const settings = () => state.settings;
export async function saveSettings(patch) {
  if (patch.daily === null) patch = { ...patch, dayLooks: null }; // un réglage de style a changé : tout est à recalculer
  state.settings = deepMerge(state.settings, patch);
  await db.put('settings', state.settings, 'main');
  emit('settings');
}

/* ---------------- Vêtements ---------------- */
export const items = () => state.items;
export const getItem = (id) => state.items.find(i => i.id === id);

export async function saveItem(data) {
  const now = Date.now();
  const existing = data.id && getItem(data.id);
  const item = existing
    ? { ...existing, ...data, updatedAt: now, ...(data.image && data.image !== existing.image ? { m: null } : {}) }
    : { id: uid(), createdAt: now, updatedAt: now, wearCount: 0, lastWorn: null, styles: [], seasons: [], colors: [], features: [], ...data };
  await db.put('items', item);
  if (existing) {
    state.items = state.items.map(i => (i.id === item.id ? item : i));
    revoke(item.id);
  } else state.items = [item, ...state.items];
  emit('items');
  return item;
}

/** Enregistre des mesures calculées (couleurs, cadrage) sans modifier la date de mise à jour des fiches. */
export async function saveMeasures(map) {
  const list = state.items.filter(i => map.has(i.id)).map(i => ({ ...i, m: map.get(i.id) }));
  if (!list.length) return;
  await db.bulkPut('items', list);
  const by = new Map(list.map(i => [i.id, i]));
  state.items = state.items.map(i => by.get(i.id) || i);
  emit('measures');
}

export async function deleteItem(id) {
  await db.del('items', id);
  state.items = state.items.filter(i => i.id !== id);
  revoke(id);
  // Nettoie les looks qui référençaient ce vêtement.
  const touched = state.outfits.filter(o => o.itemIds.includes(id));
  for (const o of touched) {
    const itemIds = o.itemIds.filter(x => x !== id);
    if (itemIds.length < 2) await deleteOutfit(o.id, true);
    else await saveOutfit({ ...o, itemIds }, true);
  }
  emit('items');
}

/** URL affichable pour une photo (miniature par défaut). */
export function photoURL(item, kind = 'thumb') {
  if (!item) return '';
  const blob = item[kind] || item.image;
  if (!blob) return '';
  const key = `${item.id}:${kind}`;
  if (!urlCache.has(key)) urlCache.set(key, URL.createObjectURL(blob));
  return urlCache.get(key);
}
function revoke(id) {
  for (const [k, url] of urlCache) if (k.startsWith(id + ':')) { URL.revokeObjectURL(url); urlCache.delete(k); }
}

/* ---------------- Looks ---------------- */
export const outfits = () => state.outfits;
export const getOutfit = (id) => state.outfits.find(o => o.id === id);
export const favorites = () => state.outfits.filter(o => o.favorite);

/** Retrouve un look existant composé exactement des mêmes pièces. */
export function findOutfitByItems(itemIds) {
  const key = [...itemIds].sort().join('|');
  return state.outfits.find(o => [...o.itemIds].sort().join('|') === key);
}

export async function saveOutfit(data, silent = false) {
  const existing = data.id && getOutfit(data.id);
  const o = existing ? { ...existing, ...data } : { id: uid(), createdAt: Date.now(), favorite: false, name: 'Mon look', ...data, id: data.id || uid() };
  await db.put('outfits', o);
  state.outfits = existing ? state.outfits.map(x => (x.id === o.id ? o : x)) : [o, ...state.outfits];
  if (!silent) emit('outfits');
  return o;
}

export async function deleteOutfit(id, silent = false) {
  await db.del('outfits', id);
  state.outfits = state.outfits.filter(o => o.id !== id);
  for (const c of state.calendar.filter(c => c.outfitId === id)) await db.put('calendar', { ...c, outfitId: null });
  state.calendar = state.calendar.map(c => (c.outfitId === id ? { ...c, outfitId: null } : c));
  if (!silent) emit('outfits');
}

export async function toggleFavorite(outfit) {
  return saveOutfit({ ...outfit, favorite: !outfit.favorite });
}

/* ---------------- Calendrier ---------------- */
export const calendar = () => state.calendar;
export const dayEntry = (date) => state.calendar.find(c => c.date === date);

/** Recalcule le nombre de ports et la dernière date des pièces, à partir du calendrier. */
async function recount(ids) {
  for (const id of new Set(ids)) {
    const it = getItem(id);
    if (!it) continue;
    const dates = state.calendar.filter(c => c.worn && c.itemIds.includes(id)).map(c => c.date).sort();
    const next = { ...it, wearCount: dates.length, lastWorn: dates.at(-1) || null };
    await db.put('items', next);
    state.items = state.items.map(x => (x.id === id ? next : x));
  }
}

export async function importDay(entry) {
  await db.put('calendar', entry);
  state.calendar = [...state.calendar.filter(c => c.date !== entry.date), entry];
  if (entry.worn) await recount(entry.itemIds);
  emit('calendar');
}

export async function planDay(date, { itemIds, outfitId = null, note = '' }) {
  const prev = dayEntry(date);
  const entry = { date, itemIds, outfitId, note, worn: prev?.worn || false };
  await db.put('calendar', entry);
  state.calendar = [...state.calendar.filter(c => c.date !== date), entry];
  if (entry.worn) await recount([...prev.itemIds, ...itemIds]); // la tenue remplacée ne compte plus
  emit('calendar');
  return entry;
}

export async function setWorn(date, worn) {
  const e = dayEntry(date);
  if (!e) return;
  const entry = { ...e, worn };
  await db.put('calendar', entry);
  state.calendar = state.calendar.map(c => (c.date === date ? entry : c));
  // Met à jour les statistiques de port de chaque pièce.
  await recount(e.itemIds);
  emit('calendar');
}

export async function clearDay(date) {
  const e = dayEntry(date);
  if (e?.worn) await setWorn(date, false);
  await db.del('calendar', date);
  state.calendar = state.calendar.filter(c => c.date !== date);
  emit('calendar');
}

/** Historique des dates portées (pour éviter les répétitions). */
export function wornHistory() {
  return state.calendar.filter(c => c.worn).sort((a, b) => b.date.localeCompare(a.date));
}

/* ---------------- Chat ---------------- */
export async function chatHistory() {
  const rows = await db.all('chat');
  return rows.sort((a, b) => a.t - b.t);
}
export async function addChat(msg) {
  const row = { id: uid(), t: Date.now(), ...msg };
  await db.put('chat', row);
  return row;
}
export async function clearChat() { await db.clear('chat'); }

/* ---------------- Données globales ---------------- */
export async function wipeAll() {
  for (const url of urlCache.values()) URL.revokeObjectURL(url);
  urlCache.clear();
  await db.destroy();
  try { localStorage.removeItem('mca-cover'); } catch { /* facultatif */ }
  if ('caches' in window) await caches.delete('mca-cuts').catch(() => {}); // détourages : aussi des photos de vos vêtements
  state.items = []; state.outfits = []; state.calendar = []; state.settings = { ...DEFAULT_SETTINGS };
  emit('all');
}

export async function replaceAll({ items, outfits, calendar, settings: s }) {
  await Promise.all(['items', 'outfits', 'calendar'].map(st => db.clear(st)));
  await db.bulkPut('items', items);
  await db.bulkPut('outfits', outfits);
  await db.bulkPut('calendar', calendar);
  if (s) await db.put('settings', deepMerge(DEFAULT_SETTINGS, s), 'main');
  for (const url of urlCache.values()) URL.revokeObjectURL(url);
  urlCache.clear();
  await init();
  emit('all');
}

export async function mergeItems(newItems) {
  await db.bulkPut('items', newItems);
  state.items = [...newItems, ...state.items].sort((a, b) => b.createdAt - a.createdAt);
  emit('items');
}
