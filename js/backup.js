// SAUVEGARDE ET RESTAURATION : export complet du dressing (photos comprises) et filets de sécurité.
// - Sur l'iPhone : rappel régulier d'export (Fichiers / iCloud Drive) + points de restauration des fiches dans l'app.
// - En développement local (serveur tools/serve.mjs lancé avec --backup) : copie et restauration automatiques sur le disque.
import * as store from './store.js';
import { db } from './db.js';
import { blobToDataURL, dataURLToBlob } from './images.js';
import { isoDate } from './ui.js';

const isLocal = () => ['localhost', '127.0.0.1'].includes(location.hostname);

/** Construit le fichier de sauvegarde (jamais la clé API). */
export async function buildBackup() {
  // Écrit pièce par pièce dans des morceaux : jamais toutes les photos en double dans la mémoire
  const parts = [], list = store.items();
  for (const i of list) {
    parts.push(new Blob([parts.length ? ',' : '', JSON.stringify({
      ...i,
      image: i.image ? await blobToDataURL(i.image) : null,
      thumb: i.thumb ? await blobToDataURL(i.thumb) : null,
      original: i.original && i.original !== i.image ? await blobToDataURL(i.original) : null,
    })]));
  }
  const s = { ...store.settings(), ai: { ...store.settings().ai, apiKey: '' }, daily: null, dayLooks: null };
  const payload = { app: 'my-closet-ai', version: 2, exportedAt: new Date().toISOString(), settings: s, outfits: store.outfits(), calendar: store.calendar() };
  return { blob: new Blob([JSON.stringify(payload).slice(0, -1), ',"items":[', ...parts, ']}'], { type: 'application/json' }), fname: `my-closet-ai-${isoDate()}.json` };
}

/** Vérifie qu'un fichier est une sauvegarde exploitable. Renvoie un message d'erreur ou null. */
export function checkBackup(data) {
  if (data?.app !== 'my-closet-ai' || !Array.isArray(data.items)) return 'Ce fichier n’est pas une sauvegarde My Closet AI';
  if (data.items.some(i => !i?.id || !i.category)) return 'Sauvegarde incomplète : certaines pièces sont illisibles';
  return null;
}

/** Restaure une sauvegarde (versions 1 et 2). mode : 'replace' ou 'merge'. Toutes les photos sont décodées AVANT d'écrire. */
export async function restoreBackup(data, mode = 'replace', onProgress = null) {
  const err = checkBackup(data);
  if (err) throw new Error(err);
  // Une pièce à la fois, en libérant le texte au passage : un iPhone ferme une page qui prend trop de mémoire
  const items = [], total = data.items.length;
  for (let k = 0; k < total; k++) {
    const i = data.items[k]; data.items[k] = null;
    const image = i.image ? await dataURLToBlob(i.image) : null;
    items.push({ ...i, image, thumb: i.thumb ? await dataURLToBlob(i.thumb) : image, original: i.original ? await dataURLToBlob(i.original) : image });
    if (k % 10 === 9 || k === total - 1) onProgress?.(k + 1, total);
  }
  if (mode === 'replace') {
    const keepAi = store.settings().ai;
    await store.replaceAll({ items, outfits: data.outfits || [], calendar: data.calendar || [], settings: { ...data.settings, ai: keepAi } });
  } else {
    const existing = new Set(store.items().map(i => i.id));
    await store.mergeItems(items.filter(i => !existing.has(i.id)));
    for (const o of data.outfits || []) if (!store.getOutfit(o.id)) await store.saveOutfit(o, true);
    for (const c of data.calendar || []) if (!store.dayEntry(c.date)) await store.importDay(c);
  }
  return items.length;
}

/** Empreinte du contenu : sert à savoir si quelque chose a changé depuis la dernière sauvegarde. */
export function fingerprint() {
  const its = store.items(), s = store.settings();
  const extra = JSON.stringify([store.calendar(), s.feedback, s.wishlist, s.trips, s.rules, s.body, s.prefs, s.name, s.location, s.favoriteStyles, s.backdrops]);
  let hh = 7; for (let i = 0; i < extra.length; i++) hh = (hh * 31 + extra.charCodeAt(i)) | 0;
  return `${its.length}:${its.reduce((m, i) => Math.max(m, i.updatedAt || 0), 0)}:${store.outfits().length}:${hh}`;
}

export async function markExported() {
  await store.saveSettings({ backup: { at: Date.now(), fp: fingerprint(), count: store.items().length } });
}

/** Faut-il rappeler de sauvegarder ? (au moins 3 pièces, et rien d'exporté depuis 7 jours ou 5 pièces ajoutées) */
export function needsBackup() {
  const b = store.settings().backup;
  const n = store.items().length;
  if (n < 3) return false;
  if (!b?.at) return true;
  if (b.fp === fingerprint()) return false;
  return Date.now() - b.at > 7 * 86400000 || n - (b.count || 0) >= 5;
}

/* ---------------- Points de restauration (fiches, looks, calendrier, réglages — sans les photos) ---------------- */
const SNAP_KEY = 'snapshots';
const strip = ({ image, thumb, original, ...rest }) => rest;
export const snapshots = async () => (await db.get('settings', SNAP_KEY).catch(() => null)) || [];

export async function takeSnapshot(label) {
  if (!store.items().length) return null;
  const { ai, daily, dayLooks, ...settings } = store.settings();
  const snap = { id: Date.now(), at: new Date().toISOString(), label, items: store.items().map(strip), outfits: store.outfits(), calendar: store.calendar(), settings };
  await db.put('settings', [snap, ...(await snapshots())].slice(0, 5), SNAP_KEY);
  return snap;
}

/** Rétablit les fiches d'un point de restauration. Les photos actuelles sont conservées ; les pièces ajoutées depuis aussi. */
export async function restoreSnapshot(id) {
  const snap = (await snapshots()).find(s => s.id === id);
  if (!snap) throw new Error('Point de restauration introuvable.');
  await takeSnapshot('Avant restauration');
  const old = new Map(snap.items.map(i => [i.id, i]));
  const current = store.items();
  const items = current.map(i => (old.has(i.id) ? { ...old.get(i.id), image: i.image, thumb: i.thumb, original: i.original, m: i.m } : i));
  await store.replaceAll({ items, outfits: snap.outfits, calendar: snap.calendar, settings: { ...snap.settings, ai: store.settings().ai } });
  return { restored: items.filter(i => old.has(i.id)).length, lost: snap.items.filter(i => !current.some(c => c.id === i.id)).length };
}

/** Avant la première ouverture d'une version qui enrichit les données : point de restauration automatique. */
export const DATA_VERSION = 2;
export async function guardMigration() {
  if ((store.settings().dataVersion || 1) >= DATA_VERSION) return false;
  if (store.items().length) await takeSnapshot('Avant la version 2');
  await store.saveSettings({ dataVersion: DATA_VERSION });
  return true;
}

/* ---------------- Disque (ordinateur, serveur local) ---------------- */
/** Copie sur le disque via le serveur de développement local, s'il l'accepte. */
export async function diskBackup() {
  if (!isLocal() || !store.items().length) return null; // un dressing vide n'écrase jamais une sauvegarde
  try {
    const ok = await fetch('/__backup', { method: 'GET' }).then(r => (r.ok ? r.json() : null)).catch(() => null);
    if (!ok?.enabled) return null;
    const { blob, fname } = await buildBackup();
    const r = await fetch(`/__backup?name=${encodeURIComponent(fname)}&count=${store.items().length}`, { method: 'PUT', body: blob });
    if (!r.ok) return null;
    await markExported();
    return (await r.json()).saved;
  } catch { return null; }
}

const WIPED = 'mca-wiped';
export const markWiped = () => { try { localStorage.setItem(WIPED, '1'); } catch { /* facultatif */ } };

/** L'app s'ouvre vide sur l'ordinateur (stockage du navigateur effacé) : recharge la dernière sauvegarde du disque. */
export async function autoRestore() {
  if (!isLocal()) return 0;
  if (store.items().length) { try { localStorage.removeItem(WIPED); } catch { /* facultatif */ } return 0; }
  try {
    if (localStorage.getItem(WIPED)) return 0; // suppression volontaire : on respecte ce choix
    const r = await fetch('/__backup?latest=1');
    if (!r.ok) return 0;
    const data = await r.json();
    if (checkBackup(data) || !data.items.length) return 0;
    return await restoreBackup(data, 'replace');
  } catch (e) { console.warn('Restauration automatique impossible :', e); return 0; }
}

/** Sauvegarde automatique silencieuse sur le disque quand le contenu a changé (développement local uniquement). */
let timer = null;
export function watchAutoBackup() {
  if (!isLocal()) return;
  store.subscribe((k) => {
    if (!['items', 'outfits', 'calendar', 'settings', 'all'].includes(k)) return;
    clearTimeout(timer);
    timer = setTimeout(() => { if (store.settings().backup?.fp !== fingerprint()) diskBackup(); }, 20000);
  });
}
