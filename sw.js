// Service worker : application disponible hors connexion.
// - Coquille de l'app : pré-cachée, servie depuis le cache (mise à jour en arrière-plan).
// - Bibliothèques open source optionnelles (modèle de reconnaissance, SDK IA) : cache à la première utilisation.
// - API météo / IA : toujours réseau (jamais mises en cache ici ; la météo a son propre cache applicatif).
const VERSION = 'v3.0.0';
const SHELL = `mca-shell-${VERSION}`;
const RUNTIME = 'mca-runtime';
// Sur l'ordinateur de développement : fichiers toujours relus. En ligne : ouverture immédiate depuis l'appareil,
// la version suivante se télécharge en entier à côté et prend la place au lancement suivant.
const DEV = self.location.hostname === 'localhost';

const ASSETS = [
  './', './index.html', './manifest.webmanifest', './css/app.css', './fonts/hanken-grotesk.woff2',
  './js/advice.js', './js/app.js', './js/artdirector.js', './js/backup.js', './js/board.js', './js/chat.js', './js/colorlab.js', './js/colors.js', './js/compose.js', './js/components.js', './js/db.js', './js/images.js', './js/insights.js', './js/measure.js', './js/personal.js', './js/silhouette.js', './js/skin.js', './js/fit.js', './js/needs.js', './js/data/guides.js', './js/views/advices.js', './js/quality.js', './js/recognition.js', './js/score.js', './js/segment.js', './js/store.js', './js/stylist.js', './js/taste.js', './js/ui.js', './js/weather.js', './js/words.js', './js/data/catalog.js', './js/data/demo.js', './js/data/persona.js', './js/data/rules.js', './js/views/atelier.js', './js/views/basics.js', './js/views/bodyProfile.js', './js/views/care.js', './js/views/composer.js', './js/views/home.js', './js/views/itemForm.js', './js/views/outfits.js', './js/views/passport.js', './js/views/profile.js', './js/views/purchase.js', './js/views/rules.js', './js/views/stats.js', './js/views/studio.js', './js/views/styleGuide.js', './js/views/stylistView.js', './js/views/suitcase.js', './js/views/today.js', './js/views/summary.js', './js/views/wardrobe.js', './js/views/worn.js',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png',
];

const RUNTIME_HOSTS = ['cdn.jsdelivr.net', 'esm.sh', 'tfhub.dev', 'www.kaggle.com', 'storage.googleapis.com'];
const NETWORK_ONLY = ['api.open-meteo.com', 'geocoding-api.open-meteo.com', 'api.anthropic.com'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' })))).then(() => (DEV ? self.skipWaiting() : null)));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('mca-shell-') && k !== SHELL).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (NETWORK_ONLY.includes(url.hostname) || url.pathname.startsWith('/__backup')) return; // jamais de sauvegarde en cache

  if (url.origin === self.location.origin) {
    const key = req.mode === 'navigate' ? './index.html' : req;
    e.respondWith(DEV ? networkFirst(req, key) : caches.open(SHELL).then(c => c.match(key, { ignoreSearch: true })).then(hit => hit || fetch(req)));
    return;
  }

  if (RUNTIME_HOSTS.includes(url.hostname)) {
    e.respondWith(caches.open(RUNTIME).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') c.put(req, res.clone());
      return res;
    }));
  }
});

async function networkFirst(req, key) {
  const cache = await caches.open(SHELL);
  const cached = await cache.match(key, { ignoreSearch: true });
  const net = fetch(req, { cache: 'no-cache' }).then(res => {
    if (res.ok) cache.put(key, res.clone());
    return res;
  });
  if (!cached) return net;
  // Si le réseau ne répond pas en 2,5 s, on sert la copie locale.
  const timeout = new Promise(resolve => setTimeout(() => resolve(cached), 2500));
  return Promise.race([net.catch(() => cached), timeout]);
}
