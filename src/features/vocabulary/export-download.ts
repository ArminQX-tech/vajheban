import { STORAGE_KEYS } from "./storage";
import { exportVocabulary, type ExportFormat, type Vocabulary } from "./vocabulary";

export type { ExportFormat } from "./vocabulary";

type DownloadableFormat = Exclude<ExportFormat, "pdf">;

export type PdfPrintResult = { ok: boolean; error?: string };
export type VocabularyExportResult = { pdf?: PdfPrintResult };

const MIME_TYPES: Record<DownloadableFormat, string> = {
  csv: "text/csv;charset=utf-8",
  tsv: "text/tab-separated-values;charset=utf-8",
  json: "application/json;charset=utf-8",
};

const PRINT_FRAME_ID = "vocavault-print-frame";
const PRINT_PAGE_PATH = "print.html";
const PRINT_FAILED_MESSAGE =
  "Couldn't open the PDF print dialog. Allow pop-ups for this page and try again.";
const PRINT_TAB_FAILED_MESSAGE =
  "Couldn't open the PDF print tab. Please check your browser and try again.";

function collectFontFaceCss(): string {
  if (typeof document === "undefined") return "";
  const rules: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    let cssRules: CSSRuleList | null = null;
    try {
      cssRules = sheet.cssRules;
    } catch {
      continue;
    }
    if (!cssRules) continue;
    for (const rule of Array.from(cssRules)) {
      const isFontFace =
        typeof CSSFontFaceRule !== "undefined"
          ? rule instanceof CSSFontFaceRule
          : rule.constructor?.name === "CSSFontFaceRule";
      if (!isFontFace) continue;
      let cssText = rule.cssText;
      if (sheet.href) {
        cssText = cssText.replace(/url\((['"]?)([^'")]+)\1\)/g, (match, _quote, url: string) => {
          if (/^(?:data:|blob:|https?:|chrome-extension:)/i.test(url)) return match;
          try {
            return `url("${new URL(url, sheet.href as string).href}")`;
          } catch {
            return match;
          }
        });
      }
      rules.push(cssText);
    }
  }
  return rules.join("\n");
}

/** Full printable HTML with the app's self-hosted @font-face rules inlined. */
export function buildPrintHtml(words: Vocabulary[]): string {
  const fontCss = collectFontFaceCss();
  return exportVocabulary(words, "pdf").replace(
    "</style>",
    () => `${fontCss ? `\n${fontCss}\n` : ""}</style>`,
  );
}

type ExtensionPrintApi = {
  runtime: { getURL(path: string): string };
  tabs: { create(properties: { url: string; active?: boolean }): Promise<unknown> | void };
  storage: {
    session: {
      set(items: Record<string, unknown>): Promise<void> | void;
      remove?(keys: string[]): Promise<void> | void;
    };
  };
};

function getExtensionPrintApi(): ExtensionPrintApi | null {
  const api = (globalThis as { chrome?: Partial<ExtensionPrintApi> }).chrome;
  if (
    api?.runtime?.getURL &&
    typeof api.tabs?.create === "function" &&
    typeof api.storage?.session?.set === "function"
  ) {
    return api as ExtensionPrintApi;
  }
  return null;
}

/**
 * MV3 popups close as soon as a print dialog steals focus, so PDF export hands
 * the printable HTML to a real extension tab (`print.html`) that opens the
 * native print dialog. A normal tab can print reliably and save as PDF.
 */
async function printViaExtensionTab(api: ExtensionPrintApi, html: string): Promise<PdfPrintResult> {
  const session = api.storage.session;
  try {
    await session.set({ [STORAGE_KEYS.print]: html });
  } catch {
    return { ok: false, error: "Couldn't prepare the PDF export. Please try again." };
  }

  try {
    const url = api.runtime.getURL(PRINT_PAGE_PATH);
    const created = api.tabs.create({ url, active: true });
    if (created && typeof (created as Promise<unknown>).then === "function") {
      await created;
    }
    return { ok: true };
  } catch {
    await Promise.resolve(session.remove?.([STORAGE_KEYS.print])).catch(() => {});
    return { ok: false, error: PRINT_TAB_FAILED_MESSAGE };
  }
}

/**
 * Web preview fallback: open a dedicated window synchronously (while the click
 * still grants user activation), write the printable HTML, and print it.
 * Returns null when the popup blocker rejected the window.
 */
function printViaNewWindow(html: string): PdfPrintResult | null {
  if (typeof window === "undefined") return null;
  let printWindow: Window | null = null;
  try {
    printWindow = window.open("", "_blank");
  } catch {
    printWindow = null;
  }
  if (!printWindow) return null;

  try {
    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();

    const target = printWindow;
    const fonts = (target.document as Document & { fonts?: { ready?: Promise<unknown> } }).fonts;
    void (fonts?.ready ?? Promise.resolve()).then(() => {
      setTimeout(() => {
        try {
          target.focus();
          target.print();
        } catch (error) {
          console.warn("[vocavault] could not open the print dialog", error);
        }
      }, 120);
    });
    return { ok: true };
  } catch {
    try {
      printWindow.close();
    } catch {
      // Ignore cleanup errors from an already-closed window.
    }
    return null;
  }
}

/** Last-resort in-page iframe print used when a popup blocker rejects a window. */
function printViaFrame(html: string): Promise<PdfPrintResult> {
  if (typeof document === "undefined") {
    return Promise.resolve({ ok: false, error: "Printing is unavailable in this browser." });
  }

  document.getElementById(PRINT_FRAME_ID)?.remove();
  const frame = document.createElement("iframe");
  frame.id = PRINT_FRAME_ID;
  frame.title = "VocaVault printable export";
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  frame.style.position = "fixed";
  frame.style.left = "-10000px";
  frame.style.top = "0";
  frame.style.width = "1123px";
  frame.style.height = "794px";
  frame.style.border = "0";
  document.body.appendChild(frame);

  const doc = frame.contentDocument;
  const win = frame.contentWindow;
  if (!doc || !win) {
    frame.remove();
    return Promise.resolve({ ok: false, error: PRINT_FAILED_MESSAGE });
  }

  doc.open();
  doc.write(html);
  doc.close();

  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: PdfPrintResult) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    const cleanup = () => frame.remove();

    const triggerPrint = () => {
      try {
        if (typeof win.print !== "function") throw new Error("print unavailable");
        win.focus();
        win.print();
        win.addEventListener("afterprint", cleanup, { once: true });
        setTimeout(cleanup, 60_000);
        finish({ ok: true });
      } catch {
        cleanup();
        finish({ ok: false, error: PRINT_FAILED_MESSAGE });
      }
    };

    const fonts = (doc as Document & { fonts?: { ready?: Promise<unknown> } }).fonts;
    const ready = fonts?.ready ?? Promise.resolve();
    void ready.then(
      () => setTimeout(triggerPrint, 80),
      () => setTimeout(triggerPrint, 80),
    );
  });
}

/**
 * Opens the print flow for a PDF export and reports whether the print view
 * could be opened, so the dialog can show an explicit error when blocked.
 */
export async function printVocabularyExport(words: Vocabulary[]): Promise<PdfPrintResult> {
  if (typeof document === "undefined") {
    return { ok: false, error: "Printing is unavailable in this browser." };
  }

  const html = buildPrintHtml(words);
  const extensionApi = getExtensionPrintApi();
  if (extensionApi) {
    return printViaExtensionTab(extensionApi, html);
  }

  const popupResult = printViaNewWindow(html);
  if (popupResult) return popupResult;
  return printViaFrame(html);
}

function triggerDownload(content: string, filename: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Serializes words and triggers a download (or the print flow for PDF). */
export async function downloadVocabularyExport(
  words: Vocabulary[],
  format: ExportFormat,
): Promise<PdfPrintResult | undefined> {
  if (!words.length) return undefined;
  if (format === "pdf") return printVocabularyExport(words);
  triggerDownload(exportVocabulary(words, format), `vocavault.${format}`, MIME_TYPES[format]);
  return undefined;
}

/** Downloads every chosen format for the same selected words. */
export async function downloadVocabularyExports(
  words: Vocabulary[],
  formats: ExportFormat[],
): Promise<VocabularyExportResult> {
  const unique = [...new Set(formats)];
  if (!unique.length || !words.length) return {};

  const downloadable = unique.filter((format): format is DownloadableFormat => format !== "pdf");
  // Trigger file downloads while the click still carries user activation and
  // before a new extension tab can close the popup.
  downloadable.forEach((format, index) => {
    const run = () => {
      triggerDownload(exportVocabulary(words, format), `vocavault.${format}`, MIME_TYPES[format]);
    };
    if (index === 0) run();
    else setTimeout(run, index * 150);
  });

  const result: VocabularyExportResult = {};
  if (unique.includes("pdf")) {
    result.pdf = await printVocabularyExport(words);
  }

  return result;
}
