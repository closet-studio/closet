// Météo via Open-Meteo : gratuit, sans clé, sans compte. Dernier relevé mis en cache pour le hors connexion.
import { db } from './db.js';
import * as store from './store.js';

const CACHE_KEY = 'weather-cache';
const MAX_AGE = 30 * 60 * 1000;

const CODES = {
  0: ['Ciel dégagé', 'sun'], 1: ['Plutôt dégagé', 'sun'], 2: ['Partiellement nuageux', 'cloudsun'], 3: ['Couvert', 'cloud'],
  45: ['Brouillard', 'fog'], 48: ['Brouillard givrant', 'fog'],
  51: ['Bruine légère', 'rain'], 53: ['Bruine', 'rain'], 55: ['Bruine dense', 'rain'], 56: ['Bruine verglaçante', 'rain'], 57: ['Bruine verglaçante', 'rain'],
  61: ['Pluie faible', 'rain'], 63: ['Pluie', 'rain'], 65: ['Forte pluie', 'rain'], 66: ['Pluie verglaçante', 'rain'], 67: ['Pluie verglaçante', 'rain'],
  71: ['Neige faible', 'snow'], 73: ['Neige', 'snow'], 75: ['Forte neige', 'snow'], 77: ['Grains de neige', 'snow'],
  80: ['Averses', 'rain'], 81: ['Averses', 'rain'], 82: ['Fortes averses', 'rain'], 85: ['Averses de neige', 'snow'], 86: ['Averses de neige', 'snow'],
  95: ['Orage', 'storm'], 96: ['Orage et grêle', 'storm'], 99: ['Orage et grêle', 'storm'],
};
export const describe = (code) => CODES[code] || ['—', 'cloud'];

export const WEATHER_ICONS = {
  sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.5 1.5M17.2 17.2l1.5 1.5M5.3 18.7l1.5-1.5M17.2 6.8l1.5-1.5"/>',
  cloudsun: '<path d="M8 6.5a3.5 3.5 0 0 1 6.4-1M4.5 9.5l1 .6M8 2.5v1.3"/><path d="M7 19h10a4 4 0 0 0 .4-8 5.5 5.5 0 0 0-10.5 1.6A3.3 3.3 0 0 0 7 19z"/>',
  cloud: '<path d="M6.5 18.5h11a4 4 0 0 0 .3-8 6 6 0 0 0-11.4 1.8 3.2 3.2 0 0 0 .1 6.2z"/>',
  fog: '<path d="M4 9h16M3 13h18M5 17h14"/>',
  rain: '<path d="M6.5 14.5h11a4 4 0 0 0 .3-8 6 6 0 0 0-11.4 1.8 3.2 3.2 0 0 0 .1 6.2zM8 17.5l-1 2.5M12 17.5l-1 2.5M16 17.5l-1 2.5"/>',
  snow: '<path d="M6.5 14.5h11a4 4 0 0 0 .3-8 6 6 0 0 0-11.4 1.8 3.2 3.2 0 0 0 .1 6.2z"/><circle cx="8" cy="19" r=".6"/><circle cx="12" cy="20" r=".6"/><circle cx="16" cy="19" r=".6"/>',
  storm: '<path d="M6.5 14.5h11a4 4 0 0 0 .3-8 6 6 0 0 0-11.4 1.8 3.2 3.2 0 0 0 .1 6.2zM12.5 15l-2 3.5h3l-2 3.5"/>',
};

export async function searchCity(q) {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=fr&format=json`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Recherche de ville indisponible.');
  const data = await res.json();
  return (data.results || []).map(r => ({
    name: r.name, detail: [r.admin1, r.country].filter(Boolean).join(', '),
    latitude: r.latitude, longitude: r.longitude,
  }));
}

export function currentPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('Géolocalisation non disponible.'));
    navigator.geolocation.getCurrentPosition(
      p => resolve({ name: 'Ma position', latitude: +p.coords.latitude.toFixed(3), longitude: +p.coords.longitude.toFixed(3) }),
      () => reject(new Error('Position refusée. Choisissez une ville manuellement.')),
      { timeout: 10000, maximumAge: 600000 },
    );
  });
}

/** Renvoie la météo (réseau si possible, sinon cache). null si aucune ville configurée. */
export async function getWeather({ force = false } = {}) {
  const loc = store.settings().location;
  if (!loc) return null;
  const cached = await db.get('settings', CACHE_KEY).catch(() => null);
  const sameLoc = cached && cached.lat === loc.latitude && cached.lon === loc.longitude;
  if (!force && sameLoc && Date.now() - cached.fetchedAt < MAX_AGE) return cached.data;
  try {
    const p = new URLSearchParams({
      latitude: loc.latitude, longitude: loc.longitude, timezone: 'auto', forecast_days: '2',
      current: 'temperature_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,relative_humidity_2m',
      hourly: 'temperature_2m,precipitation_probability,weather_code',
      daily: 'temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code',
      wind_speed_unit: 'kmh',
    });
    const res = await fetch('https://api.open-meteo.com/v1/forecast?' + p);
    if (!res.ok) throw new Error('Service météo indisponible.');
    const raw = await res.json();
    const data = normalize(raw, loc);
    await db.put('settings', { lat: loc.latitude, lon: loc.longitude, fetchedAt: Date.now(), data }, CACHE_KEY);
    return data;
  } catch (e) {
    if (sameLoc) return { ...cached.data, stale: true, fetchedAt: cached.fetchedAt };
    throw e;
  }
}

function normalize(raw, loc) {
  const c = raw.current;
  const nowIdx = Math.max(0, raw.hourly.time.findIndex(t => t >= c.time.slice(0, 13)));
  const hours = [];
  for (let i = nowIdx; i < Math.min(raw.hourly.time.length, nowIdx + 18); i += 3) {
    hours.push({ time: raw.hourly.time[i].slice(11, 16), temp: raw.hourly.temperature_2m[i], pop: raw.hourly.precipitation_probability[i], code: raw.hourly.weather_code[i] });
  }
  const next12 = raw.hourly.precipitation_probability.slice(nowIdx, nowIdx + 12);
  const maxPop = Math.max(0, ...next12.filter(v => v != null));
  return {
    place: loc.name,
    temp: c.temperature_2m, feels: c.apparent_temperature, wind: c.wind_speed_10m, humidity: c.relative_humidity_2m,
    precipitation: c.precipitation, code: c.weather_code,
    label: describe(c.weather_code)[0], icon: describe(c.weather_code)[1],
    min: raw.daily.temperature_2m_min[0], max: raw.daily.temperature_2m_max[0], dayPop: raw.daily.precipitation_probability_max[0],
    rainSoon: maxPop >= 50 || c.precipitation > 0.2,
    maxPop, hours, fetchedAt: Date.now(),
  };
}

/** Phrase de conseil vestimentaire selon la météo. */
export function weatherAdvice(w) {
  if (!w) return '';
  const t = w.feels;
  const parts = [];
  if (t < 3) parts.push('Grand froid : manteau chaud, maille épaisse et accessoires d’hiver.');
  else if (t < 10) parts.push('Frais : superposez une maille et un manteau.');
  else if (t < 16) parts.push('Doux : une veste légère suffit.');
  else if (t < 23) parts.push('Agréable : une seule couche, veste facultative.');
  else parts.push('Chaud : matières légères et couleurs claires.');
  if (w.rainSoon) parts.push(`Pluie probable (${w.maxPop}%) : évitez le daim, prévoyez une veste.`);
  if (w.wind > 35) parts.push('Vent soutenu : préférez des pièces structurées.');
  return parts.join(' ');
}

/** Prévisions d'un voyage (Open-Meteo, 16 jours maximum). Renvoie { 'AAAA-MM-JJ': { temp, rain } } pour les jours couverts. */
export async function tripForecast(place, start, n) {
  const p = new URLSearchParams({ latitude: place.latitude, longitude: place.longitude, timezone: 'auto', forecast_days: '16', daily: 'apparent_temperature_max,apparent_temperature_min,precipitation_probability_max' });
  const res = await fetch('https://api.open-meteo.com/v1/forecast?' + p);
  if (!res.ok) throw new Error('Prévisions indisponibles : température indiquée utilisée.');
  const { daily: d } = await res.json(), out = {}, end = new Date(start + 'T12:00:00'); end.setDate(end.getDate() + n - 1);
  const last = end.toISOString().slice(0, 10);
  // Température « de journée » : plus proche du maximum que du minimum
  d.time.forEach((t, i) => { if (t >= start && t <= last && d.apparent_temperature_max[i] != null) out[t] = { temp: d.apparent_temperature_max[i] * 0.7 + d.apparent_temperature_min[i] * 0.3, rain: (d.precipitation_probability_max[i] ?? 0) >= 55 }; });
  return out;
}
