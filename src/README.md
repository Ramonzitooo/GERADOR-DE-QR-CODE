# QR PRO Vanilla PWA (`src`)

## Overview
Single-file, zero-build Vanilla ES6+ Progressive Web Application (`qr-pro.html`) and optional client-side Google Gemini 2.5 Flash assistant module (`ai-helper.js`). Embeds a dedicated inline Web Worker (`#qr-engine-core`) for off-main-thread ISO/IEC 18004 Reed-Solomon matrix generation, 11 standardized RFC/EMVCo payload builders and reverse parsers, a 90×50mm @ 300 DPI Executive Business Card Studio, and a multi-fallback optical QR scanner.

## Interface
- `[ai-helper.js:window.QR_AI]` — Global assistant namespace exposing `getApiKey`, `setApiKey`, `hasApiKey`, `explainPayload(payload)`, and `suggestWhatsappMessages(contexto)`.
- `[qr-pro.html:makeQR]` — `(text, eclInput)` ISO/IEC 18004 matrix generator (`QRUtil`, `QRMath`, `QRPolynomial`, `QRBitBuffer`, `RS_BLOCKS`, `utf8Encode`, `isFinderPattern`).
- `[qr-pro.html:window.validateQrMatrixIntegrity]` — `(qrData)` Structural verifier for finder patterns, separators, timing patterns, and dark module.
- `[qr-pro.html:renderCustomSvg]` / `[qr-pro.html:window.generateLocalSvg]` — Vector SVG renderer with custom module shapes (`square`, `rounded`, `dots`), eye styles (`square`, `rounded`, `circle`), frames, and sanitized base64 logo embedding.
- `[qr-pro.html:window.initWebWorker]` / `[qr-pro.html:window.getWorkerInstance]` / `[qr-pro.html:window.isWorkerActive]` — Inline Blob Web Worker lifecycle and status helpers.
- `[qr-pro.html:window.StylePresets]` / `[qr-pro.html:window.applyStylePreset]` — One-click visual style presets (`classic`, `minimal`, `cyber`, `industrial`, `pix`, `whatsapp`).
- `[qr-pro.html:window.svgToPngBlob]` / `[qr-pro.html:window.copyCurrentPreviewToClipboard]` / `[qr-pro.html:window.downloadCurrentPreviewSvg]` / `[qr-pro.html:window.downloadCurrentPreviewPng]` / `[qr-pro.html:window.downloadBlob]` — High-resolution rasterization (up to 3600px / 300 DPI) and clipboard/file export pipeline.
- `[qr-pro.html:window.Types]` / `[qr-pro.html:window.switchType]` / `[qr-pro.html:window.switchAppMode]` — Navigation controllers across the 11 QR payload types and 5 application modes (`[01] GERADOR`, `[02] CARTÕES`, `[03] SCANNER`, `[04] HISTÓRICO`, `[05] LOTE`).
- `[qr-pro.html:window.buildPix]` / `[qr-pro.html:window.crc16]` / `[qr-pro.html:window.buildWifi]` / `[qr-pro.html:window.buildVCard]` / `[qr-pro.html:window.buildICalendar]` / `[qr-pro.html:window.normalizeWhatsappNumber]` — Standardized RFC 6350, RFC 5545, Wi-Fi, WhatsApp, and EMVCo BR Code payload builders.
- `[qr-pro.html:window.detectPayloadType]` / `[qr-pro.html:window.parseEmvTlv]` / `[qr-pro.html:window.parseScannedPayloadToFields]` / `[qr-pro.html:window.fillPayloadIntoForm]` — Multi-protocol payload detector and reverse parser for automatic form population.
- `[qr-pro.html:window.parseBatchItemsFromText]` / `[qr-pro.html:window.handleBatchFileImport]` / `[qr-pro.html:window.handleGenerate]` / `[qr-pro.html:window.handleDownloadAll]` — Batch parser, Web Worker dispatcher, and ZIP archiver.
- `[qr-pro.html:window.startScannerCamera]` / `[qr-pro.html:window.stopScannerCamera]` / `[qr-pro.html:window.toggleCameraFacing]` / `[qr-pro.html:window.scanQrFromFile]` / `[qr-pro.html:window.handleScanSuccess]` — Resilient camera & file optical scanner with native OS camera fallback (`capture="environment"`) and 200% high-contrast filter.
- `[qr-pro.html:window.loadHistory]` / `[qr-pro.html:window.saveHistoryItem]` / `[qr-pro.html:window.deleteHistoryItem]` / `[qr-pro.html:window.clearHistory]` / `[qr-pro.html:window.exportHistoryJson]` / `[qr-pro.html:window.reopenHistoryItem]` / `[qr-pro.html:window.copyHistoryPayload]` — LocalStorage history CRUD and JSON/CSV export.
- `[qr-pro.html:window.initBusinessCardsStudio]` / `[qr-pro.html:window.renderBusinessCardSvg]` / `[qr-pro.html:window.renderCardPngBlob]` / `[qr-pro.html:window.generateCardQrPayload]` / `[qr-pro.html:window.updateCardPreview]` / `[qr-pro.html:window.prefillCardFromContact]` / `[qr-pro.html:window.CARD_THEMES]` — 90×50mm @ 300 DPI Executive Business Card Studio engine.

## Invariants
- `[ai-helper.js:explainPayload]` and `[ai-helper.js:suggestWhatsappMessages]` throw an `Error` if `getApiKey()` is empty or if the HTTP response is not OK.
- `[qr-pro.html:makeQR]` throws an `Error` if the UTF-8 payload exceeds QR Version 20 capacity for the selected ECL (`'L'`, `'M'`, `'Q'`, `'H'`) and enforces ISO/IEC 18004 finder patterns, alignment patterns, timing patterns, dark module at `(moduleCount - 8, 8)`, and BCH format/version bits.
- `[qr-pro.html:validateQrMatrixIntegrity]` requires `qrData.size >= 21`, `(size - 17) % 4 === 0`, dark module at `[size - 8][8] === true`, finder centers at `(3,3)`, `(3,size-4)`, `(size-4,3) === true`, and white 8-module finder separators.
- `[qr-pro.html:renderCustomSvg]` only embeds `logoDataUrl` matching `/^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/i`, clears underlying QR modules within `badgeHalf`, and escapes `frameText` (max 32 chars) against HTML/XML injection.
- `[qr-pro.html:generateLocalSvg]` forces error correction level to `'H'` whenever `logoDataUrl` is truthy, mirroring `[qr-pro.html:initWebWorker]` worker `BATCH` handler.
- `[qr-pro.html:saveState]` never persists `'wifi_pw'` to `localStorage` (uses `sessionStorage` instead); when `privacyToggle` is checked, only keys in `SAFE_PERSIST_KEYS` are written to `localStorage`.
- `[qr-pro.html:isSafeUrlScheme]` rejects URLs starting with `javascript:`, `data:`, `vbscript:`, `file:`, or `about:`.
- `[qr-pro.html:buildPix]` normalizes merchant name (max 25 ASCII uppercase chars), city (max 15 ASCII uppercase chars), `txid` (max 25 alphanumeric chars or `'***'`), and appends a 4-hex-digit CRC16-CCITT (`0xFFFF`, polynomial `0x1021`) over tag `'6304'`.
- `[qr-pro.html:detectPixKey]` validates 11-digit CPF via `[qr-pro.html:validateCPF]`, 14-digit CNPJ via `[qr-pro.html:validateCNPJ]`, e-mail, 10–13 digit phone, or UUIDv4 EVP key.
- `[qr-pro.html:sanitizeSvg]` strips forbidden tags (`script`, `foreignObject`, `iframe`, `object`, `embed`, `audio`, `video`) and event/`xlink` attributes via `DOMPurify` or `DOMParser` fallback.
- `[qr-pro.html:setupLogoUpload]` and `[qr-pro.html:handleBatchFileImport]` reject uploaded files larger than 2 MB (`2 * 1024 * 1024` bytes).
- `[qr-pro.html:parseBatchItemsFromText]` caps batch input parsing at 5,000 lines and deduplicates items via `Set`.
- `[qr-pro.html:handleGenerate]` prompts user confirmation before generating when `transparentBg` is false and WCAG contrast ratio is `< 3.0`; enforces a dynamic worker timeout of `Math.max(12000, items.length * 200)` ms before falling back to main-thread chunked generation.
- `[qr-pro.html:saveHistoryItem]` skips saving when `isIncognito()` is true, payload is empty, or payload/source duplicates the most recent entry; caps stored history at `HISTORY_MAX_ITEMS` (100).
- `[qr-pro.html:startScannerCamera]` refuses live `getUserMedia` streaming when `!window.isSecureContext` or protocol is `file:` or `content:`, displaying the offline native camera fallback notice instead.

## Side Effects
- `[ai-helper.js:setApiKey]` mutates `localStorage` key `'qrpro-gemini-key'`.
- `[ai-helper.js:explainPayload]` and `[ai-helper.js:suggestWhatsappMessages]` send `POST` requests to `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent`.
- `[qr-pro.html:initWebWorker]` creates a `Blob` URL from `#qr-engine-core`, instantiates a background `Worker`, and revokes the ObjectURL after 2000ms.
- `[qr-pro.html:saveState]` writes state keys prefixed with `'qrpro-'` to `localStorage` and `'qrpro-wifi_pw'` to `sessionStorage`.
- `[qr-pro.html:saveHistoryItem]` reads and writes JSON array to `localStorage` key `'qrpro_history_v1'`.
- `[qr-pro.html:renderBatchGrid]` creates an `IntersectionObserver` (`gridObserver`) for lazy SVG rendering and DOM unloading when batch size exceeds 50 items.
- `[qr-pro.html:playScanBeep]` synthesizes an 880Hz sine beep via Web Audio API (`AudioContext`) and triggers device vibration via `navigator.vibrate`.
- `[qr-pro.html:startScannerCamera]` requests camera stream via `navigator.mediaDevices.getUserMedia` (or `Html5Qrcode` fallback), attaches stream to `#scannerVideo`, and runs a `requestAnimationFrame` loop with `BarcodeDetector`.
- `[qr-pro.html:setupPwa]` registers Service Worker `'../sw.js'` via `navigator.serviceWorker.register` on HTTPS/localhost.

## Verification
- Open `../tests/test_suite.html` and `../tests/visual_consistency_runner.html` in a browser (16 automated regression, RFC, WCAG, and ISO 18004 checks).
- Run syntax check on AI helper: `node --check src/ai-helper.js`
