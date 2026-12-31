const CACHE_NAME = 'capipara-cache-v2.2.0';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // バージョン付きJS/CSS・version.json・外部CDN・非GETはSWが干渉せず直接ネットワークへ通す
  if (
    req.method !== 'GET' ||
    url.origin !== self.location.origin ||
    url.pathname.endsWith('version.json') ||
    url.pathname.endsWith('.js') ||
    url.searchParams.has('v')
  ) {
    return;
  }

  event.respondWith(
    fetch(req, { cache: 'no-cache' })
      .then((res) => {
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
        }
        return res;
      })
      .catch(async () => {
        const cached = await caches.match(req);
        return cached || new Response('Offline', { status: 503 });
      })
  );
});
