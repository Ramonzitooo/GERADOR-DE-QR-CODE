/* ==========================================================
   QR PRO — SERVICE WORKER OFFLINE (PWA)
   Estratégia: Cache First / Stale-While-Revalidate para assets,
   Fallback de Navegação Offline e Runtime Cache seguro (HTTP/HTTPS)
========================================================== */

const CACHE_NAME = 'qr-pro-pwa-v3.9';

const LOCAL_ASSETS = [
  './',
  './index.html',
  './src/qr-pro.html',
  './src/ai-helper.js',
  './manifest.webmanifest',
  './icon.svg'
];

const EXTERNAL_ASSETS = [
  'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/dompurify/3.0.6/purify.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/html5-qrcode/2.3.8/html5-qrcode.min.js',
  'https://fonts.googleapis.com/css2?family=Archivo+Black&family=JetBrains+Mono:wght@400;500;700;800&family=Space+Grotesk:wght@400;500;600;700&display=swap',
  'https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,400..700,0..1,-50..200'
];

const ALLOWED_CDN_HOSTS = new Set([
  'cdnjs.cloudflare.com',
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

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async cache => {
      // 1. Pre-cache local assets first (guaranteed offline baseline)
      await cache.addAll(LOCAL_ASSETS).catch(err => {
        console.warn('[SW] Aviso ao pre-cachear assets locais:', err);
      });
      // 2. Pre-cache external assets with Promise.allSettled so a network error doesn't abort install
      await Promise.allSettled(
        EXTERNAL_ASSETS.map(async url => {
          try {
            const urlObj = new URL(url);
            const res = await fetch(url, { mode: 'cors' });
            if (isCacheableResponse(res, urlObj)) {
              await cache.put(url, res);
            }
          } catch {
            // Ignora falha individual de CDN durante install offline
          }
        })
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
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

  // Nunca intercepta nem armazena chamadas à API de IA (Google Gemini)
  if (urlObj.hostname === 'generativelanguage.googleapis.com') return;

  const isSameOrigin = urlObj.origin === self.location.origin;
  const isCdn = isAllowedCdn(urlObj);

  // Não intercepta origens de terceiros fora das CDNs permitidas
  if (!isSameOrigin && !isCdn) return;

  event.respondWith((async () => {
    const cachedResponse = await caches.match(request);

    if (cachedResponse) {
      // Stale-While-Revalidate em background protegido por event.waitUntil
      event.waitUntil(
        fetch(request)
          .then(async networkResponse => {
            if (isCacheableResponse(networkResponse, urlObj)) {
              const cache = await caches.open(CACHE_NAME);
              await cache.put(request, networkResponse.clone());
            }
          })
          .catch(() => {})
      );
      return cachedResponse;
    }

    try {
      const networkResponse = await fetch(request);
      if (isCacheableResponse(networkResponse, urlObj)) {
        const responseToCache = networkResponse.clone();
        event.waitUntil(
          caches.open(CACHE_NAME)
            .then(cache => cache.put(request, responseToCache))
            .catch(() => {})
        );
      }
      return networkResponse;
    } catch {
      // Fallback de navegação offline somente para mode === 'navigate'
      if (request.mode === 'navigate') {
        const fallback =
          (await caches.match('./src/qr-pro.html')) ??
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
