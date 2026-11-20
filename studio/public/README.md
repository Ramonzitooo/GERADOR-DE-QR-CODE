# Studio PWA Public Assets (`studio/public`)

## Overview
Static PWA manifest (`manifest.webmanifest`), vector icon (`icon.svg`), and offline Service Worker (`sw.js`) for the React 19 Studio build.

## Interface
- `[sw.js:CACHE_NAME]` — Constant `'qrpro-studio-v4.1'`
- `[sw.js:ASSETS_TO_CACHE]` — Pre-cached shell array `['./', './index.html', './manifest.webmanifest', './icon.svg']`

## Invariants
- `[sw.js:fetch]` Ignores non-`GET` requests (`if (event.request.method !== 'GET') return`).
- `[sw.js:fetch]` Only caches network responses when `networkResponse.status === 200 || networkResponse.type === 'cors'`.
- `[sw.js:activate]` Deletes all Cache Storage keys where `key !== CACHE_NAME` before claiming clients.

## Side Effects
- `[sw.js:install]` Opens Cache Storage `'qrpro-studio-v4.1'`, pre-caches `ASSETS_TO_CACHE`, and invokes `self.skipWaiting()`.
- `[sw.js:activate]` Purges outdated Cache Storage entries and calls `self.clients.claim()`.
- `[sw.js:fetch]` Intercepts network `fetch` events, serving cached responses first and writing newly fetched `200`/`cors` responses to Cache Storage, falling back to `./index.html` or `./` when offline.

## Verification
- Run: `node --check public/sw.js` (from `studio/`)
