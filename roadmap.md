# VocaVault

## Shipped (UI prototype)

- [x] Build dashboard with search, sorting, priority filtering, favorites, and deletion.
- [x] Build simulated extension popup and floating selection tooltip.
- [x] Add vocabulary export modal and working TSV, CSV, and JSON downloads.
- [x] Rebuild exports around one shared column schema with user-selected words/formats, CSV BOM/RFC 4180, TSV escaping, JSON backup, and printable PDF table.
- [x] Verify all views and exports on desktop and mobile.

## Chrome Extension (Manifest V3)

- [x] **Step 1 — Repo hygiene:** `.gitattributes` (LF checkout), ignore `dist-extension/`, document the extension build.
- [x] **Step 2 — Storage layer:** `chrome.storage.local` adapter with `localStorage` fallback, seed sample words once behind a versioned flag, shared vocabulary repository + sync hook, split the workspace into shared view components.
- [x] **Step 3 — Static SPA + MV3:** `vite.config.extension.ts`, `manifest.json`, popup and dashboard pages, ESM service worker, icons, `scripts/validate-extension.mjs`.
- [x] **Step 4 — Content script:** selection capture with a closed shadow-DOM save chip, sentence extraction, save through the service worker (`Needs translation` fallback, deduplication, and badge feedback).
- [x] **Step 5 - Polish:** self-hosted fonts, loading/empty states, permission review, release zip, docs.
- [x] **Step 6 - Automatic translation:** ordered `CHAT_COMPLETIONS_PROVIDERS` list (any free OpenAI-compatible endpoint/model/key; blank entries skipped), keyless MyMemory fallback, LRU `translation_cache` with quota retry, worker-integrated save (blank translation + `Needs translation` on failure).
- [x] **Step 7 - User-controlled exports:** shared column schema, CSV (BOM/RFC 4180), TSV (escaped), JSON backup, printable PDF table (borders, repeating header, widths/wrapping, RTL/LTR), and dialog controls for formats, priority/status filters, selection, Select all/Clear, Select all words, and selected count.
- [x] **Extension controls:** persisted header power toggle (stops page selection chip/capture while keeping popup/dashboard usable) and dedicated PDF print tab for reliable extension printing.
- [x] **Selection dictionary card:** Translate transitions the compact shadow-DOM chip into a structured card (word, POS/IPA/dictionary audio, RTL Persian translation, framed context, priorities, Save/Saved, Close/Esc) with `window.speechSynthesis` audio fallback, a subtle active-word highlight cleaned up on close, and preserved translation chain/cache and `extensionEnabled` gating.
