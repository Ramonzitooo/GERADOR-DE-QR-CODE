# QR PRO Dual-Runtime Architecture & Protocol Parity

*   **Author:** QR PRO Engineering
*   **Status:** Approved
*   **Date:** 2026-11-07

--------------------------------------------------------------------------------

## Overview

**QR PRO** provides a 100% client-side, offline-first QR Code generation, 300 DPI executive business card design, batch processing, and optical scanning platform. It is delivered through two synchronized client-side runtimes in the same repository:
1.  **Vanilla PWA ([`../../src/qr-pro.html`](../../src/qr-pro.html))**: Zero-build, single-file HTML5/ES6 application executable directly via `file:///`, `content://`, or static HTTP/PWA hosting, paired with an optional client-side Gemini 2.5 Flash assistant ([`../../src/ai-helper.js`](../../src/ai-helper.js)).
2.  **React 19 Studio ([`../../studio/`](../../studio/README.md))**: Modular React 19 + TypeScript + Vite + Tailwind CSS v4 application isolating pure mathematical and protocol logic in [`../../studio/src/utils/`](../../studio/src/utils/README.md) with automated CLI unit testing.

## The Problem

Maintaining both a portable, zero-build single-file HTML application (`src/qr-pro.html`) for restricted mobile/offline contexts (such as opening directly from Google Drive on Android via `content://` or local `file:///`) and a typed, modular React 19 application (`studio/`) creates a high risk of architectural, visual, and protocol drift across the two runtimes. Without explicit structural contracts and automated parity verification, changes to ISO/IEC 18004 Reed-Solomon generation, EMVCo PIX reverse parsing, or WCAG 2.2 AA design tokens diverge between the two implementations and the technical specification ([`../../GEMINI.md`](../../GEMINI.md)).

## Goals

*   Maintain 100% behavioral and mathematical parity between `src/qr-pro.html` and `studio/src/utils/` across all 11 QR payload builders and reverse parsers (`parseEmvTlv`, `parseScannedPayloadToFields`).
*   Enforce ISO/IEC 18004 structural compliance across QR Versions 1 to 20 (Levels `L`, `M`, `Q`, `H`), including mandatory elevation to Level `H` whenever a center logo (`logoDataUrl`) is present.
*   Guarantee WCAG 2.2 AA contrast (`>= 4.5:1` for text via `--fg-muted: #545450` in Light Mode and `#9E9E96` in Dark Mode; `>= 3.0:1` for UI borders/graphics) and 44×44px touch targets across both runtimes, sourced from [`../../tokens/`](../../tokens/).
*   Maintain resilient offline execution under `file:///`, `content://`, and Service Worker Cache-First PWA contexts (`qr-pro-pwa-v3.8` and `qrpro-studio-v4.1`).

## Non-Goals

*   Introducing server-side backends, cloud databases, or telemetry pipelines.
*   Replacing `src/qr-pro.html` with a build-dependent bundle that breaks direct zero-install `file:///` execution.
*   Supporting QR versions above Version 20 (`97×97` modules), which exceed practical optical camera decoding density on standard mobile screens and 90×50mm business cards.

## Open Questions

*   None (all architectural boundaries resolved during the 2026-11-07 EGM Goldfish Review).

## Critical User Journeys (CUJs)

### CUJ 1: End-to-End Static PIX Generation and Reverse Optical Autofill

*   **Given**: The user is in Mode `[01] GERADOR` with the `PIX` protocol active in either `src/qr-pro.html` or `studio/`.
*   **When**: The user enters a valid CPF/CNPJ/Phone/Email/EVP key, recipient name, city, amount (`BRL`), and `txId`, exports the QR code, scans it in Mode `[03] SCANNER`, and clicks *"Carregar no Gerador"*.
*   **Then**: `buildPix` generates a valid EMVCo BR Code ending with `6304` + 4-digit hex CRC16-CCITT (`0xFFFF`); `parseEmvTlv` and `parseScannedPayloadToFields` extract tags `26` (GUI + key), `54` (amount), `59` (name), `60` (city), and `62.05` (`txid`), repopulating all generator form fields without data loss.

### CUJ 2: 90×50mm @ 300 DPI Executive Business Card Export

*   **Given**: The user switches to Mode `[02] CARTÕES` (`#viewCards` / `BusinessCardStudio`).
*   **When**: The user selects one of the 4 themes (`brutalist-light`, `executive-dark`, `industrial-yellow`, `emerald-studio`), toggles 3mm bleed + crop marks (`includeCropMarks`), and exports as SVG, PNG, or Team Batch ZIP (`cartoes_equipe_300dpi.zip`).
*   **Then**: `renderBusinessCardSvg` produces a sanitized vector SVG (`viewBox="0 0 1135 663"` with bleed or `1063×591` without bleed) containing the embedded vCard 4.0 or WhatsApp QR code, and `svgToPngBlob` rasterizes it at exact 300 DPI print dimensions.

### CUJ 3: Restricted-Context Mobile Scanning (`file:///` or Android `content://`)

*   **Given**: The user opens `src/qr-pro.html` directly from a local file manager or Google Drive viewer where `window.isSecureContext` is false or `navigator.mediaDevices.getUserMedia` is blocked.
*   **When**: The user opens Mode `[03] SCANNER`.
*   **Then**: The scanner displays `#scannerNoticeCard` explaining the browser security restriction without throwing unhandled exceptions, and highlights `#scannerSnapPhotoBtn` (`<input type="file" accept="image/*" capture="environment">`) for immediate native camera decoding.

## Technical Plan (Architecture)

```text
                       ┌──────────────────────────────────────┐
                       │     tokens/*.json (Single Source)    │
                       │  color | spacing | typography | elev │
                       └──────────────────┬───────────────────┘
                                          │
                  ┌───────────────────────┴───────────────────────┐
                  ▼                                               ▼
┌───────────────────────────────────────┐       ┌───────────────────────────────────────┐
│      Vanilla PWA (./src/)             │       │      React 19 Studio (./studio/)      │
│  - src/qr-pro.html (v3.8 Single-File) │◄─────►│  - studio/src/utils/qrEngine.ts       │
│  - Inline Worker (#qr-engine-core)    │Parity │  - studio/src/utils/qrProtocols.ts    │
│  - src/ai-helper.js (gemini-2.5-flash)│       │  - studio/src/App.tsx + components/   │
│  - sw.js (qr-pro-pwa-v3.8)            │       │  - studio/public/sw.js (v4.1)         │
└─────────────────┬─────────────────────┘       └─────────────────┬─────────────────────┘
                  │                                               │
                  ▼                                               ▼
┌───────────────────────────────────────┐       ┌───────────────────────────────────────┐
│      Browser QA Suite (./tests/)      │       │      CLI Test Runner (Node / TSX)     │
│  - tests/test_suite.html (16 checks)  │       │  - studio/src/utils/qrEngine.test.ts  │
│  - tests/visual_consistency_runner    │       │    (8 unit test suites)               │
└───────────────────────────────────────┘       └───────────────────────────────────────┘
```

## Alternatives Considered

### Alternative A: Drop `src/qr-pro.html` and Keep Only the Vite React Build (`studio/`)

*   **Pros**: Eliminates code synchronization between Vanilla ES6 and TypeScript modules.
*   **Cons**: Vite ES module builds (`<script type="module" crossorigin>`) fail due to CORS restrictions when opened directly via `file:///` or Android `content://` without an HTTP server.
*   **Reason for Rejection**: Rejected to preserve 100% zero-install offline portability when opening `src/qr-pro.html` directly from local storage or cloud drive folders.

--------------------------------------------------------------------------------

## Non-Functional Requirements

*   **Security & Privacy (OWASP)**:
    *   Reject `javascript:`, `data:`, `vbscript:`, `file:`, and `about:` schemes in `isSafeUrlScheme`.
    *   Validate `logoDataUrl` against `/^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/i` and sanitize SVGs via `DOMPurify.sanitize` / `sanitizeSvg`.
    *   Isolate `wifi_pw` in `sessionStorage` (`qrpro-wifi_pw`) and bypass `localStorage` history logging whenever `isIncognito()` is enabled.
*   **Performance & Latency**:
    *   Offload batch generation to `#qr-engine-core` Web Worker in `src/qr-pro.html` and async 5-item event-loop chunks in `studio/src/App.tsx`.
    *   Virtualize batch grids larger than 50 items via `IntersectionObserver`.

--------------------------------------------------------------------------------

### Additional Resources

*   [Root Repository Blueprint (`../../README.md`)](../../README.md)
*   [Technical Specification (`../../GEMINI.md`)](../../GEMINI.md)
*   [Engineering Rules (`../../AGENTS.md`)](../../AGENTS.md)
*   [Goldfish Review Resolution Ledger (`../verification/goldfish_review_report.md`)](../verification/goldfish_review_report.md)

--------------------------------------------------------------------------------

## Detailed Implementation Plan

### Target Files Synchronized

#### 1. [`../../GEMINI.md`](../../GEMINI.md) (Modify — Completed)
*   **Scope**: Canonical Specification.
*   **Changes**: Synchronized 5-mode navigation (`[01]`–`[05]`), dual-runtime architecture (`src/` + `studio/`), `--fg-muted` WCAG AA tokens (`#545450` / `#9E9E96`), `StylePresets`, `CARD_THEMES`, `gemini-2.5-flash`, and 16 browser + 8 CLI verification tests.

#### 2. [`../../AGENTS.md`](../../AGENTS.md) (Modify — Completed)
*   **Scope**: Engineering Guidelines.
*   **Changes**: Updated to v3.8+ covering both `src/` and `studio/` and strict OWASP/WCAG 2.2 AA rules.

#### 3. [`../../studio/src/index.css`](../../studio/src/index.css) (Modify — Completed)
*   **Scope**: Studio Design System Stylesheet.
*   **Changes**: Synchronized `--font-body` (`'Space Grotesk'`), `--fg-muted` (`#545450` / `#9E9E96`), dark mode surfaces (`#0C0C0C`, `#191919`, `#242424`), and `:focus-visible` outline (`3px solid var(--accent)`) with `tokens/`.
