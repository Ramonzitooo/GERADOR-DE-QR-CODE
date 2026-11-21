/* ==========================================================
   QR PRO STUDIO — SERVICE WORKER OFFLINE (PWA)
   Estratégia: Pre-cache do shell + Runtime Cache-on-Fetch para
   bundles Vite (/assets/*) e fontes Google Fonts (.woff2)
========================================================== */

const CACHE_NAME = 'qrpro-studio-v4.2';

const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon.svg'
];

const ALLOWED_CDN_HOSTS = new Set([
  'fonts.googleapis.com',
  'fonts.gstatic.com'
]);

function isAllowedCdn(urlObj) {
  return ALLOWED_CDN_HOSTS.has(urlObj.hostname);
}

function isCacheableResponse(response, urlObj) {
  if (!response) return false;
  if (response.ok && response.status === 200 && (response.type === 'basic' || response.type === 'cors')) {
    return true;
  }
  if (response.type === 'opaque' && isAllowedCdn(urlObj)) {
    return true;
  }
  return false;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await cache.addAll(ASSETS_TO_CACHE).catch((err) => {
        console.warn('[Studio SW] Aviso ao pre-cachear shell:', err);
      });
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Ignora requisições não-GET
  if (request.method !== 'GET') return;

  let urlObj;
  try {
    urlObj = new URL(request.url);
  } catch {
    return;
  }

  // Ignora esquemas não http(s) (ex.: chrome-extension:, data:, blob:)
  if (urlObj.protocol !== 'http:' && urlObj.protocol !== 'https:') return;

  // Nunca intercepta chamadas à API Google Gemini
  if (urlObj.hostname === 'generativelanguage.googleapis.com') return;

  const isSameOrigin = urlObj.origin === self.location.origin;
  const isCdn = isAllowedCdn(urlObj);

  if (!isSameOrigin && !isCdn) return;

  const isHashedViteAsset = isSameOrigin && urlObj.pathname.includes('/assets/');

  event.respondWith((async () => {
    const cachedResponse = await caches.match(request);

    if (cachedResponse) {
      // Bundles com hash em /assets/* são imutáveis (Cache First puro);
      // Demais recursos (shell HTML, manifesto, CSS de fontes) atualizam via SWR em background
      if (!isHashedViteAsset) {
        event.waitUntil(
          fetch(request)
            .then(async (networkResponse) => {
              if (isCacheableResponse(networkResponse, urlObj)) {
                const cache = await caches.open(CACHE_NAME);
                await cache.put(request, networkResponse.clone());
              }
            })
            .catch(() => {})
        );
      }
      return cachedResponse;
    }

    try {
      const networkResponse = await fetch(request);
      // Cache-on-fetch em runtime para /assets/* (bundles com hash do Vite), shell de mesma origem e fontes .woff2
      if (isCacheableResponse(networkResponse, urlObj)) {
        const clone = networkResponse.clone();
        event.waitUntil(
          caches.open(CACHE_NAME)
            .then((cache) => cache.put(request, clone))
            .catch(() => {})
        );
      }
      return networkResponse;
    } catch {
      // Fallback de navegação offline somente para mode === 'navigate'
      if (request.mode === 'navigate') {
        const fallback =
          (await caches.match('./index.html')) ??
          (await caches.match('./'));
        if (fallback) return fallback;
      }

      return new Response('Offline — Recurso indisponível no cache local.', {
        status: 503,
        statusText: 'Service Unavailable',
        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    }
  })());
});
