const STATIC_CACHE = 'static-v1';
const DATA_CACHE = 'data-v1';
const STATIC_ASSETS = [
  '/', '/index.html', '/manifest.webmanifest'
  // Vite inyecta assets con hash; no sabemos sus nombres. Estrategia: cache first + runtime cache.
];

// Install
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(STATIC_CACHE).then(c => c.addAll(STATIC_ASSETS).catch(()=>{})));
  self.skipWaiting();
});

// Activate
self.addEventListener('activate', (e) => {
  e.waitUntil((async()=>{
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => ![STATIC_CACHE, DATA_CACHE].includes(k)).map(k => caches.delete(k)));
    self.clients.claim();
  })());
});

// Fetch
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);

  // API turnos -> Network first, fallback a cache
  if (url.pathname.startsWith('/api/turnos')) {
    e.respondWith((async()=>{
      try {
        const net = await fetch(e.request);
        const cache = await caches.open(DATA_CACHE);
        cache.put(e.request, net.clone());
        return net;
      } catch {
        const cache = await caches.open(DATA_CACHE);
        const cached = await cache.match(e.request);
        if (cached) return cached;
        return new Response(JSON.stringify({ ok:false, data:[], error:'offline' }), { headers:{'Content-Type':'application/json'}, status:200 });
      }
    })());
    return;
  }

  // Estáticos -> Cache first, fallback a red
  if (e.request.method === 'GET' && (url.origin === location.origin)) {
    e.respondWith((async()=>{
      const cached = await caches.match(e.request);
      if (cached) return cached;
      const net = await fetch(e.request);
      const cache = await caches.open(STATIC_CACHE);
      cache.put(e.request, net.clone());
      return net;
    })());
  }
});
