// Legt die ganze App beim ersten Besuch ab, danach läuft sie ohne Netz.
// build.sh ersetzt VERSION bei jeder Veröffentlichung. So holt der Browser im
// Hintergrund alle Dateien neu, und die Seite bietet an, neu zu laden.
// Ohne build.sh bleibt es bei 'dev': Dann kommt alles zuerst aus dem Netz, weil
// sonst niemand je eine neue Version sähe.
const VERSION = 'dev';
const PREFIX = 'tectonic-';
const CACHE = PREFIX + VERSION;
const FILES = [
  './', 'style.css', 'engine.js', 'app.js', 'manifest.webmanifest',
  'fonts/archivo.woff2', 'fonts/kalam.woff2',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await cache.addAll(FILES.map(file => new Request(file, { cache: 'reload' })));
  await self.skipWaiting();
})()));

self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const name of await caches.keys()) {
    if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name);
  }
  await self.clients.claim();
})()));

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = () => cache.match(request.mode === 'navigate' ? './' : request, { ignoreSearch: true });
    if (VERSION === 'dev') return fetch(request).catch(async () => await cached() || Response.error());
    return await cached() || fetch(request);
  })());
});
