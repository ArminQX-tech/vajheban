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

## Privacy & anonymous analytics / حریم خصوصی و آمار ناشناس

### English

- **Local-first vault.** All vocabulary, settings, translation cache, and the
  install ID stay in `chrome.storage.local` on your device. There is no
  account, no sync service, no ads, and no third-party tracking scripts.
- **Explicit translation only.** Opening the popup/dashboard or simply
  highlighting text sends nothing and translates nothing. Text is sent only
  when you press **Translate** (or save with translation).
- **Anonymous install ID (`installId`).** A random UUID v4 is generated locally
  and stored as `vocavault.installId.v1`, then sent as the `X-Client-Id` header
  on translation proxy requests. It contains no personal information.
- **Usage analytics (`ANALYTICS_KV`).** The optional Cloudflare Worker stats
  use the KV binding `ANALYTICS_KV` and store only daily request counts and
  unique install IDs, with a **35-day TTL**
  (`ANALYTICS_TTL_SECONDS = 35 × 24 × 60 × 60`).
- **No PII.** No personal data, browsing history, or page content is collected.
  Rate limiting uses a short-lived per-IP counter; IPs are not stored in
  analytics.

### فارسی

- **ذخیره‌سازی محلی:** همهٔ واژه‌ها، تنظیمات، حافظهٔ ترجمه و شناسهٔ نصب فقط در
  `chrome.storage.local` روی دستگاه شما می‌مانند. حساب کاربری، همگام‌سازی ابری،
  تبلیغات و ردیاب شخص ثالث وجود ندارد.
- **ترجمه فقط با اقدام صریح:** باز کردن پاپ‌آپ یا داشبورد، یا فقط هایلایت کردن
  متن، هیچ داده‌ای ارسال نمی‌کند و ترجمه‌ای انجام نمی‌دهد. متن فقط با زدن
  **Translate** (یا ذخیره همراه ترجمه) ارسال می‌شود.
- **شناسهٔ ناشناس نصب (`installId`):** یک UUID v4 تصادفی به‌صورت محلی با کلید
  `vocavault.installId.v1` ذخیره می‌شود و در هدر `X-Client-Id` همراه درخواست‌های
  ترجمه به Cloudflare Worker می‌رود؛ هیچ اطلاعات شخصی ندارد.
- **آمار استفاده (`ANALYTICS_KV`):** آمار اختیاری Cloudflare Worker فقط شمارش
  روزانهٔ درخواست‌ها و شناسه‌های ناشناس نصب را در KV با نام `ANALYTICS_KV` نگه
  می‌دارد؛ این کلیدها پس از **۳۵ روز** (35-day TTL) منقضی می‌شوند.
- **بدون PII:** هیچ اطلاعات شخصی، تاریخچهٔ مرور یا محتوای صفحه‌ها جمع‌آوری
  نمی‌شود. محدودسازی نرخ از شمارندهٔ کوتاه‌مدت بر اساس IP استفاده می‌کند؛ IP در
  آمار ذخیره نمی‌شود.

## Manual Installation (نصب دستی روی Chrome)

**Download / دانلود مستقیم:**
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

### Build from source

```sh
git clone https://github.com/ArminQX-tech/vajheban.git
cd vajheban
npm install
npm run package:extension
```

Load `dist-extension/` unpacked in Chrome, or upload
`vocavault-v1.0.0.zip` to the Chrome Web Store Developer Dashboard when
publishing. No Chrome Web Store submission has been made.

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
