const CACHE_NAME = 'planovivo-shell-v2';
const SHARED_CACHE_NAME = 'planovivo-shared-file';
const SHARED_FILE_KEY = '/plano-vivo/_shared-plan';
const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME && key !== SHARED_CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Intercept Web Share Target POST uploads (e.g. shared directly from Google Photos)
  if (request.method === 'POST' && url.pathname.endsWith('/share-target')) {
    event.respondWith(
      (async () => {
        try {
          const formData = await request.formData();
          const file = formData.get('plan_file');
          const sharedTitle = formData.get('title');

          if (file && typeof file !== 'string') {
            const cache = await caches.open(SHARED_CACHE_NAME);
            const headers = new Headers({
              'Content-Type': file.type || 'application/octet-stream',
            });
            if (file.name) {
              headers.set('X-File-Name', encodeURIComponent(file.name));
            }
            if (typeof sharedTitle === 'string' && sharedTitle.trim()) {
              headers.set('X-Shared-Title', encodeURIComponent(sharedTitle.trim()));
            }
            await cache.put(
              SHARED_FILE_KEY,
              new Response(file, { status: 200, headers })
            );
            return Response.redirect('/plano-vivo/?shared=1', 303);
          }
        } catch {
          // Fall through to app root if share payload could not be parsed
        }
        return Response.redirect('/plano-vivo/', 303);
      })()
    );
    return;
  }

  if (request.method !== 'GET') return;

  // Navigation requests: network-first with cached app shell fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy));
          }
          return response;
        })
        .catch(() => caches.match('./index.html').then((cached) => cached || caches.match('./')))
    );
    return;
  }

  // Same-origin static assets & Google Fonts: cache-first, populate cache on network hit
  const isSameOrigin = url.origin === self.location.origin;
  const isGoogleFonts =
    url.origin === 'https://fonts.googleapis.com' ||
    url.origin === 'https://fonts.gstatic.com';

  if (!isSameOrigin && !isGoogleFonts) return;

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response && (response.ok || response.type === 'opaque')) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});
