const CACHE_NAME = 'biblioteka-agaty-v5';
const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './favicon.svg',
  './apple-touch-icon.png',
  './icon-192.png',
  './icon-512.png',
];

async function cleanResponse(response) {
  if (!response || !response.redirected) {
    return response;
  }
  const cloned = response.clone();
  return new Response(cloned.body, {
    status: cloned.status,
    statusText: cloned.statusText,
    headers: new Headers(cloned.headers),
  });
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.all(
          SHELL_ASSETS.map(async (asset) => {
            try {
              const res = await fetch(new Request(asset, { cache: 'reload' }));
              if (res && res.ok) {
                await cache.put(asset, await cleanResponse(res));
              }
            } catch {
              // Ignore optional asset precache failure
            }
          }),
        ),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/.netlify/')) return;

  const acceptHeader = req.headers.get('accept') || '';
  const isHtmlRequest =
    req.mode === 'navigate' ||
    url.pathname.endsWith('/') ||
    url.pathname.endsWith('.html') ||
    acceptHeader.includes('text/html');

  // Network-First with Cache Fallback for HTML so updates appear immediately online
  if (isHtmlRequest) {
    event.respondWith(
      fetch(req)
        .then(async (res) => {
          if (res && res.status === 200) {
            const sanitized = await cleanResponse(res.clone());
            const cache = await caches.open(CACHE_NAME);
            await cache.put('./index.html', sanitized);
          }
          return res;
        })
        .catch(async () => {
          const cached = (await caches.match('./index.html')) || (await caches.match('./'));
          if (cached) {
            return cleanResponse(cached);
          }
          return new Response('Tryb offline — brak pamięci podręcznej.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          });
        }),
    );
    return;
  }

  // Stale-While-Revalidate for static assets
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(req, { ignoreSearch: true });
      const networkPromise = fetch(req)
        .then(async (res) => {
          if (res && res.status === 200) {
            await cache.put(req, await cleanResponse(res.clone()));
          }
          return res;
        })
        .catch(() => null);

      if (cached) {
        event.waitUntil(networkPromise);
        return cached;
      }

      const networkRes = await networkPromise;
      return networkRes || Response.error();
    }),
  );
});
