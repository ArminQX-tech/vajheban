import { exportVocabulary, type ExportFormat, type Vocabulary } from "./vocabulary";

export type { ExportFormat } from "./vocabulary";

type DownloadableFormat = Exclude<ExportFormat, "pdf">;

const MIME_TYPES: Record<DownloadableFormat, string> = {
  csv: "text/csv;charset=utf-8",
  tsv: "text/tab-separated-values;charset=utf-8",
  json: "application/json;charset=utf-8",
};

const PRINT_FRAME_ID = "vocavault-print-frame";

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

/**
 * Opens the browser print dialog with a dedicated table document so the user can
 * save a properly paginated PDF with repeated headers and mixed Persian/English.
 */
export function printVocabularyExport(words: Vocabulary[]): void {
  if (typeof document === "undefined") return;
  document.getElementById(PRINT_FRAME_ID)?.remove();

  const fontCss = collectFontFaceCss();
  const html = exportVocabulary(words, "pdf").replace(
    "</style>",
    () => `${fontCss ? `\n${fontCss}\n` : ""}</style>`,
  );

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
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  let printed = false;
  const triggerPrint = () => {
    if (printed) return;
    printed = true;
    win.focus();
    if (typeof win.print === "function") win.print();
    const cleanup = () => frame.remove();
    win.addEventListener("afterprint", cleanup, { once: true });
    setTimeout(cleanup, 60_000);
  };

  const fonts = (doc as Document & { fonts?: { ready: Promise<unknown> } }).fonts;
  const ready = fonts?.ready ?? Promise.resolve();
  void ready.then(() => setTimeout(triggerPrint, 50));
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

/** Serializes words and triggers a download (or the print dialog for PDF). */
export function downloadVocabularyExport(words: Vocabulary[], format: ExportFormat): void {
  if (format === "pdf") {
    printVocabularyExport(words);
    return;
  }
  triggerDownload(exportVocabulary(words, format), `vocavault.${format}`, MIME_TYPES[format]);
}

/** Downloads every chosen format for the same selected words. */
export function downloadVocabularyExports(words: Vocabulary[], formats: ExportFormat[]): void {
  const unique = [...new Set(formats)];
  if (!unique.length || !words.length) return;

  const downloadable = unique.filter((format): format is DownloadableFormat => format !== "pdf");
  downloadable.forEach((format, index) => {
    if (index === 0) downloadVocabularyExport(words, format);
    else setTimeout(() => downloadVocabularyExport(words, format), index * 150);
  });

  if (unique.includes("pdf")) {
    setTimeout(() => downloadVocabularyExport(words, "pdf"), downloadable.length * 150);
  }
}
