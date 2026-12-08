/* ==========================================================
   QR PRO — SERVICE WORKER OFFLINE (PWA v4.0)
   Estratégia: Cache First / Stale-While-Revalidate para assets verificados,
   Fallback de Navegação Offline e Bloqueio Estrito contra Cache Poisoning
========================================================== */

const CACHE_NAME = 'qr-pro-pwa-v4.1.1';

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

const SENSITIVE_QUERY_RE = /[?&](?:key|api[_-]?key|token|access_token|secret|password)=/i;

function isAllowedCdn(urlObj) {
  return urlObj.protocol === 'https:' && ALLOWED_CDN_HOSTS.has(urlObj.hostname);
}

function isCacheableResponse(response, urlObj) {
  if (!response || !response.ok || response.status !== 200) {
    return false;
  }

  // Bloqueia respostas opacas (status 0), erros de rede ou redirecionamentos para origens não confiáveis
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

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async cache => {
      // 1. Pre-cache local assets first (guaranteed offline baseline)
      await cache.addAll(LOCAL_ASSETS).catch(err => {
        console.warn('[SW] Aviso ao pre-cachear assets locais:', err);
      });
      // 2. Pre-cache external assets via CORS verificado (nunca armazena erro ou resposta opaca)
      await Promise.allSettled(
        EXTERNAL_ASSETS.map(async url => {
          try {
            const urlObj = new URL(url);
            const res = await fetch(url, { mode: 'cors', credentials: 'omit' });
            if (isCacheableResponse(res, urlObj)) {
              await cache.put(url, res);
            }
          } catch {
            // Ignora falha individual de CDN durante instalação offline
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

  // Nunca intercepta nem armazena chamadas à API de IA ou URLs com credenciais na query
  if (urlObj.hostname === 'generativelanguage.googleapis.com') return;
  if (SENSITIVE_QUERY_RE.test(urlObj.search)) return;

  const isSameOrigin = urlObj.origin === self.location.origin;
  const isCdn = isAllowedCdn(urlObj);

  // Não intercepta origens de terceiros fora das CDNs HTTPS permitidas
  if (!isSameOrigin && !isCdn) return;

  event.respondWith((async () => {
    const cachedResponse = await caches.match(request);

    if (cachedResponse) {
      event.waitUntil(
        fetch(buildFetchForCache(request, isCdn))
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
      const fetchTarget = buildFetchForCache(request, isCdn);
      const networkResponse = await fetch(fetchTarget);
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

      return new Response('Você está sem conexão no momento e este recurso não está salvo para uso offline.', {
        status: 503,
        statusText: 'Service Unavailable',
        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    }
  })());
});
