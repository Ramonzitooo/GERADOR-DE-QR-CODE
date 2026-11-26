/* ==========================================================
   QR PRO STUDIO — SERVICE WORKER OFFLINE (PWA v4.3)
   Estratégia: Pre-cache do shell + Runtime Cache-on-Fetch verificado
   para bundles Vite (/assets/*) e fontes Google Fonts (.woff2)
========================================================== */

const CACHE_NAME = 'qrpro-studio-v4.3';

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

const SENSITIVE_QUERY_RE = /[?&](?:key|api[_-]?key|token|access_token|secret|password)=/i;

function isAllowedCdn(urlObj) {
  return urlObj.protocol === 'https:' && ALLOWED_CDN_HOSTS.has(urlObj.hostname);
}

function isCacheableResponse(response, urlObj) {
  if (!response || !response.ok || response.status !== 200) {
    return false;
  }

  // Bloqueia respostas opacas (status 0), respostas de erro e origens cruzadas não autorizadas
  const isSameOrigin = urlObj.origin === self.location.origin;
  const isCdn = isAllowedCdn(urlObj);

  if (isSameOrigin && response.type !== 'basic') {
    return false;
  }
  if (!isSameOrigin && (!isCdn || response.type !== 'cors')) {
    return false;
  }

  if (response.url) {
    try {
      const finalUrl = new URL(response.url);
      if (finalUrl.origin !== self.location.origin && !isAllowedCdn(finalUrl)) {
        return false;
      }
    } catch {
      return false;
    }
  }

  const cacheControl = (response.headers && response.headers.get('cache-control')) || '';
  if (/\b(?:no-store|private)\b/i.test(cacheControl)) {
    return false;
  }

  return true;
}

function buildFetchForCache(request, isCdn) {
  if (isCdn && request.mode === 'no-cors') {
    return new Request(request.url, { mode: 'cors', credentials: 'omit' });
  }
  return request;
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

  // Nunca intercepta chamadas à API Google Gemini ou URLs com chaves/tokens na query
  if (urlObj.hostname === 'generativelanguage.googleapis.com') return;
  if (SENSITIVE_QUERY_RE.test(urlObj.search)) return;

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
          fetch(buildFetchForCache(request, isCdn))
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
      const fetchTarget = buildFetchForCache(request, isCdn);
      const networkResponse = await fetch(fetchTarget);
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

      return new Response('Você está sem conexão no momento e este recurso não está salvo para uso offline.', {
        status: 503,
        statusText: 'Service Unavailable',
        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    }
  })());
});
