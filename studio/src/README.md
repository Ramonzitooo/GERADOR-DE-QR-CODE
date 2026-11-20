# Studio Application Source (`studio/src`)

## Overview
Root React 19 application shell (`App.tsx` and `main.tsx`) orchestrating the 5 operational modes (`generator`, `cards`, `scanner`, `history`, `batch`), theme persistence, custom styling presets, asynchronous chunked batch generation, and high-DPI SVG/PNG export pipelines.

## Interface
- `[App.tsx:App]` — Default exported root React component (`export default function App()`)
- **Child Packages**:
  - [Components (`./components`)](./components/README.md) — Business Card Studio (`BusinessCardStudio`), History View (`HistoryView`), and Optical Scanner (`ScannerView`).
  - [Core Utilities (`./utils`)](./utils/README.md) — ISO/IEC 18004 QR matrix generator (`makeQR`, `generateQrSvgString`), WCAG contrast calculator (`calculateContrastRatio`), and RFC/EMVCo protocol builders and reverse parsers (`buildPix`, `parseEmvTlv`, `parseScannedPayloadToFields`).

## Invariants
- `[App.tsx:addHistoryRecord]` Skips recording when `incognito` is true or `record.payload.trim()` is empty; deduplicates consecutive identical `(payload, source)` pairs against `prev[0]`; caps history length at 100 items (`.slice(0, 100)`).
- `[App.tsx:previewPayload]` Enforces per-protocol validation before building payloads: `whatsapp` requires `>= 8` digits; `url` requires `isSafeUrlScheme(u)` and auto-prefixes `https://` when scheme is missing; `pix` requires non-empty `pix_key`, `pix_name`, and `pix_city`; `wifi` requires non-empty `wifi_ssid`; `vcard` requires at least one of `vc_firstName`, `vc_lastName`, `vc_phone`, or `vc_email`; `event` requires non-empty `ev_title`; `email`, `sms`, `tel`, and `text` require a non-empty first entry; `geo` requires numeric `geo_lat` and `geo_lng`.
- `[App.tsx:previewSvg]` Forces error correction level to `'H'` whenever `logoDataUrl` is set (`ecl: logoDataUrl ? 'H' : ecl`), also enforced in `[App.tsx:handleGenerateBatch]`, `[App.tsx:handleCopyPreviewImage]`, and `[App.tsx:handleDownloadPreview]`.
- `[App.tsx:isInvertedLightOnDark]` Computes relative luminance (`0.299*R + 0.587*G + 0.114*B`) when `!transparentBg` and flags inverted contrast whenever `hexToLum(fgColor) > hexToLum(bgColor)`.
- `[App.tsx:collectBatchItems]` Validates batch inputs per protocol: `>= 8` digits for `whatsapp`, `sms`, and `tel`; `isSafeUrlScheme(u)` and presence of `.` or `:` for `url`; `/^[^\s@]+@[^\s@]+\.[^\s@]+$/` for `email`; non-null `previewPayload` for single-item protocols (`pix`, `wifi`, `vcard`, `event`, `geo`).
- `[App.tsx:handleGenerateBatch]` Guards against re-entrancy (`if (isGeneratingBatch) return`), yields to the browser event loop every 5 items (`i % 5 === 0 || i === total - 1`), and logs at most the first 10 batch results to history (`results.slice(0, 10)`).
- `[App.tsx:svgToPngBlob]` Preserves SVG `viewBox` aspect ratio (`targetH = Math.round(targetW * (vbH / vbW))`) and fills canvas background with `bgColor` only when `!transparentBg`.

## Side Effects
- `[main.tsx:createRoot]` Queries `document.getElementById('root')!` and mounts `<App />` into the DOM.
- `[App.tsx:theme]` Reads `'qrpro-theme'` from `localStorage` on initialization, sets `document.documentElement.setAttribute('data-theme', theme)`, and persists updates to `localStorage` via `useEffect`.
- `[App.tsx:currentType]` Updates CSS custom property `--accent` on `document.documentElement.style` via `useEffect` whenever the active protocol tab changes.
- `[App.tsx:HISTORY_STORAGE_KEY]` Reads, writes, and removes `'qrpro_history_v1'` in `localStorage` during initialization, `[App.tsx:addHistoryRecord]`, item deletion, and history clearing.
- `[App.tsx:showToast]` Enqueues toast state and schedules removal after 3500ms via `setTimeout`.
- `[App.tsx:svgToPngBlob]` Creates an offscreen `<canvas>`, `Image`, and `Blob` object URL (`URL.createObjectURL` / `URL.revokeObjectURL`) to rasterize SVG strings into PNG `Blob`s.
- `[App.tsx:triggerDownload]` Appends, clicks, and removes a temporary `<a>` element on `document.body` to initiate file downloads and revokes `blob:` URLs after 1500ms via `setTimeout`.
- `[App.tsx:handleCopyPreviewImage]` Writes PNG `ClipboardItem` to `navigator.clipboard.write` (with `navigator.clipboard.writeText` also used for PIX and batch item payloads).
- `[App.tsx:handleDownloadAllZip]` Generates a `.zip` archive in memory via `JSZip` (`zip.generateAsync`) and triggers a browser download.
- `[App.tsx:handleImportCsvFile]` Uses `FileReader.readAsText` to import `.csv`/`.txt` batch files (and `FileReader.readAsDataURL` on `[App.tsx:logoInputRef]` to load center logo images).
- `[App.tsx:previewSvg]` Renders SVG strings into the DOM using `dangerouslySetInnerHTML` (also used for `[App.tsx:generatedBatch]` cards).

## Verification
- Run: `npx tsx --test src/utils/qrEngine.test.ts` (from `studio/`)
