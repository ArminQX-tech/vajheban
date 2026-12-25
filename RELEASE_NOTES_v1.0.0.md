# VocaVault v1.0.0 — Release Notes

**Release date:** 2026-12-25
**Download:** [vocavault-v1.0.0.zip](https://github.com/ArminQX-tech/vajheban/releases/latest/download/vocavault-v1.0.0.zip)
**Releases page:** <https://github.com/ArminQX-tech/vajheban/releases>
**Requires:** Chrome / Chromium 120+ (Manifest V3)

VocaVault is a local-first Chrome extension for collecting English vocabulary
while reading the web, translating explicitly between English and Persian, and
exporting your collection as CSV, TSV, JSON, or PDF.

## Highlights

### Selection chip on any webpage

- Highlight an English word to open a closed-Shadow-DOM chip with **Translate**,
  **Save**, and **Copy** — no automatic translation on selection.
- **Translate** opens a dictionary-style card with the word, part of speech,
  IPA/audio when a free dictionary lookup provides them, Persian translation,
  sentence context, and priority choices.
- Saves through the service worker into `chrome.storage.local`, with the word
  and sentence context stored together.

### Translator workspace (EN ↔ FA)

- Dedicated **Translator** tab in the full dashboard workspace (sidebar and
  view switcher), with a clean full-size bidirectional translator.
- Direction selector: **Auto** (detects Persian/Arabic vs. Latin script),
  **EN → FA**, and **FA → EN**, plus a **⇄ Swap** button.
- Input textarea with **Clear**, **Translate** button, and `Ctrl`/`Cmd`+`Enter`
  shortcut.
- Result actions: **Copy**, **Pronounce English** (when English text is
  available), and **Save to VocaVault** (stores the English word with its
  Persian meaning).
- Explicit FA→EN requests are always honored; if the proxy upstream fails or
  echoes the input, the translator falls back to keyless MyMemory in the same
  direction instead of silently skipping the request.
- Uses the existing translation proxy worker endpoint and the anonymous
  `X-Client-Id` install ID; no personal data is sent.

### Compact popup

- Quick Translator removed from the action popup so it stays focused on the
  extension toggle, vault stats, search/filters, word list, and footer actions
  (**Open full dashboard**, **GitHub**, **Export**).
- Added a compact footer **GitHub** link to
  <https://github.com/ArminQX-tech/vajheban>.

### Dashboard & editing

- Search, priority filters, favorites, sorting, and detail editing for
  translation, part of speech, context, priority, and source URL.
- Delete with Undo toast.
- Extension power toggle in popup and dashboard headers pauses page capture and
  the selection chip without locking the vault.
- Self-hosted DM Sans and Vazirmatn fonts keep the UI consistent and offline-
  ready under the MV3 CSP.

### User-controlled exports

- Export exactly the words you choose as **CSV**, **TSV**, **JSON**, or a
  printable **PDF** table.
- Filter by priority and translation status, select individual words, or use
  Select all (filtered) / Select all words.
- Shared columns across every format: Word, Translation, Context Sentence, Part
  of Speech, Priority, Status, Source URL, Created At.
- CSV includes a UTF-8 BOM and RFC 4180 quoting; TSV escapes tabs/newlines;
  JSON is an array of objects; PDF opens a print-ready RTL/LTR table.

### Translation pipeline

- Ordered provider chain: optional BYOK key, deployed translation proxy worker
  (server-side API key), configured chat-completions providers, then keyless
  MyMemory.
- LRU translation cache in `chrome.storage.local` (3,000 entries).
- Words still save as **Needs translation** when offline or when every provider
  fails; you can edit them later.

### Popup footer

- Compact footer actions: **Open full dashboard**, **GitHub** link to
  <https://github.com/ArminQX-tech/vajheban>, and **Export**.

## Privacy & anonymous analytics

- All vocabulary, settings, cache, and the install ID stay in
  `chrome.storage.local` on your device.
- A random UUID v4 install ID (`installId`, stored locally as
  `vocavault.installId.v1`) is generated locally and sent as `X-Client-Id` on
  translation proxy requests. It contains no personal information.
- Optional proxy analytics use the Cloudflare KV binding `ANALYTICS_KV` and
  store only daily request counts and unique install IDs, with a **35-day TTL**
  (`ANALYTICS_TTL_SECONDS = 35 × 24 × 60 × 60`).
- No PII, no browsing history, no page content collection, and no automatic
  translation when opening the popup/dashboard or selecting text.
- Rate limiting uses a short-lived per-IP counter; IPs are not stored in
  analytics.
- No ads, no third-party tracking scripts, and no account or sync service.

## Installation

### Manual install from the release ZIP

1. Download
   [`vocavault-v1.0.0.zip`](https://github.com/ArminQX-tech/vajheban/releases/latest/download/vocavault-v1.0.0.zip).
2. Extract the ZIP to a permanent folder. The extracted folder must contain
   `manifest.json` at its root (do not select the ZIP itself).
3. Open `chrome://extensions` in Chrome (version 120 or newer) and enable
   **Developer mode** (top right).
4. Click **Load unpacked** and select the extracted folder.
5. Pin VocaVault from the extensions menu and click its toolbar icon to open
   the popup; use **Open full dashboard** for the workspace and **Translator**
   tab.

### Build from source

```sh
git clone https://github.com/ArminQX-tech/vajheban.git
cd vajheban
npm install
npm run package:extension
```

Load `dist-extension/` unpacked in Chrome, or upload
`vocavault-v1.0.0.zip` to the Chrome Web Store Developer Dashboard when
publishing.

## Verification

- `npx tsc --noEmit` — clean
- `npm test` — all Vitest suites passing
- `npm run lint` — no errors
- `npm run build:extension` — `dist-extension/` built and statically validated

## Known notes

- FA→EN quality depends on the upstream translation model's Persian handling;
  the keyless MyMemory fallback covers proxy/upstream failures.
- Chrome Web Store listing publication is separate from the GitHub release; use
  the manual ZIP install until the store listing is live.
