const CACHE_PREFIX = 'manga-wave-shell-';
const SHELL_CACHE = `${CACHE_PREFIX}v2`;
const SHELL_URLS = [
  '/',
  '/manifest.webmanifest',
  '/icons/manga-wave-192.png',
  '/icons/manga-wave-512.png',
];

const cacheShellAssets = async (cache, response) => {
  const html = await response.text();
  const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"?]+)[^"]*"/g)].map((match) => match[1]);
  if (assets.length > 0) await cache.addAll([...new Set(assets)]);
};

// Must exceed the chunks one build can load, or the trim evicts files the shell needs offline.
const trimAssetCache = async (cache, limit = 160) => {
  const assets = (await cache.keys()).filter((request) => new URL(request.url).pathname.startsWith('/assets/'));
  await Promise.all(assets.slice(0, Math.max(0, assets.length - limit)).map((request) => cache.delete(request)));
};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then(async (cache) => {
      await cache.addAll(SHELL_URLS);
      const shell = await cache.match('/');
      if (shell) await cacheShellAssets(cache, shell);
      await self.skipWaiting();
    }),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== SHELL_CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

const isShellAsset = (url) => (
  url.origin === self.location.origin
  && (url.pathname.startsWith('/assets/')
    || url.pathname.startsWith('/icons/')
    || url.pathname === '/favicon.ico'
    || url.pathname === '/manifest.webmanifest')
);

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const cachedDocument = response.clone();
            const assetDocument = response.clone();
            event.waitUntil(caches.open(SHELL_CACHE).then(async (cache) => {
              await cache.put('/', cachedDocument);
              await cacheShellAssets(cache, assetDocument);
              await trimAssetCache(cache);
            }));
          }
          return response;
        })
        .catch(async () => (await caches.match(request, { ignoreVary: true })) || caches.match('/', { ignoreVary: true })),
    );
    return;
  }

  if (!isShellAsset(url)) return;
  event.respondWith(
    // Files are content-hashed: a `Vary: Origin` header must not hide a cached copy.
    caches.match(request, { ignoreVary: true }).then((cached) => cached || fetch(request).then((response) => {
      if (response.ok) {
        const copy = response.clone();
        event.waitUntil(caches.open(SHELL_CACHE).then(async (cache) => {
          await cache.put(request, copy);
          await trimAssetCache(cache);
        }));
      }
      return response;
    })),
  );
});

// V4.4 — Web Push notifications (new followed chapters & friend recommendations)
self.addEventListener('push', (event) => {
  if (!event.data) return;
  let payload = { title: 'Manga Wave', body: 'Nouveau chapitre disponible !', url: '/library' };
  try {
    payload = { ...payload, ...event.data.json() };
  } catch {
    payload.body = event.data.text() || payload.body;
  }
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/icons/manga-wave-192.png',
      badge: '/icons/manga-wave-192.png',
      data: { url: payload.url || '/library' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      return self.clients.openWindow(targetUrl);
    }),
  );
});
