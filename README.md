# VocaVault — واژه‌بان v1.0.0

[![Latest release](https://img.shields.io/github/v/release/ArminQX-tech/vajheban?style=flat-square&logo=github)](https://github.com/ArminQX-tech/vajheban/releases/latest)
[![GitHub Downloads](https://img.shields.io/github/downloads/ArminQX-tech/vajheban/total?style=flat-square&logo=github&label=downloads)](https://github.com/ArminQX-tech/vajheban/releases)

[**⬇ Download VocaVault v1.0.0 (vocavault-v1.0.0.zip)**](https://github.com/ArminQX-tech/vajheban/releases/latest/download/vocavault-v1.0.0.zip)

> **Release status / وضعیت انتشار:** GitHub Release `v1.0.0` is published and
> the download links below are active. / نسخهٔ `v1.0.0` در GitHub منتشر شده و
> لینک‌های دانلود زیر فعال هستند.

All releases are listed at
<https://github.com/ArminQX-tech/vajheban/releases>. You can also build the
shareable `vocavault-v1.0.0.zip` locally with `npm run package:extension`, or
install `dist-extension/` directly using the manual Chrome steps below.

VocaVault is a Manifest V3 Chrome extension for building a personal English
vocabulary vault while you read the web. Highlight a word to capture it with
its sentence context, translate explicitly between English and Persian in a
dedicated Translator tab in the full dashboard, review and edit your collection,
and export exactly what you choose as CSV, TSV, JSON, or a printable PDF table.

Everything is stored locally in `chrome.storage.local`; there is no account and
no sync service.

**واژه‌بان (VocaVault)** یک افزونهٔ Chrome (Manifest V3) برای ساخت والت شخصی
واژگان انگلیسی در حین خواندن وب است: انتخاب واژه همراه با جملهٔ زمینه، ترجمهٔ
صریح انگلیسی ↔ فارسی در تب **Translator** داشبورد، ویرایش مجموعه، و خروجی
CSV/TSV/JSON/PDF. همهٔ داده‌ها به‌صورت محلی در `chrome.storage.local` ذخیره
می‌شوند؛ حساب کاربری یا همگام‌سازی ابری وجود ندارد.

## Manual Installation (نصب دستی روی Chrome)

**Direct download / دانلود مستقیم:**
[`vocavault-v1.0.0.zip`](https://github.com/ArminQX-tech/vajheban/releases/latest/download/vocavault-v1.0.0.zip)
· [All releases / همهٔ نسخه‌ها](https://github.com/ArminQX-tech/vajheban/releases)

> **Active once published / فعال پس از انتشار:** `v1.0.0` is published, so the
> download link above is active. / نسخهٔ `v1.0.0` منتشر شده و لینک دانلود بالا
> فعال است.

### English

1. Download
   [`vocavault-v1.0.0.zip`](https://github.com/ArminQX-tech/vajheban/releases/latest/download/vocavault-v1.0.0.zip)
   (Chrome / Chromium 120 or newer).
2. Extract the ZIP to a permanent folder and **keep the extracted folder in
   place**. `manifest.json` must be at the root of the extracted folder (not
   nested inside an extra subfolder).
3. Open `chrome://extensions` in Chrome.
4. Enable **Developer mode** (top-right toggle).
5. Click **Load unpacked** and select the extracted folder (the folder that
   contains `manifest.json`).
6. Pin VocaVault from the extensions menu and click its toolbar icon to open
   the compact popup; use **Open full dashboard** for the workspace and the
   **Translator** tab.

If you built locally, you can select `dist-extension/` in step 5 instead. To
update a manual install, replace the folder contents with the new release and
click the reload icon on the VocaVault card in `chrome://extensions`.

### فارسی

۱. فایل
[`vocavault-v1.0.0.zip`](https://github.com/ArminQX-tech/vajheban/releases/latest/download/vocavault-v1.0.0.zip)
را دانلود کنید (Chrome / Chromium نسخهٔ ۱۲۰ یا جدیدتر).

۲. فایل ZIP را در یک پوشهٔ دائمی از حالت فشرده خارج کنید و **پوشهٔ استخراج‌شده را
در همان محل نگه دارید**. فایل `manifest.json` باید مستقیماً در ریشهٔ پوشه باشد
(نه داخل یک زیرپوشهٔ اضافه).

۳. در Chrome آدرس `chrome://extensions` را باز کنید.

۴. گزینهٔ **Developer mode** (حالت توسعه‌دهنده) را در بالای سمت راست روشن کنید.

۵. روی **Load unpacked** (بارگذاری بستهٔ توسعه‌نیافته) کلیک کنید و پوشهٔ
استخراج‌شده را انتخاب کنید؛ همان پوشه‌ای که `manifest.json` در آن قرار دارد.

۶. افزونهٔ VocaVault را از منوی Extensions پین کنید و با کلیک روی آیکون نوار
ابزار، پاپ‌آپ فشرده را باز کنید. برای فضای کاری اصلی و تب **Translator**، روی
**Open full dashboard** بزنید.

اگر افزونه را خودتان به‌صورت محلی ساخته‌اید، در مرحلهٔ ۵ می‌توانید پوشهٔ
`dist-extension/` را انتخاب کنید. برای به‌روزرسانی نصب دستی، محتویات پوشه را با
نسخهٔ جدید جایگزین کنید و در `chrome://extensions` روی آیکون بارگذاری مجدد
(Reload) کارت VocaVault کلیک کنید.

### Install screenshots (اسکرین‌شات‌های نصب)

Captured from a clean Chrome profile with the published `vocavault-v1.0.0.zip`
(no personal data). / گرفته‌شده از یک پروفایل تمیز Chrome با فایل منتشرشدهٔ
`vocavault-v1.0.0.zip` (بدون هیچ دادهٔ شخصی).

1. Extract the ZIP — `manifest.json` sits at the folder root. / استخراج ZIP —
   فایل `manifest.json` در ریشهٔ پوشه است.

   ![Extracted folder with manifest.json at the root](docs/install-screenshots/01-extract-folder.png)

2. Open `chrome://extensions` and enable **Developer mode**. / صفحهٔ
   `chrome://extensions` را باز کنید و **Developer mode** را روشن کنید.

   ![chrome://extensions with Developer mode enabled](docs/install-screenshots/02-chrome-extensions-dev-mode.png)

3. Click **Load unpacked** and select the extracted folder — VocaVault 1.0.0
   appears, enabled. / روی **Load unpacked** کلیک کنید و پوشهٔ استخراج‌شده را
   انتخاب کنید؛ VocaVault نسخهٔ ۱.۰.۰ فعال ظاهر می‌شود.

   ![VocaVault loaded and enabled](docs/install-screenshots/03-load-unpacked-loaded.png)

4. The compact popup (GitHub link in the footer; no embedded translator). /
   پاپ‌آپ فشرده (لینک GitHub در فوتر؛ مترجم داخل پاپ‌آپ نیست).

   ![Compact popup](docs/install-screenshots/04-popup-compact.png)

5. The full dashboard with the **Translator** workspace active. / داشبورد کامل
   با فضای کاری **Translator** فعال.

   ![Dashboard Translator workspace](docs/install-screenshots/05-dashboard-translator.png)

## How to Use (نحوهٔ استفاده)

### English

- **Compact popup:** Click the VocaVault toolbar icon to open the compact popup
  with the extension power toggle, vault stats, search/filters, and word list.
  Its footer has **Open full dashboard**, **Export**, and a **GitHub** link to
  <https://github.com/ArminQX-tech/vajheban>. The translator is not embedded in
  the popup.
- **Full Dashboard Translator:** Open **Open full dashboard**, then the
  **Translator** tab (sidebar or view switcher). Choose **Auto** (detects
  Persian/Arabic vs. Latin script), **EN → FA**, or **FA → EN**, optionally use
  **⇄ Swap**, type text, and press **Translate** or `Ctrl`/`Cmd`+`Enter`. Use
  **Copy**, **Pronounce English**, or **Save to VocaVault** (stores the English
  word with its Persian meaning). Explicit FA→EN requests are always honored and
  fall back to MyMemory if the proxy fails.
- **Selection chip (explicit action):** Highlight an English word or short
  phrase on any `http://` or `https://` page. A chip appears with **Translate**,
  **Save**, and **Copy**; nothing is translated automatically on highlight.
  **Translate** sends the request only after your click, and **Save** stores the
  word with its sentence context in your vault.
- **Exports (CSV / TSV / JSON / PDF):** Open **Export** from the popup footer or
  dashboard, choose formats, optionally filter by priority/translation status,
  and select the exact words to include. CSV, TSV, and JSON download directly;
  PDF opens a print-ready table in a tab so you can save it as PDF.

### فارسی

- **پاپ‌آپ فشرده:** با کلیک روی آیکون VocaVault در نوار ابزار، پاپ‌آپ فشرده شامل
  کلید روشن/خاموش افزونه، آمار والت، جستجو/فیلتر و فهرست واژه‌ها باز می‌شود. در
  پایین آن **Open full dashboard**، **Export** و لینک **GitHub**
  (<https://github.com/ArminQX-tech/vajheban>) قرار دارد؛ مترجم داخل پاپ‌آپ نیست.
- **مترجم در داشبورد کامل (Translator):** روی **Open full dashboard** کلیک کنید و
  تب **Translator** را از نوار کناری یا نوار جابه‌جایی نماها باز کنید. جهت را روی
  **Auto** (تشخیص خودکار فارسی/عربی در برابر لاتین)، **EN → FA** یا **FA → EN**
  بگذارید؛ در صورت نیاز با **⇄** جهت را عوض کنید، متن را وارد کنید و **Translate**
  یا `Ctrl`/`Cmd`+`Enter` را بزنید. از **Copy**، **Pronounce English** (تلفظ
  انگلیسی) یا **Save to VocaVault** (ذخیرهٔ واژهٔ انگلیسی همراه با معنی فارسی)
  استفاده کنید. درخواست صریح FA→EN همیشه انجام می‌شود و در صورت خطای پروکسی از
  MyMemory استفاده می‌شود.
- **چیپ انتخاب متن (فقط با اقدام صریح):** یک واژه یا عبارت انگلیسی را در صفحه‌های
  `http://` یا `https://` هایلایت کنید تا چیپ **Translate / Save / Copy** ظاهر
  شود. با صرف هایلایت کردن، هیچ ترجمه‌ای خودکار انجام نمی‌شود؛ درخواست ترجمه فقط
  پس از کلیک روی **Translate** ارسال می‌شود. **Save** واژه را همراه جملهٔ زمینه
  در والت ذخیره می‌کند.
- **خروجی‌گیری (CSV / TSV / JSON / PDF):** از پایین پاپ‌آپ یا داشبورد، **Export**
  را باز کنید. قالب‌ها را انتخاب کنید، در صورت نیاز بر اساس اولویت یا وضعیت
  ترجمه فیلتر کنید و واژه‌های موردنظر را انتخاب کنید. CSV، TSV و JSON مستقیماً
  دانلود می‌شوند؛ PDF در یک تب آمادهٔ چاپ باز می‌شود تا آن را به‌صورت PDF ذخیره
  کنید.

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

## Setup & build

### Requirements

- Chrome / Chromium **120 or newer** (Manifest V3)
- Node.js 20+ and npm (only for building from source)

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

## Privacy & anonymous analytics

### English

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

### فارسی

- **ذخیره‌سازی محلی:** واژه‌ها، تنظیمات، حافظهٔ ترجمه و شناسهٔ نصب فقط در
  `chrome.storage.local` روی دستگاه شما ذخیره می‌شوند؛ حساب کاربری یا
  همگام‌سازی ابری وجود ندارد.
- **ترجمه فقط با اقدام صریح:** باز کردن پاپ‌آپ یا داشبورد، یا فقط هایلایت کردن
  متن، هیچ داده‌ای ارسال نمی‌کند. متن فقط زمانی که **Translate** را بزنید (یا
  همراه ترجمه ذخیره کنید) به Cloudflare Worker یا MyMemory فرستاده می‌شود.
- **شناسهٔ ناشناس نصب (`installId`):** یک UUID v4 تصادفی به‌صورت محلی با کلید
  `vocavault.installId.v1` ساخته می‌شود و در هدر `X-Client-Id` همراه درخواست‌های
  ترجمه به Cloudflare Worker ارسال می‌شود؛ هیچ اطلاعات شخصی ندارد.
- **آمار در Cloudflare KV (`ANALYTICS_KV`):** Worker به‌صورت اختیاری فقط شمارش
  روزانهٔ درخواست‌ها و شناسه‌های ناشناس نصب را در `ANALYTICS_KV` نگه می‌دارد؛ این
  کلیدها پس از **۳۵ روز** (35-day TTL) منقضی می‌شوند.
- **بدون PII:** هیچ اطلاعات شخصی (PII)، تاریخچهٔ مرور، تبلیغات یا ردیاب شخص ثالث
  جمع‌آوری نمی‌شود.

## Development & repository

- Source: <https://github.com/ArminQX-tech/vajheban>
- Issues & feature requests:
  <https://github.com/ArminQX-tech/vajheban/issues>
- Releases:
  <https://github.com/ArminQX-tech/vajheban/releases>
- Direct ZIP download:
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
