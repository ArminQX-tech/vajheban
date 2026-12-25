<!-- LOVABLE:BEGIN -->

> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.

<!-- LOVABLE:END -->

# VocaVault (Chrome Extension)

## Project overview

- **Project name:** VocaVault (the UI prototype codebase is `vajheban`)
- **Workspace path:** `D:\TranslationExtension\vajheban`
- **Stack:** Vite, TypeScript, React 19, TanStack Start, Tailwind v4 + shadcn/ui
- **Goal:** production-ready **Chrome Extension (Manifest V3)** with real extension
  capabilities (manifest, service worker, content script) and persistent storage
  via `chrome.storage.local`, while the existing TanStack Start app stays as the
  Lovable/web preview.

## Application structure

- Keep vocabulary data, filtering, and serialization in
  `src/features/vocabulary/vocabulary.ts`, separate from the shared three-view
  workspace, so every view and export uses the same collection.
- Share one set of view components between the web preview and the extension
  build. Do not fork the dashboard, popup, or selection tooltip into divergent
  copies; extract them into `src/features/vocabulary/components/`.
- Persist vocabulary and settings only through the storage adapter
  (`chrome.storage.local` in the extension, `localStorage` in the web preview,
  in-memory in tests). View components must not call `chrome.storage` or
  `localStorage` directly.
- Keep the extension entry points, manifest, service worker, and content script
  under `src/extension/`. The built extension is `dist-extension/`.
- Define workspace styling and priority colors in the global semantic design
  system so English and Persian views remain visually consistent. The content
  script may only carry its own shadow-DOM styles.

## Current status & verification baseline

- Dependencies, test suite, and the TanStack Start build are verified
  (`npx tsc --noEmit`, `npm test`, `npm run build`, `npm run lint`).
- Steps 1–6 are done: repo hygiene, the storage layer
  (`src/features/vocabulary/storage.ts`, `use-vocabulary.ts`), the shared view
  components under `src/features/vocabulary/components/`, the static MV3
  pipeline (`vite.config.extension.ts`, `vite.config.extension-content.ts`,
  `src/extension/`), the closed Shadow DOM selection chip + sentence
  extraction + worker save pipeline, self-hosted `@fontsource/*` fonts,
  polished loading/empty states, release packaging (`npm run package:extension`
  → `vocavault-v1.0.0.zip`), and automatic translation
  (`src/extension/translation.ts` ordered provider chain + MyMemory fallback with
  the LRU `translation_cache` in `src/extension/translation-cache.ts`), plus
  user-controlled exports (shared schema, CSV/TSV/JSON downloads and printable
  PDF table via the shared `ExportDialog`).
  `npm run build:extension` emits `dist-extension/` and runs
  `scripts/validate-extension.mjs`.
- Loading `dist-extension/` unpacked in Chrome remains the required runtime
  proof for storage, service-worker, and content-script behavior.
- Approved architecture: dual build. `vite.config.ts` and the TanStack Start
  routes stay untouched for the web preview; `vite.config.extension.ts` emits
  the static SPA + MV3 artifacts into `dist-extension/`.

## Build targets

- **Web preview (Lovable):** `npm run build` → `.output/` (SSR/Nitro). Do not
  repurpose this output for the extension.
- **Extension:** `npm run build:extension` → `dist-extension/`, then load that
  folder unpacked in Chrome. Never edit its contents by hand.

## Roadmap & priorities

1. **Hygiene cleanup:** normalize line endings with `.gitattributes` and keep
   the repo tidy before/during structural edits.
2. **Storage layer:** `chrome.storage.local` adapter with a web fallback, seeded
   once behind a versioned flag, plus a shared vocabulary repository/hook.
3. **Manifest V3 & static SPA:** extension build pipeline, `manifest.json`,
   popup and dashboard pages, service worker, icons.
4. **Content script:** live selection capture with a shadow-DOM save chip and
   `chrome.storage` sync. (Optional/as needed.)
5. **Tooling:** keep `scripts/validate-extension.mjs` and the `mv3-builder`
   skill green at each step.
6. **Translation:** user-transparent automatic translation through the ordered
   `CHAT_COMPLETIONS_PROVIDERS` list (any free OpenAI-compatible endpoint/model/key)
   with a keyless MyMemory fallback and an LRU cache; words still save with
   `Needs translation` when no provider yields a result. No BYOK settings UI —
   paste entries directly into that list.

## Working guidelines

- **Be incremental:** one roadmap step at a time; never rewrite everything at
  once.
- **Verify after changes:** run type-checking, tests, the web build, and the
  extension build/validation after significant edits. Report broken assumptions
  (SSR/Nitro vs. static bundling, `chrome.*` types).
- **Preserve existing UI/UX:** keep working flows and vocabulary features intact
  while wiring real extension mechanics underneath.
- **Ask before destructive changes:** confirm before deleting files, altering
  `vite.config.ts`/routing, force-pushing, rebasing, or rewriting pushed history.
- **Line endings:** LF in the repository (`* text=auto eol=lf`). Do not commit
  CRLF files or renormalize existing history.
