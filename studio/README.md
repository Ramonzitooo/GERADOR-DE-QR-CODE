# QR PRO Studio (`studio`)

## Overview
Modular React 19 + TypeScript + Vite + Tailwind CSS v4 implementation of QR PRO (`qr-pro-studio`), bundling the ISO/IEC 18004 QR generator, 90×50mm @ 300 DPI Executive Business Card Studio, resilient optical scanner, local history manager, and non-blocking chunked batch processor.

## Interface
- `[vite.config.ts:default]` — Vite configuration factory (`defineConfig`) registering `@vitejs/plugin-react`, `@tailwindcss/vite`, and `inlineSingleFilePlugin(process.env.SINGLE_FILE === 'true')`, configuring path alias `'@'` to the `studio/` root, and toggling HMR/watch via `process.env.DISABLE_HMR`.
- **Child Subsystems**:
  - [Application Source (`./src`)](./src/README.md) — Root `<App />` shell, feature views (`./src/components`), and core QR/protocol utilities (`./src/utils`).
  - [PWA Public Assets (`./public`)](./public/README.md) — Standalone web manifest, vector icon, and Cache-First Service Worker (`qrpro-studio-v4.1`).

## Invariants
- `[vite.config.ts:server.hmr]` Disables Hot Module Replacement (`hmr: false`) and file watching (`watch: null`) whenever `process.env.DISABLE_HMR === 'true'`.
- `[src/utils/qrEngine.ts:generateQrSvgString]` Enforces `ErrorCorrectionLevel` `'H'` whenever a center logo (`logoDataUrl`) is present.
- `[src/App.tsx:addHistoryRecord]` Never persists history entries when `incognito` mode is active or payload is empty, capping stored history at 100 records.

## Side Effects
- `[public/sw.js:install]` Pre-caches shell assets into Cache Storage `'qrpro-studio-v4.1'`.
- `[src/App.tsx:HISTORY_STORAGE_KEY]` Reads and writes `'qrpro_history_v1'` and `'qrpro-theme'` in browser `localStorage`.

## Verification
- Run unit tests: `npx.cmd tsx --test src/utils/qrEngine.test.ts` (or `npm test`)
- Run typecheck: `npm run lint` (`tsc --noEmit`)
- Run dev server: `npm run dev`
- Run production build: `npm run build`
- Run single-file standalone HTML build: `npm run build:singlefile`
