/* ==========================================================
   QR PRO — SERVICE WORKER OFFLINE (PWA)
   Estratégia: Cache First para assets, Network First com Fallback Offline
========================================================== */

const CACHE_NAME = 'qr-pro-pwa-v3.8';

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

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async cache => {
      // 1. Pre-cache local assets first (guaranteed offline baseline)
      await cache.addAll(LOCAL_ASSETS).catch(err => {
        console.warn('[SW] Aviso ao pre-cachear assets locais:', err);
      });
      // 2. Pre-cache external assets with Promise.allSettled so a network error doesn't abort install
      await Promise.allSettled(
        EXTERNAL_ASSETS.map(url =>
          fetch(url, { mode: 'cors' })
            .then(res => {
              if (res && (res.status === 200 || res.type === 'opaque')) {
                return cache.put(url, res);
              }
            })
            .catch(() => {})
        )
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => {
      return Promise.all(
        keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  // Ignora requisições não-GET
  if (event.request.method !== 'GET') return;

  event.respondWith(
    caches.match(event.request).then(cachedResponse => {
      if (cachedResponse) {
        // Stale-While-Revalidate em background
        fetch(event.request).then(networkResponse => {
          if (networkResponse && (networkResponse.status === 200 || networkResponse.type === 'cors')) {
            caches.open(CACHE_NAME).then(cache => cache.put(event.request, networkResponse.clone()));
          }
        }).catch(() => {});
        return cachedResponse;
      }

      // Se não está em cache, busca na rede e armazena
      return fetch(event.request).then(networkResponse => {
        const isCacheable = networkResponse && (networkResponse.status === 200 || networkResponse.type === 'opaque' || networkResponse.type === 'cors');
        if (!isCacheable) {
          return networkResponse;
        }
        const responseToCache = networkResponse.clone();
        caches.open(CACHE_NAME).then(cache => {
          cache.put(event.request, responseToCache);
        });
        return networkResponse;
      }).catch(() => {
        // Se a navegação falhar e estiver offline, retorna o app principal
        if (event.request.mode === 'navigate') {
          return caches.match('./src/qr-pro.html') || caches.match('./index.html') || caches.match('./');
        }
      });
    })
  );
});
