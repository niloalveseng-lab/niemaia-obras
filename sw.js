// Service worker do app NIEMAIA Obras: sempre busca a versão nova na rede; o cache só é usado sem internet.
const CACHE = 'niemaia-v1';
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(['./', 'icon-192.png']))); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.mode !== 'navigate') return; // API, Supabase e CDNs seguem direto
  e.respondWith(fetch(e.request, { cache: 'no-store' })
    .then(r => { const c = r.clone(); caches.open(CACHE).then(k => k.put('./', c)); return r; })
    .catch(() => caches.match('./')));
});
