# VocaVault — واژه‌بان v1.0.0

[![Latest release](https://img.shields.io/github/v/release/ArminQX-tech/vajheban?style=flat-square&logo=github)](https://github.com/ArminQX-tech/vajheban/releases/latest)
[![GitHub Downloads](https://img.shields.io/github/downloads/ArminQX-tech/vajheban/total?style=flat-square&logo=github&label=downloads)](https://github.com/ArminQX-tech/vajheban/releases)

> **Release status:** The initial source is ready, but the **v1.0.0 GitHub
> Release has not been published yet**. The download links below are prepared
> and will become active once the release is published:
>
> - **Latest ZIP (future):** <https://github.com/ArminQX-tech/vajheban/releases/latest/download/vocavault-v1.0.0.zip>
> - **All releases (future):** <https://github.com/ArminQX-tech/vajheban/releases>
>
> Until then, build the shareable `vocavault-v1.0.0.zip` locally with
> `npm run package:extension`, or install `dist-extension/` directly using the
> manual Chrome steps below.

VocaVault is a Manifest V3 Chrome extension for building a personal English
vocabulary vault while you read the web. Highlight a word to capture it with
its sentence context, translate explicitly between English and Persian in a
dedicated Translator tab in the full dashboard, review and edit your collection,
and export exactly what you choose as CSV, TSV, JSON, or a printable PDF table.

Everything is stored locally in `chrome.storage.local`; there is no account and
no sync service.

## What's included in v1.0.0

- **Selection chip on any webpage** — highlight an English word to open a
  compact Translate / Save / Copy chip in a closed Shadow DOM (host-page CSS
  cannot break it). Translate opens a dictionary-style card with the word,
  part of speech, IPA/audio when a free dictionary lookup has them, and the
  Persian meaning in the sentence context.
- **Translator workspace (EN↔FA)** — a dedicated **Translator** tab in the full
  dashboard with a clean bidirectional translator: Auto / EN→FA / FA→EN
  direction, swap button (⇄), Clear, Translate (`Ctrl`/`Cmd`+`Enter`), and
  Copy / Pronounce English / Save to VocaVault actions. Auto mode detects
  Persian/Arabic vs. Latin script; explicit FA→EN requests are always honored
  and fall back to keyless MyMemory if the proxy upstream fails or echoes the
  input.
- **Dashboard** — search, priority filters, favorites, sorting, in-place
  editing of translation / part of speech / context / source, delete with undo,
  quick settings, and the dedicated Translator tab.
- **Compact popup** — extension power toggle, vault stats, search/filters, word
  list, and footer actions (**Open full dashboard**, **GitHub**, **Export**),
  kept focused without an embedded translator.
- **User-controlled exports** — choose CSV, TSV, JSON, or PDF, filter by
  priority or translation status, and pick exact words before exporting. All
  formats share the same columns and preserve mixed Persian/English text.
- **Privacy-friendly automatic translation** — captured words are translated
  through the deployed proxy worker (with server-side API keys), then
  configurable OpenAI-compatible providers, then keyless MyMemory. Results are
  cached in an LRU `translation_cache`; words still save as
  `Needs translation` when every provider fails.
- **Extension power toggle** — pause page capture and the selection chip from
  the popup or dashboard header without disabling the extension in Chrome.
- **Offline-ready UI** — self-hosted DM Sans and Vazirmatn fonts bundled under
  the MV3 CSP.
- **Popup footer link** — a compact link to the
  [GitHub repository](https://github.com/ArminQX-tech/vajheban) for starring
  the project or reporting issues.

## Setup & installation

### Requirements

- Chrome / Chromium **120 or newer** (Manifest V3)
- Node.js 20+ and npm (only for building from source)

### Manual Chrome install (Load unpacked)

Use this flow for either a downloaded release ZIP (once published) or the
locally built `vocavault-v1.0.0.zip`:

1. Obtain `vocavault-v1.0.0.zip`:
   - **From a local build (available now):** run the build commands below;
     `npm run package:extension` writes `vocavault-v1.0.0.zip` at the repo root.
   - **From GitHub Releases (future):** once the v1.0.0 release is published,
     download
     [`vocavault-v1.0.0.zip`](https://github.com/ArminQX-tech/vajheban/releases/latest/download/vocavault-v1.0.0.zip)
     or browse
     [all releases](https://github.com/ArminQX-tech/vajheban/releases).
2. Extract the ZIP to a permanent folder. The extracted folder must contain
   `manifest.json` at its root (do not select the ZIP itself).
3. Open `chrome://extensions` in Chrome.
4. Enable **Developer mode** (top right).
5. Click **Load unpacked** and select the extracted folder.
6. Pin VocaVault from the extensions menu. Click the toolbar icon to open the
   compact popup; use **Open full dashboard** for the main workspace and the
   **Translator** tab.

If you skipped zipping, you can select `dist-extension/` directly in step 5.
To update a manual install, replace the extracted folder contents (or rebuild
`dist-extension/`) and click the reload icon on the VocaVault card in
`chrome://extensions`.

### Build from source

```sh
git clone https://github.com/ArminQX-tech/vajheban.git
cd vajheban
npm install
npm run build:extension    # → dist-extension/ + static validation
npm run package:extension  # build + validate + vocavault-v1.0.0.zip (shareable ZIP)
```

`npm run package:extension` produces the deterministic, shareable
`vocavault-v1.0.0.zip` (53 files) that can be extracted and loaded unpacked, or
uploaded to the Chrome Web Store once a listing is created. Other useful
scripts:

```sh
npm run dev                # web preview (TanStack Start)
npm run dev:extension      # popup/dashboard in a normal browser tab
npm run validate:extension # static MV3 checks only
npx tsc --noEmit           # typecheck
npm test                   # Vitest suite
npm run lint               # ESLint
```

### Chrome Web Store preparation

The archive produced by `npm run package:extension` is upload-ready for the
Chrome Web Store Developer Dashboard:

1. Create a new item and upload `vocavault-v1.0.0.zip` (the ZIP root is the
   extension folder).
2. Add store listing assets: at least one screenshot (1280×800 or 640×400),
   the 128×128 icon, a short description, and the single-purpose statement
   ("save and review vocabulary words selected while reading web pages, with
   EN↔FA translation and export").
3. Complete the privacy practices form: declare the `storage` permission and
   the anonymous install-ID usage analytics described below. No personal data,
   browsing history, or page content is collected beyond the text explicitly
   submitted for translation.
4. Submit for review. Until the listing is published, use the manual ZIP
   install above.

## Usage guide

### Selection chip (webpages)

1. Highlight an English word or short phrase on any `http://` or `https://`
   page.
2. A compact chip appears near the selection with **Translate**, **Save**, and
   **Copy**. Nothing is translated automatically on selection.
3. **Translate** explicitly requests a translation and opens a dictionary-style
   card with the word, pronunciation/audio when available, Persian meaning,
   and sentence context.
4. **Save** stores the word (with its context and translation, if fetched) in
   your vault. **Copy** copies the selected text.
5. Press `Esc`, click outside, or clear the selection to dismiss the card.
6. To pause capture on all pages, switch off the extension toggle in the popup
   or dashboard header.

### Translator (dashboard workspace)

1. Click the VocaVault toolbar icon, then **Open full dashboard**.
2. Open the **Translator** tab in the sidebar or the dashboard view switcher.
3. Type or paste English or Persian text into the translator box.
4. Choose a direction: **Auto** (detects Persian/Arabic vs. Latin script),
   **EN → FA**, or **FA → EN**. Use **⇄** to swap direction and any existing
   input/output.
5. Press **Translate** or `Ctrl`/`Cmd`+`Enter`.
6. In the result row, use **Copy**, **Pronounce English** (shown when English
   text is available), or **Save to VocaVault** (stores the English word with
   its Persian meaning).

### Dashboard

- Open **Open full dashboard** in the popup.
- Search words, filter by priority, mark favorites, sort the list, and click a
  word to edit its translation, part of speech, context sentence, priority, or
  source link.
- Deleting a word shows an Undo toast.
- Use the settings button for audio pronunciation; the header pill toggles page
  capture on/off.
- The popup stays compact: toggle, vault stats, search/filters, word list, and
  footer actions only.

### Exports (CSV / TSV / JSON / PDF)

1. Open **Export** from the popup footer or the dashboard.
2. Pick one or more formats: CSV (UTF-8 BOM, RFC 4180), TSV, JSON, or PDF.
3. Optionally filter by priority/translation status and select the exact words
   to include (or use **Select all filtered** / **Select all words**).
4. Click download. CSV, TSV, and JSON save directly; PDF opens a print-ready
   table in a dedicated tab so you can save it as PDF.

All formats share the columns: Word, Translation, Context Sentence, Part of
Speech, Priority, Status, Source URL, Created At.

## Privacy & anonymous analytics

- **Local-first vault.** Words, settings, translation cache, and your install
  ID live in `chrome.storage.local` on your device. The web preview falls back
  to `localStorage`; nothing is uploaded to a VocaVault account.
- **Explicit translation only.** Nothing translates automatically: opening the
  popup or dashboard, or simply highlighting text, sends nothing. Text is sent
  for translation only when you press **Translate** (or Save with translation).
  Requests go to the configured translation proxy worker (keys stay
  server-side) or the keyless MyMemory fallback.
- **Anonymous install ID (`installId`).** On first use the extension generates
  a random UUID v4 stored locally as `vocavault.installId.v1` and sends it as
  the `X-Client-Id` header on proxy translation requests. It contains no
  personal information and is not linked to any account or browsing history.
- **Usage analytics (`ANALYTICS_KV`).** The proxy worker optionally records
  daily request counts and unique install IDs in the Cloudflare KV binding
  `ANALYTICS_KV`. Analytics keys expire after **35 days**
  (`ANALYTICS_TTL_SECONDS = 35 × 24 × 60 × 60`). Rate limiting uses a
  short-lived per-IP counter (about 60 seconds); IP addresses are not stored in
  analytics.
- **No PII, no ads, no third-party tracking scripts.** Aggregated stats are
  available only through an admin endpoint protected by a server-side secret.
- **Permissions.** `storage` (local vault), `contextMenus` (optional save
  action), and HTTPS host access for translation endpoints and optional
  dictionary lookups. Content scripts run on `http://*/*` and `https://*/*` to
  show the selection chip.

## Development & repository

- Source: <https://github.com/ArminQX-tech/vajheban>
- Issues & feature requests:
  <https://github.com/ArminQX-tech/vajheban/issues>
- Releases (links become active once the v1.0.0 release is published):
  <https://github.com/ArminQX-tech/vajheban/releases>
- Direct future ZIP link:
  <https://github.com/ArminQX-tech/vajheban/releases/latest/download/vocavault-v1.0.0.zip>
- Release notes: [`RELEASE_NOTES_v1.0.0.md`](./RELEASE_NOTES_v1.0.0.md)
- Architecture notes: [`HANDOFF.md`](./HANDOFF.md) and [`AGENTS.md`](./AGENTS.md)

The extension uses a separate plain-Vite build (`vite.config.extension.ts` +
`vite.config.extension-content.ts`) that emits the static popup, dashboard,
service worker, and classic content script into `dist-extension/`. The existing
TanStack Start app (`vite.config.ts`, `src/routes/*`) remains the web preview.

This project was originally scaffolded with
[Lovable](https://lovable.dev), and the web preview stays connected to the
[Lovable editor](https://lovable.dev/projects/f05c9433-dcc9-46fc-a66e-bc86057b44da).
