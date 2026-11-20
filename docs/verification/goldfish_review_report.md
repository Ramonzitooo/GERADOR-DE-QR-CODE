# EGM Goldfish Resolution Report (`goldfish_review_report.md`)

Target Specification: [GEMINI.md](../../GEMINI.md)
Source Architecture: [Dual-Runtime Architecture](./../designs/dual_runtime_architecture.md)
Date: 2026-11-07

---

## Resolution Ledger

| ID | Priority | Finding Summary | Classification | Resolution Applied |
| :--- | :--- | :--- | :--- | :--- |
| **B1** | 🔴 Blocker | 5-Mode Navigation Topology (`[01]`–`[05]`) & duplicate `### 2.4` heading | `PROPOSE FIX` (Applied) | Updated Section 4 ASCII diagram and subsections `4.1`–`4.6` to include `[02] CARTÕES (#viewCards)` and re-indexed `[03] SCANNER`, `[04] HISTÓRICO`, `[05] LOTE`. Renumbered `### 2.4`–`### 2.9` sequentially in [GEMINI.md](../../GEMINI.md). |
| **B2** | 🔴 Blocker | Omission of Dual-Presentation Architecture (`src/` + `studio/`) & CLI tests | `PROPOSE FIX` (Applied) | Updated Sections 1, 5, 7, and 8 in [GEMINI.md](../../GEMINI.md) and [AGENTS.md](../../AGENTS.md) to document both `src/` (Vanilla PWA v3.8) and `studio/` (React 19 + TypeScript + Vite + Tailwind v4), EGM `README.md` contracts, and CLI verification commands. |
| **B3** | 🔴 Blocker | WCAG 2.2 AA `--fg-muted` drift in `GEMINI.md` and `studio/src/index.css` | `PROPOSE FIX` (Applied) | Updated [GEMINI.md](../../GEMINI.md#L186-L198) and [studio/src/index.css](../../studio/src/index.css#L3-L41) to match `tokens/` (`--fg-muted`: `#545450` Light / `#9E9E96` Dark, `--font-body: 'Space Grotesk'`, dark surfaces `#0C0C0C`/`#191919`/`#242424`, and `:focus-visible` `3px solid var(--accent)` outline). |
| **B4** | 🔴 Blocker | Drift in `StylePresets`, `CARD_THEMES`, `gemini-2.5-flash`, and 16 test assertions | `PROPOSE FIX` (Applied) | Synchronized `CARD_THEMES` (Section 2.2), `gemini-2.5-flash` (Sections 2.9 & 5), `StylePresets` (Section 6.5), and the 16 browser assertions in `tests/test_suite.html` + 8 CLI test suites in `studio/src/utils/qrEngine.test.ts` (Section 8). Removed unimplemented feature claims. |
| **B5** | 🔴 Blocker | Security, privacy, and secret persistence calibration | `PROPOSE FIX` (Applied) | Documented `sessionStorage` isolation of `qrpro-wifi_pw`, `isIncognito()` / `#privacyToggle`, `HISTORY_MAX_ITEMS = 100`, 2 MB file upload cap, 5,000-line batch limit, full URL blocklist (`javascript:`, `data:`, `vbscript:`, `file:`, `about:`), and explicit opt-in notice for Gemini API calls. |
| **M1** | 🟡 Major | Web Worker matrix/SVG offloading vs. main-thread PNG rasterization | `PROPOSE FIX` (Applied) | Clarified in Section 3.4 that `#qr-engine-core` computes ISO/IEC 18004 matrices and SVG strings off the main thread, while `svgToPngBlob` rasterizes on demand via `<canvas>` 2D. |
| **M2** | 🟡 Major | Offline `file:///` and CDN fallback boundaries | `PROPOSE FIX` (Applied) | Documented `Promise.allSettled` CDN caching in `sw.js`, `.material-symbols-outlined` CSS bounding, `sanitizeSvg` DOMParser fallback, and `JSZip` guards in Sections 1.1, 3.2, and 6.2. |
| **M3** | 🟡 Major | Promotional fluff and passive voice in normative sections | `PROPOSE FIX` (Applied) | Rewrote Sections 1–8 in direct, objective engineering prose and active voice. |
| **N1** | 🟢 Nit | Markdown formatting, heading punctuation, and EMVCo field truncation limits | `PROPOSE FIX` (Applied) | Numbered `### 1.1 Pilares Fundamentais`, stripped trailing colons from headings, added `text` language identifiers to ASCII code blocks, aligned tree comments, and specified EMVCo length caps (`<= 25` name, `<= 15` city, `<= 25` `txId`) and QR Version 20 capacity ceiling. |
