// Keeps the app screens available offline. The book content itself is stored in the app (IndexedDB), not here.
const CACHE = 'tcm-shell-v10';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png',
  'fonts/heebo-hebrew-wght-normal.woff2', 'fonts/heebo-latin-wght-normal.woff2', 'fonts/heebo-latin-ext-wght-normal.woff2',
  'css/admin.css', 'css/base.css', 'css/components.css', 'css/home.css', 'css/quiz.css',
  'css/search.css', 'css/settings.css', 'css/summary.css', 'css/tokens.css', 'js/admin.js', 'js/boot.js',
  'js/core.js', 'js/entry.js', 'js/find.js', 'js/home.js', 'js/pack.js', 'js/quiz.js',
  'js/search.js', 'js/settings.js', 'js/store.js', 'js/summary.js', 'js/sync.js', 'js/ui.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || /\.(tcm|json)$/.test(u.pathname) && !u.pathname.endsWith('.webmanifest')) return;
  // network first (so a new app version arrives when online), cache when offline
  e.respondWith(fetch(e.request.url, { cache: 'no-cache' }).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
});
