---
name: MV3 Builder
description: Build, inspect, and validate the VocaVault Manifest V3 extension in dist-extension (manifest, CSP, service worker, popup, content script, chrome.storage persistence) before loading it unpacked in Chrome.
---

# MV3 Builder

Use this skill whenever you build, change, or verify the Chrome Extension side of
VocaVault. The web preview (`vite.config.ts`, `npm run build`) is a separate
target and must keep working; this skill only covers `dist-extension/`.

## Targets

| Artifact                       | Source                        | Output                                                   |
| ------------------------------ | ----------------------------- | -------------------------------------------------------- |
| Popup (380 × 560)              | `src/extension/popup.html`    | `dist-extension/popup.html`                              |
| Dashboard / options tab        | `src/extension/index.html`    | `dist-extension/index.html`                              |
| Service worker (ESM)           | `src/extension/background.ts` | `dist-extension/background.js`                           |
| Content script (IIFE, classic) | `src/extension/content.ts`    | `dist-extension/content.js`                              |
| Manifest + icons               | `src/extension/public/`       | `dist-extension/manifest.json`, `dist-extension/icons/*` |

## 1. Build

```sh
npm run build:extension    # build dist-extension/ + run static validation
npm run package:extension  # build + validate + create vocavault-v<version>.zip
```

The script runs the Vite pages build, the separate content-script build, and
`scripts/validate-extension.mjs`. Never assemble `dist-extension/` by hand, and
never reuse `.output/` or `dist/` from the TanStack Start build.

If the extension build pipeline is not present yet, this skill only applies from
the moment `vite.config.extension.ts` and the `src/extension/` entry points
exist. Do not fake the output to make a check pass.

## 2. Static validation

Run `scripts/validate-extension.mjs` (it must exit non-zero on failure). If the
script is missing, run the same checks manually with Node:

1. **Manifest shape** — `manifest_version` is `3`; `name`, `version`,
   `description`, `icons`, `action.default_popup`, `background.service_worker`
   are present; `background.type` is `"module"`; `permissions` contains only
   permissions the code actually uses (`storage`, `contextMenus`).
2. **Referenced files exist** — every path in `action.default_popup`,
   `options_ui.page`, `background.service_worker`, `content_scripts[].js/css`,
   `icons`, and `web_accessible_resources` resolves inside `dist-extension/`.
3. **No remote or inline code** — built HTML/JS contains no `http(s)://` script
   `src`, no `eval(`, no `new Function(`, and no inline `<script>` without
   `src`. MV3 blocks these at runtime; fail the build instead.
4. **Content script format** — `content.js` is a single classic IIFE bundle
   (no `import`/`export` statements at top level) and injects its own styles
   (Shadow DOM) instead of importing the page-level Tailwind stylesheet.
5. **Deterministic names** — `popup.html`, `index.html`, `background.js`,
   `content.js` exist at the output root regardless of chunk hashes.
6. **Fonts/assets local** — no Google Fonts or other remote `<link>`; web fonts
   come from `@fontsource/*` bundles.
7. **Storage keys** — `chrome.storage.local` reads/writes use the versioned keys
   `vocavault.words.v1`, `vocavault.settings.v1`, `vocavault.meta.v1`. Flag any
   unversioned key so migrations stay possible.

Report the manifest version, permission list, and output file sizes.

## 3. Runtime smoke test

### Without loading the extension

Serve `dist-extension/` (or run `npm run dev:extension`) and use the Playwright
MCP server (`playwright_*` tools) to check layout and JS errors:

1. `browser_navigate` to `http://localhost:<port>/popup.html`, then
   `browser_resize` to `380 × 560`.
2. `browser_snapshot` — the word list, priority filters, and export menu render.
3. `browser_console_messages` with `level: "error"` — must be empty.
4. Repeat for `/index.html` at `1440 × 900`.

Over `http://`, `chrome.*` is undefined and the adapter falls back to
`localStorage`. This validates rendering only, never the `chrome.storage`
contract.

### With the extension loaded

Manual, in Chrome — required before calling an MV3 change verified:

1. `chrome://extensions` → enable **Developer mode** → **Load unpacked** →
   select `dist-extension/`.
2. Service worker shows **active** (open `Service Worker` if it is idle).
3. Click the toolbar action: popup opens at the intended size, no CSP error in
   DevTools.
4. Add / favorite / delete a word, close the popup, reload the extension, and
   reopen the popup: state survives (this proves `chrome.storage.local`, not the
   `localStorage` fallback).
5. Open the dashboard/options page and confirm it shows the same collection.
6. On a normal `https://` page, select a word and confirm the shadow-DOM chip
   appears; save, then confirm the popup list updates through
   `chrome.storage.onChanged`.
7. Reload the browser and repeat step 4. Seeded sample words must appear exactly
   once (the `vocavault.meta.v1` seed flag prevents re-seeding).

Playwright MCP can automate loaded-extension checks only through
`browser.launchOptions.args` with
`--disable-extensions-except=<abs path>` and `--load-extension=<abs path>` in a
persistent, headed Chromium profile. Treat that as best-effort; the manual
checklist above is the source of truth.

## 4. Failure triage

| Symptom                                       | Likely cause                                                                                                     |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| "Refused to load the script ... violates CSP" | inline/bootstrap script or remote `src` in output HTML                                                           |
| Popup renders blank                           | `base` in `vite.config.extension.ts` mis-resolved asset paths                                                    |
| "Service worker registration failed"          | `background.js` emitted as ESM chunks without `"type": "module"`, or a top-level `import` in a non-module worker |
| `chrome.storage` is undefined                 | page served over `http://` instead of `chrome-extension://`, or missing `"storage"` permission                   |
| Content script injects twice                  | manifest `content_scripts.matches` duplicated by manual injection                                                |
| Popup shows stale data                        | adapter writes but no `chrome.storage.onChanged` subscription                                                    |
| Web preview broke                             | someone edited `vite.config.ts` / `src/routes/*` for extension work                                              |

## 5. Report

State: build command run, validation script result, manifest version and
permissions, file sizes, popup/dashboard smoke result, and which persistence
path was exercised (`chrome.storage.local` vs `localStorage` fallback). Never
claim MV3 verification based only on the `http://` smoke test.
