# Studio UI Feature Views (`studio/src/components`)

## Overview
Modular React 19 view components for the QR PRO Studio: the 90×50mm @ 300 DPI Executive Business Card Studio (`BusinessCardStudio.tsx`), the filterable LocalStorage History manager (`HistoryView.tsx`), and the resilient multi-source Optical QR Scanner (`ScannerView.tsx`).

## Interface
- `[BusinessCardStudio.tsx:BusinessCardStudio]` — `React.FC<BusinessCardStudioProps>` (`{ moduleStyle, eyeStyle, logoDataUrl, showToast }`)
- `[HistoryView.tsx:HistoryRecord]` — Interface `{ id: string; type: QRProtocolType; source: 'gen' | 'scan'; label: string; payload: string; timestamp: number }`
- `[HistoryView.tsx:HistoryView]` — `React.FC<HistoryViewProps>` (`{ items, onReopen, onDelete, onClearAll, onExportJson, onExportCsv, showToast }`)
- `[ScannerView.tsx:ScannerView]` — `React.FC<ScannerViewProps>` (`{ onScanSuccess, onReopenInGenerator, onConfigureAiKey, showToast }`)

## Invariants
- `[BusinessCardStudio.tsx:activeContact]` Falls back to `contacts[0]` when `contacts[selectedIndex]` is `undefined`.
- `[BusinessCardStudio.tsx:generateCardSvgForContact]` Normalizes non-empty website URLs by prepending `'https://'` if they do not start with `'http'`, and builds either a WhatsApp URL (when `qrTarget === 'whatsapp'`) or a vCard 4.0 payload.
- `[BusinessCardStudio.tsx:svgToPngBlob]` Defaults to `1135x663` px and rejects if 2D canvas context is unavailable, PNG blob conversion fails, or SVG image loading fails.
- `[BusinessCardStudio.tsx:handleDownloadActivePng]` Uses `1135x663` px when `includeCropMarks` is true and `1063x591` px when false.
- `[BusinessCardStudio.tsx:handleDownloadBatchZip]` Guards against concurrent export or empty contact list (`isExportingZip || contacts.length === 0`) and uses `1135x663` px (with crop marks) or `1063x591` px (without crop marks).
- `[BusinessCardStudio.tsx:handleImportCsvRows]` Requires at least one non-empty line split by `/\r?\n/` and parses fields split by `/[;,|\t]/` with fallback defaults.
- `[BusinessCardStudio.tsx:BusinessCardStudio]` Contact deletion is only rendered and permitted when `contacts.length > 1 && idx === selectedIndex`, clamping `selectedIndex` to `Math.max(0, idx - 1)`.
- `[HistoryView.tsx:filtered]` Filters items by source (`'scan' | 'gen'`), protocol type (`'whatsapp' | 'pix' | 'wifi' | 'url' | 'vcard'`), and case-insensitive substring match of `searchQuery` against `payload`, `label`, or `type`.
- `[HistoryView.tsx:HistoryView]` Disables Export JSON and Clear All buttons when `items.length === 0`.
- `[ScannerView.tsx:handleDecoded]` Ignores empty strings (`!text`), stops active camera before setting `scannedResult`, classifies payload with `detectPayloadType(text)`, and invokes `onScanSuccess(text, detected)`.
- `[ScannerView.tsx:scanFrameLoop]` Requires `video.readyState >= 2` before reading frames, applies `'contrast(200%) grayscale(100%)'` when `highContrastFilter` is enabled, and calls `jsQR` with `{ inversionAttempts: 'attemptBoth' }`.
- `[ScannerView.tsx:startCamera]` Requires `navigator.mediaDevices && navigator.mediaDevices.getUserMedia` and requests video with `facingMode: { ideal: facingMode }`, `1280x720` ideal resolution, and `audio: false`.
- `[ScannerView.tsx:decodeImageFile]` Downscales uploaded images proportionally so neither dimension exceeds `maxDim = 1400`, fills canvas background with `'#FFFFFF'` prior to drawing, and runs `jsQR` with `{ inversionAttempts: 'attemptBoth' }`.
- `[ScannerView.tsx:ScannerView]` External link anchor is rendered only when `scannedResult.type === 'url' && isSafeUrlScheme(scannedResult.payload)`, prepending `'https://'` if the payload lacks a scheme matching `/^[a-zA-Z][a-zA-Z0-9+.-]*:/i`.

## Side Effects
- `[BusinessCardStudio.tsx:downloadSvg]` Creates a Blob Object URL, appends a temporary `<a>` element to `document.body` to trigger file download, removes the element, and revokes the Object URL after 1500ms.
- `[BusinessCardStudio.tsx:svgToPngBlob]` Instantiates an offscreen `<canvas>` and `Image`, creates and revokes a Blob Object URL, and rasterizes SVG markup into a PNG `Blob`.
- `[BusinessCardStudio.tsx:handleDownloadActivePng]` Downloads rasterized PNG via temporary `<a>` in `document.body`, revokes Object URL after 1500ms, and triggers `showToast`.
- `[BusinessCardStudio.tsx:handleDownloadBatchZip]` Generates a ZIP archive using `JSZip`, triggers browser download via temporary `<a>` in `document.body`, revokes Object URL after 1500ms, and calls `showToast`.
- `[BusinessCardStudio.tsx:BusinessCardStudio]` Injects `activeCardSvg` into the DOM via `dangerouslySetInnerHTML`.
- `[HistoryView.tsx:HistoryView]` Writes `item.payload` to `navigator.clipboard.writeText` and invokes `showToast`, `onReopen`, `onDelete`, `onClearAll`, and `onExportJson` callbacks.
- `[ScannerView.tsx:startCamera]` Requests camera access via `navigator.mediaDevices.getUserMedia`, binds `MediaStream` to `videoRef.current.srcObject`, starts video playback, and initiates `requestAnimationFrame` loop.
- `[ScannerView.tsx:stopCamera]` Cancels active `requestAnimationFrame` (`rafRef.current`), stops all `MediaStreamTracks` in `streamRef.current`, and pauses/clears `videoRef.current`.
- `[ScannerView.tsx:useEffect]` Automatically starts or stops the camera stream when `activeTab` or `facingMode` changes, and cleans up the camera on unmount.
- `[ScannerView.tsx:scanFrameLoop]` Draws video frames to a 2D canvas (`willReadFrequently: true`), extracts `ImageData` via `ctx.getImageData`, and schedules recursive `requestAnimationFrame` calls.
- `[ScannerView.tsx:decodeImageFile]` Creates and revokes Object URLs for uploaded `File` objects, draws image to an offscreen `<canvas>` to read `ImageData`, and calls `showToast` on error/warning.
- `[ScannerView.tsx:ScannerView]` Writes `scannedResult.payload` to `navigator.clipboard.writeText` and triggers hidden file inputs (`fileInputRef`, `nativeSnapInputRef`).

## Verification
- Run: `npx tsx --test src/utils/qrEngine.test.ts` (from `studio/`)
