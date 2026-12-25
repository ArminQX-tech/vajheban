# Pixel Perfect And Only

[![GitHub Downloads](https://img.shields.io/github/downloads/ArminQX-tech/VocaVault/total?style=flat-square&logo=github&label=downloads)](https://github.com/ArminQX-tech/VocaVault/releases)

Implement exactly the screenshot and nothing else

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/f05c9433-dcc9-46fc-a66e-bc86057b44da).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Chrome Extension (Manifest V3)

VocaVault is packaged as a Manifest V3 extension. The extension is a separate
static build of the same UI; the TanStack Start app above stays as the web
preview and is not used for packaging.

```sh
npm run build:extension    # → dist-extension/ + static validation
npm run dev:extension      # popup/dashboard in a normal browser tab
npm run validate:extension # re-run the static checks only
npm run package:extension  # build + validate + write vocavault-v<version>.zip
```

To load it: open `chrome://extensions`, enable **Developer mode**, choose
**Load unpacked**, and select the `dist-extension/` folder.

- `chrome.storage.local` is the source of truth in the extension. The web
  preview falls back to `localStorage`, and tests use an in-memory adapter, so
  every view shares one storage interface.
- Permissions: `storage`, `contextMenus`, plus `host_permissions` for
  `https://*/*` and localhost so any configured chat-completions endpoint can be
  reached (keyless MyMemory is the final fallback). The content script matches
  `http://*/*` and `https://*/*` so the closed Shadow DOM selection chip can
  capture words and sentence context on any webpage.
- Automatic translation: saved words go through the ordered list
  `CHAT_COMPLETIONS_PROVIDERS` in `src/extension/translation.ts` — paste any free
  OpenAI-compatible endpoint, free model id, and key, highest priority first.
  Entries with a blank endpoint, model, or key are skipped, then MyMemory runs
  keyless. Results are cached in the LRU `translation_cache` (3,000 entries,
  200-char context in the key). If every provider fails or the browser is offline,
  the word still saves and shows the existing "Needs translation" state.
- Selection chip: selecting text only shows a compact Translate / Save / Copy
  popover — never an automatic translation. Translate transitions into a
  dictionary-style card anchored near the selection with the word, part of
  speech and pronunciation/audio when supplied by a free dictionary lookup
  (omitted otherwise), the Persian translation (`dir="auto"`, `lang="fa"`), the
  sentence context in a framed block, priority choices, Save/Saved, and × /
  Close / Esc. The audio button prefers dictionary audio and safely falls back
  to `window.speechSynthesis` for the selected word; it is omitted when neither
  is supported. While the card is open the active selection gets a subtle
  in-shadow highlight that is removed on close. Styles stay inside a closed Shadow DOM so host page
  CSS cannot break the layout. Save reuses a fetched translation when present,
  and Copy writes the selection with a brief "Copied" label.
- Exports: the shared Export Center (dashboard and popup) lets you choose
  formats (CSV, TSV, PDF, JSON) and exactly which words to include, with
  priority/translation-status filters, checkboxes, Select all (filtered) /
  Select all words / Clear, and an always-visible selected count. Nothing is
  exported until words are selected. Every format uses the same columns: Word,
  Translation, Context Sentence, Part of Speech, Priority, Status, Source URL,
  Created At. CSV is RFC 4180 quoted with a UTF-8 BOM; TSV escapes
  tabs/newlines; JSON is an array of objects with the same fields; PDF opens a
  print-ready table (borders, fixed widths, wrapping, repeating header,
  RTL/LTR) in a dedicated print view/tab so you can save it as PDF.
- Extension power toggle: a compact pill switch at the far right of the popup
  and dashboard headers persists `extensionEnabled` in `chrome.storage.local`.
  Turning it off hides the page selection chip and pauses context-menu/worker
  capture without locking the popup or dashboard. Browser-level disable stays
  in `chrome://extensions`.
- Fonts: the extension bundles self-hosted `@fontsource/dm-sans` and
  `@fontsource/vazirmatn` assets under `dist-extension/assets/` so typography
  works offline under MV3 CSP (`script-src 'self'; object-src 'self'`).
- Validation & packaging: `scripts/validate-extension.mjs` checks the manifest,
  referenced pages and PNG icons, CSP, inline or remote code, self-hosted
  `.woff2` font bundles, relative asset paths, deterministic entry names, the
  IIFE content-script format, and the versioned storage keys.
  `scripts/package-extension.mjs` packages `dist-extension/` into
  `vocavault-v<version>.zip` (ignored by git). Runtime proof still requires
  loading `dist-extension/` unpacked in Chrome.
