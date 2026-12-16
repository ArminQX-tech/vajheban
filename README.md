# Pixel Perfect And Only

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
- Permissions: `storage` and `contextMenus` (no `host_permissions`). The content
  script matches `http://*/*` and `https://*/*` so the closed Shadow DOM
  selection chip can capture words and sentence context on any webpage.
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

