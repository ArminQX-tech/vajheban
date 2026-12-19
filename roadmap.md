# VocaVault

## Shipped (UI prototype)
- [x] Build dashboard with search, sorting, priority filtering, favorites, and deletion.
- [x] Build simulated extension popup and floating selection tooltip.
- [x] Add vocabulary export modal and working TSV, CSV, and JSON downloads.
- [x] Verify all views and exports on desktop and mobile.

## Chrome Extension (Manifest V3)
- [x] **Step 1 — Repo hygiene:** `.gitattributes` (LF checkout), ignore `dist-extension/`, document the extension build.
- [x] **Step 2 — Storage layer:** `chrome.storage.local` adapter with `localStorage` fallback, seed sample words once behind a versioned flag, shared vocabulary repository + sync hook, split the workspace into shared view components.
- [x] **Step 3 — Static SPA + MV3:** `vite.config.extension.ts`, `manifest.json`, popup and dashboard pages, ESM service worker, icons, `scripts/validate-extension.mjs`.
- [x] **Step 4 — Content script:** selection capture with a closed shadow-DOM save chip, sentence extraction, save through the service worker (`Needs translation` fallback, deduplication, and badge feedback).
- [x] **Step 5 - Polish:** self-hosted fonts, loading/empty states, permission review, release zip, docs.
- [x] **Step 6 - Automatic translation:** ordered `CHAT_COMPLETIONS_PROVIDERS` list (any free OpenAI-compatible endpoint/model/key; blank entries skipped), keyless MyMemory fallback, LRU `translation_cache` with quota retry, worker-integrated save (blank translation + `Needs translation` on failure).
