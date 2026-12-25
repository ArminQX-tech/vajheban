# HANDOFF

Single entry point for any AI coding agent (or human) picking up VocaVault.
Read this before touching code; then read `AGENTS.md` for the binding rules.

- **Repo:** `D:\TranslationExtension\vajheban` (Windows, PowerShell)
- **Remote:** `https://github.com/ArminQX-tech/vajheban.git`
- **Stack:** Vite 8, TypeScript (strict), React 19, TanStack Start, Tailwind v4 + shadcn/ui
- **Goal:** ship the existing VocaVault UI as a Manifest V3 Chrome Extension with
  `chrome.storage.local` persistence, while keeping the TanStack Start app as the
  Lovable/web preview.

---

## 1. Architecture decisions (approved, do not re-litigate)

### Dual build

- **Web preview (untouched):** `vite.config.ts` uses
  `@lovable.dev/vite-tanstack-config`, which force-adds TanStack Start + Nitro
  (Cloudflare preset). Output is `.output/`. A Lovable project is connected, so
  do **not** edit `vite.config.ts`, `src/routes/*`, `src/start.ts`, or
  `src/server.ts`, and never rewrite pushed history.
- **Extension (new):** a separate plain-Vite build with `root: src/extension`,
  emitting a static SPA + MV3 artifacts into `dist-extension/`. Entry points:
  `popup.html` (380×560 action popup), `index.html` (dashboard/options tab),
  `background.js` (ESM service worker), `content.js` (IIFE content script),
  `manifest.json`, `icons/`.
- Shared code lives in `src/features/vocabulary/*` and `src/components/ui/*`.
  Both builds render the same components; do not fork the UI.
- Scripts: `dev:extension`, `build:extension` (pages + content + validator),
  `build:extension:pages`, `build:extension:content`, `icons`,
  `validate:extension`, `package:extension`, `build:all`.

### Storage

- One adapter interface with three implementations:
  `chrome.storage.local` (extension), `localStorage` (web preview),
  in-memory (tests / SSR / private mode fallback).
- View components never call `chrome.storage` or `localStorage` directly; they
  use the `useVocabulary()` hook / store API.
- Versioned keys: `vocavault.words.v1`, `vocavault.settings.v1`,
  `vocavault.meta.v1`. Bump the suffix and add a migration when the shape changes.
- Sample words are seeded **once** behind `meta.seeded === true`, so a user who
  deletes everything keeps an empty vault.
- Automatic translation: captured words go through the ordered fallback chain in
  `src/extension/translation.ts` (custom OpenAI-compatible chat-completions
  entries, then keyless MyMemory) with an LRU `translation_cache` in
  `chrome.storage.local`. When every provider fails or the browser is offline,
  the word is still saved with an empty `translation` and the existing
  "Needs translation" state; the detail dialog edits translation / POS / context /
  source in place.

### Content script (step 4)

- Vanilla DOM + **closed Shadow DOM** chip, its own small CSS (no Tailwind
  injected into host pages). Saves through
  `chrome.runtime.sendMessage` → service worker → `chrome.storage.local`.
- Broad host match (`http://*/*`, `https://*/*`) is accepted for the chip UX.
  Permissions stay `storage` (+ `contextMenus`); `host_permissions` covers
  `https://*/*` plus localhost so any configured chat-completions endpoint works.

---

## 2. Active tooling

| Path                                    | Purpose                                                                                                                                       |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `AGENTS.md`                             | Binding project rules. Lovable block at the top is managed — leave it alone.                                                                  |
| `opencode.json`                         | Project OpenCode config. Declares the Playwright MCP server under `mcp.servers.playwright` (V2 shape; `opencode mcp list` shows `connected`). |
| `.opencode/skills/mv3-builder/SKILL.md` | Build + validate workflow for `dist-extension/`: static checks, Playwright smoke test, manual load-unpacked checklist, failure triage.        |
| `roadmap.md`                            | Phase checklist (mirrors section 3 below).                                                                                                    |
| `.gitattributes`                        | `* text=auto eol=lf`; binaries for ico/png/webp/woff2/zip.                                                                                    |
| `scripts/validate-extension.mjs`        | Static MV3 gate for `dist-extension/`: exits non-zero on manifest, CSP, asset, font, icon, content-script-format, or storage-key failures.    |
| `scripts/package-extension.mjs`         | Deterministic zero-dependency packager writing `vocavault-v<version>.zip` from `dist-extension/`.                                             |
| `scripts/make-icons.mjs`                | Deterministic PNG icon generator (no dependencies). Placeholder art lives in `src/extension/public/icons/`.                                   |

### Verification commands

```sh
npx tsc --noEmit          # typecheck
npm test                  # vitest (jsdom)
npm run build             # TanStack Start web build (.output/)
npm run build:extension   # dist-extension/ + validator
npm run package:extension # build:extension + vocavault-v<version>.zip
npm run dev               # web preview
npm run dev:extension     # popup/dashboard in a normal tab
npm run validate:extension # static checks only
npm run icons             # regenerate placeholder PNG icons
```

Baseline before extension work: `tsc` clean, 2 test files / 8 tests passing,
web build green.

### Non-negotiables

- Do not edit the `<!-- LOVABLE:BEGIN --> … <!-- LOVABLE:END -->` block.
- Do not add Supabase migrations/drizzle, generated files, or secrets.
- Do not force-push, rebase, amend, or squash pushed commits (Lovable syncs
  `main`).
- Keep `dist-extension/`, `dist/`, `.output/` and `*.zip` out of git.
- LF line endings; do not renormalize history.

---

## 3. Progress checklist

### Step 1 — Repo hygiene and project spec — **DONE**

- [x] Add `.gitattributes` (`* text=auto eol=lf`, binary rules for ico/png/webp/woff2/zip).
- [x] Confirm no renormalization commit is needed (`git ls-files --eol` → all `i/lf`).
- [x] Ignore `dist-extension/` and `*.zip` in `.gitignore`.
- [x] Ignore `dist-extension` in `.prettierignore` and `eslint.config.js`.
- [x] Add the VocaVault (Chrome Extension) spec to `AGENTS.md` (Lovable block preserved).
- [x] Add the extension section to `README.md` (build, load-unpacked, storage/permissions).
- [x] Rewrite `roadmap.md` into phased checklists.
- [x] Create `opencode.json` with the Playwright MCP server enabled.
- [x] Create `.opencode/skills/mv3-builder/SKILL.md`; confirmed discovered and MCP connected.
- [x] Re-verify `npx tsc --noEmit` and `npm test` (8/8).

### Step 2 — Storage layer + shared view components — **DONE**

- [x] Create `HANDOFF.md` (this file).
- [x] `src/features/vocabulary/storage.ts`: versioned keys, `StorageArea` interface,
      chrome/localStorage/memory adapters, `ensureSeeded()` with the one-time
      `meta.seeded` flag, CRUD (`addWord`, `updateWord`, `removeWord`,
      `restoreWord`, `setFavorite`, `setPriority`), case-insensitive de-dupe,
      `crypto.randomUUID()` ids with a fallback.
- [x] `src/features/vocabulary/use-vocabulary.ts`: SSR-safe `useVocabulary()`
      hook (`loading | ready | error`), optimistic favorite toggle with error
      rollback, `chrome.storage.onChanged` + `window.storage` resubscription,
      settings persistence, `reload()`.
- [x] Extend `Vocabulary` with optional `sourceUrl` and `needsTranslation()`;
      filtering/export stay in `vocabulary.ts`.
- [x] Split `src/features/vocabulary/workspace.tsx` into
      `components/{logo,icon-button,priority-badge,search-box,dashboard-view,popup-view,selection-preview,export-dialog,settings-dialog,detail-dialog}.tsx`;
      `workspace.tsx` keeps only the shell (sidebar, topbar, view switcher,
      toasts).
- [x] Replace all `useState(sampleWords)` wiring with `useVocabulary()`; persist
      favorites, priority changes, deletions (with undo), settings.
- [x] Detail dialog: edit translation / POS / context, show source link.
- [x] "Needs translation" badge in table and popup when `translation` is blank.
- [x] Topbar storage indicator now reports the real backend
      ("Saved on this device" / "Preview storage" / "Temporary session").
- [x] Tests: `storage.test.ts` (seed idempotency, de-dupe, CRUD, settings,
      chrome→local fallback, blocked localStorage) plus `workspace.test.tsx`
      (seeding, favorite persistence across remount, delete + undo, missing
      translation, empty vault not re-seeded). 24 tests total.
- [x] Verify: `npx tsc --noEmit`, `npm test`, `npm run build`, `npm run lint`
      all green; working tree normalized to LF (77 files) so Prettier no longer
      fails on `␍`.
- [ ] **Local-only check:** manual `npm run dev` browser smoke test is not
      possible in this sandbox (the proxy returns a blank padded document for
      `http://localhost:8080`). On a normal machine: open the dashboard,
      favorite a word, reload, confirm it sticks.

### Step 3 — Static SPA + Manifest V3 — **DONE**

- [x] `src/extension/`: `index.html`, `popup.html`, `main-dashboard.tsx`,
      `main-popup.tsx`, `PopupApp.tsx`, `popup.css`, `background.ts`,
      `content.ts`, `messages.ts`, `public/manifest.json`,
      `public/icons/{16,32,48,128}.png`.
- [x] `vite.config.extension.ts`: `root: src/extension`, `base: "./"`,
      `outDir: dist-extension`, `emptyOutDir: true`, `target: chrome120`,
      React + Tailwind + `@` alias, deterministic `background.js`, hashed
      page chunks under `assets/`.
- [x] `vite.config.extension-content.ts`: IIFE `content.js`, `emptyOutDir: false`,
      `publicDir: false` (otherwise the web preview's favicon/robots.txt leak
      into the extension output), and `@` path alias matching `tsconfig.json`.
- [x] `manifest.json`: MV3, `action.default_popup`, `options_ui` → `index.html`,
      ESM service worker, `permissions: ["storage", "contextMenus"]`, explicit
      `script-src 'self'` CSP, `content_scripts` on http/https (step 4 adds the
      chip; the current script only answers a ping).
- [x] `background.ts`: `onInstalled`/`onStartup` → `ensureSeeded()`; context menu
      on selections with a badge confirmation; `SAVE_SELECTION` message handler
      that saves through the shared store with an empty translation.
- [x] Popup page: renders `ExtensionPopup` at 380×560; "Open dashboard" uses
      `chrome.tabs.create(chrome.runtime.getURL("index.html"))` with an
      `http://` fallback to `./index.html`.
- [x] Icons: `scripts/make-icons.mjs` (deterministic PNG encoder, no new deps).
      The art is placeholder-brand book glyphs; replace before release.
- [x] `scripts/validate-extension.mjs`: manifest shape and permissions, every
      referenced page/icon/content file, real PNG signature + dimensions, no
      remote/inline scripts or remote fonts, relative asset paths, IIFE content
      script with no shared chunks, deterministic entry names, unexpected root
      entries, and versioned storage keys.
- [x] `package.json` scripts: `dev:extension`, `build:extension`,
      `build:extension:pages`, `build:extension:content`, `icons`,
      `validate:extension`, `build:all`.
- [x] TypeScript: `@types/chrome` installed, `"chrome"` in `tsconfig` types,
      both extension config files included.
- [x] Verify: `npm run build:extension` + validator pass; static smoke test of
      `dist-extension/` over `http://127.0.0.1:4180` (Playwright) renders the
      popup at 380×560, the dashboard at 1440×900, shares the collection, and
      keeps a favorited word across reloads through the `localStorage`
      fallback; `npx tsc --noEmit`, `npm test` (24/24), `npm run build`, and
      `npm run lint` stay green.
- [ ] **Local-only check (required before calling MV3 verified):** load
      `dist-extension/` unpacked in Chrome, confirm the service worker is
      active, add/favorite/delete a word, reload the extension, and confirm the
      state survives through `chrome.storage.local` (see §4).

### Step 4 — Content-script selection chip — **DONE**

- [x] Audit & harden Steps 1–3 before Step 4:
      - `storage.ts`: serialize read-modify-write store operations via a
        per-store queue to prevent concurrent clobbering; normalize malformed
        stored records and restrict `sourceUrl` to `http:` / `https:`.
      - `use-vocabulary.ts`: defer `resolveStorageArea()` out of render into
        `useEffect` (true SSR render purity), add monotonic refresh sequencing,
        and make `reload()` retry full seeding/load when `status === "error"`.
      - `PopupApp.tsx`: render an explicit `"error"` state with a `"Try again"`
        action calling `vault.reload()`.
      - `dashboard-view.tsx` & `detail-dialog.tsx`: store `detailId` instead of
        a stale `Vocabulary` snapshot, preserve unsaved text edits across
        priority clicks, and filter `checked` IDs against live words.
      - `vite.config.extension-content.ts`: add `@` alias to match
        `vite.config.extension.ts` and `tsconfig.json`.
- [x] `src/extension/selection-context.ts`: validate selection candidates
      (ignore editable targets, non-letter selections, and paragraph-length
      ranges) and extract the surrounding sentence cleanly using DOM-mapped
      offsets, abbreviation/decimal guards, inline markup support, and centered
      clamping for long sentences.
- [x] `src/extension/selection-chip.ts` + `src/extension/content.ts`: mount a
      closed Shadow DOM (`mode: "closed"`) chip with self-contained inline CSS,
      viewport-clamped positioning, `mousedown` selection preservation,
      `"Saving…"` / `"Saved"` / `"Already saved"` / error states, and Escape /
      outside-click / scroll dismissal while keeping `MESSAGE_PING` and the
      double-injection guard intact.
- [x] `src/extension/worker.ts` + `src/extension/background.ts` +
      `src/extension/messages.ts`: save captured selections through the worker
      with `ensureSeeded()`, word/context/URL sanitization, case-insensitive
      deduplication, empty `translation` (`Needs translation` fallback), and
      debounced green/muted/red badge feedback (`✓` / `!`) on both runtime
      messages and context-menu clicks.
- [x] Tests & verification: 46/46 Vitest tests passing across 7 files
      (`storage.test.ts`, `workspace.test.tsx`, `vocabulary.test.ts`,
      `app-routing.test.tsx`, `selection-context.test.ts`, `worker.test.ts`,
      `selection-chip.test.ts`); `npx tsc --noEmit`, `npm run lint`,
      `npm run build`, `npm run build:extension`, and `npm run validate:extension`
      all green.
- [ ] **Local-only check (required before calling Step 4 verified in Chrome):**
      load `dist-extension/` unpacked in Chrome, highlight a word on an
      `https://` page, verify the closed Shadow DOM chip saves the word +
      sentence context with badge feedback and updates the popup/dashboard
      showing `Needs translation`.

### Step 5 — Polish, self-hosted fonts, & release packaging — **DONE**

- [x] Self-hosted fonts (`@fontsource/dm-sans` 400–700 + `@fontsource/vazirmatn`
      400–600): imported directly in `main-popup.tsx` and `main-dashboard.tsx`
      so the extension works offline under MV3 CSP without modifying
      `vite.config.ts` or the web preview.
- [x] Loading & empty states: polished `PopupApp.tsx` + `popup.css` loading and
      error views with `<Logo compact />` and spacing; differentiated empty-vault
      vs filtered-empty states in `popup-view.tsx` (with `Reset filters`) and
      `dashboard-view.tsx` (with `Capture a word` when empty vs `Reset filters`
      when filtered); verified with `src/extension/popup-app.test.tsx`.
- [x] Permission & static validation review: confirmed `manifest.json` keeps
      minimal base permissions `["storage", "contextMenus"]`, explicit
      `script-src 'self'; object-src 'self'` CSP, and translation `host_permissions`
      (wildcard HTTPS + localhost from Step 6); updated
      `scripts/validate-extension.mjs` to enforce bundled `.woff2` font assets.
- [x] Release packaging & docs: added zero-dependency
      `scripts/package-extension.mjs` and `npm run package:extension` emitting
      `vocavault-v1.0.0.zip` (verified with `python -m zipfile -t`);
      updated `README.md`, `AGENTS.md`, `roadmap.md`, `HANDOFF.md`, and
      `.opencode/skills/mv3-builder/SKILL.md`.
- [x] Verify: `npx tsc --noEmit`, `npm test` (48/48 across 8 files),
      `npm run lint`, `npm run build`, `npm run build:extension`,
      `npm run validate:extension`, and `npm run package:extension` all green.
- [ ] **Local-only check:** exercise the popup, dashboard, and selection chip in
      Chrome from `dist-extension/` (and confirm `vocavault-v1.0.0.zip` uploads/unzips cleanly).

### Step 6 — Automatic translation — **DONE**

- [x] Ordered fallback chain in `src/extension/translation.ts`:
      `CHAT_COMPLETIONS_PROVIDERS` is the single manual list — add any free
      OpenAI-compatible router as `{ id, endpoint, model, apiKey }`, highest
      priority first. Entries missing a key, endpoint, or model are skipped, and
      each request sends a concise English→Persian prompt with the word + context.
      Requests abort after 6s; HTTP errors (including 429), empty output, echoed
      words, and timeouts advance to the next entry. Keyless MyMemory runs last.
- [x] Worker integration: `saveSelection` translates before storing and falls back
      to a blank translation (`Needs translation`) when the cache, providers, or
      network cannot produce one. Duplicate saves skip translation entirely.
- [x] `translation_cache` LRU cache (`src/extension/translation-cache.ts`): keyed
      by normalized word + 200-char context + target language, capped at 3,000
      entries, refreshes `lastAccessedAt` on hits, evicts the oldest entries on
      overflow, and shrinks/retries when storage reports a quota error.
- [x] `manifest.json` allows `https://*/*` (any chat-completions endpoint) plus
      localhost; the validator requires the HTTPS wildcard and rejects any other
      origin pattern.
- [x] Selection chip actions (no auto-translation on selection): the popover
      shows **Translate** / **Save** / **Copy**. Translate explicitly requests a
      translation (`MESSAGE_TRANSLATE_SELECTION`) and transitions the floating
      UI into a structured dictionary card with the word, POS/IPA and dictionary
      audio from a free single-word lookup (omitted when unavailable), Persian
      translation (`dir="auto"`, `lang="fa"`), framed context sentence, priority
      choices, Save/Saved, and × / Close / Esc. The audio button prefers
      dictionary audio and falls back to `window.speechSynthesis`, hiding when
      neither is supported. A subtle in-shadow highlight marks the active word
      while the card is open and is cleaned up on close. Save forwards that
      translation so the worker stores it without a second provider request;
      Copy writes the selection to the clipboard with a brief "Copied" label.
      Escape, outside clicks, and clearing the selection dismiss the chip.
- [x] Tests: 120/120 across 14 files — includes dictionary parsing/lookup,
      dictionary-card transition, optional metadata/audio omission, speech
      synthesis fallback, highlight cleanup on close/Escape, translation
      chain/cache, worker save/translate flows, extension toggle gating, and
      export behavior.
- [x] Verify: `npx tsc --noEmit`, `npm test` (82/82 across 10 files),
      `npm run lint`, `npm run build:extension`.

### Step 7 — User-controlled exports (CSV / TSV / PDF / JSON) — **DONE**

- [x] Shared export schema in `src/features/vocabulary/vocabulary.ts`:
      `Word, Translation, Context Sentence, Part of Speech, Priority, Status,
      Source URL, Created At`; `toExportRecord()` produces aligned rows for
      every format (Priority as English label, Status = `Translated` /
      `Needs translation`).
- [x] Serializers: CSV with UTF-8 BOM, RFC 4180 quoting and CRLF; TSV with
      escaped backslashes/tabs/newlines; JSON array of objects with the same
      fields; print-ready PDF HTML (`buildPdfTableHtml`) with borders, fixed
      percentage widths, wrapping, repeating `<thead>`, A4 landscape page setup
      and `dir="auto"` / `lang="fa"` cells for mixed Persian/English text.
- [x] `src/features/vocabulary/export-download.ts`: multi-format downloads plus
      a dedicated print flow for PDF (copies the app's self-hosted `@font-face`
      rules into the print document so Vazirmatn/DM Sans stay available
      offline). In the extension, the printable HTML is handed through
      `chrome.storage.session` to a real `print.html` tab, because popups close
      when focus moves to the print dialog; the web preview opens a dedicated
      window with an iframe fallback and explicit error feedback.
- [x] Redesigned shared `ExportDialog`: multi-select format cards, priority and
      translation-status filters, per-word checkboxes, Select all (filtered) /
      Select all words / Clear, exact selected count, shared-column summary, and
      a disabled download action until words and a format are chosen. Defaults
      to no selection, or the dashboard's checked rows when opened from
      "Export selected"; the popup now opens the same dialog instead of
      bypassing selection.
- [x] Extension power toggle: persisted `extensionEnabled` setting (default
      true) with a compact cyan/slate pill switch at the far right of the popup
      and dashboard headers; content script unmounts/remounts the selection chip
      on storage changes, the worker rejects page capture while off, and the
      context menu is removed/re-registered accordingly. Popup/dashboard stay
      usable for re-enabling, with a brief `chrome://extensions` note in
      Settings.
- [x] Tests: 109/109 across 13 files — CSV/TSV/JSON formatting, BOM, Persian and
      mixed-direction text, PDF table markup and print-tab handoff/errors,
      selective filtering/exporting, ExportDialog interaction including Select
      all words, workspace selection handoff, extension toggle persistence and
      content-script chip gating.
- [x] Verify: `npx tsc --noEmit`, `npm test`, `npm run lint`,
      `npm run build:extension`, `npm run build`.

---

## 4. Known constraints and gotchas

- **SSR vs extension:** the web preview SSRs. Never read `window`, `localStorage`,
  or `chrome` during render; do it in `useEffect` or behind capability guards.
  The first render must match on server and client (show a loading state, not
  sample data).
- **Chrome APIs over http:** when `dist-extension/` is served at `http://` for
  Playwright checks, `chrome.*` is undefined and the adapter must fall back to
  `localStorage`. That validates rendering only — persistence must be verified in
  a loaded extension.
- **Hydration:** TanStack Start hydrates the dashboard; changing the initial
  `words` value breaks hydration. Load async.
- **Content script:** no ESM imports in `content.js`; MV3 classic script. Use a
  closed shadow root and inline CSS string.
- **Manual de-dupe:** two selects of the same word must not create duplicates
  (case-insensitive, trimmed).
- **Undo:** deletion shows a toast with Undo; restoring must re-write through the
  store, not just local state.
- **Windows:** use PowerShell-compatible commands; `npx` works for MCP and tools.
- **Sandbox web server:** in this sandbox `npm run dev` is served through an
  internal proxy that returns a blank padded document, so browser smoke tests
  against `localhost:8080` are unreliable. Verify UI behaviour with
  `workspace.test.tsx` / `storage.test.ts`, or run `npm run dev` on a normal
  machine.
- **Static extension smoke test:** serving `dist-extension/` with a plain Node
  file server (port 4180 worked here) _is_ reliable, even though `vite dev` is
  not. It still exercises the `localStorage` fallback, never `chrome.storage`.
- **Content build public dir:** `vite.config.extension-content.ts` must keep
  `publicDir: false`, otherwise Vite copies the web preview's
  `public/favicon.ico` and `public/robots.txt` into `dist-extension/` (the
  validator now rejects unexpected root entries).
- **Service worker chunks:** `background.js` is emitted un-hashed at the output
  root and imports hashed `assets/*.js` chunks, which is valid only with
  `"background": { "type": "module" }`. Do not switch the worker to a classic
  script without inlining its dependencies.
- **Extension popup size:** `popup.css` pins `html/body/#root` to 380×560 and
  removes the preview frame from `.popup-window`; keep that in sync with
  `manifest.action.default_popup` smoke checks.
- **Git stat noise:** right after a mass EOL normalization on this virtual
  filesystem, `git status` can list files that are byte-identical to the index.
  `git add -A && git reset -q` refreshes the stat cache without staging content.
