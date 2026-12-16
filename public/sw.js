// Кешує застосунок, щоб він відкривався й без інтернету. Запити до Google-скрипта не кешуються.
const CACHE = 'komunalka-v8';

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'reminders.ics'])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('komunalka-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// Спершу мережа (оновлення підхоплюються одразу, повз 10-хвилинний кеш GitHub Pages), без мережі — кеш.
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })
      .then(res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return res; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./')))
  );
});
