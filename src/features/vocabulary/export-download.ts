import { exportVocabulary, type Vocabulary } from "./vocabulary";

export type ExportFormat = "tsv" | "csv" | "json";

const MIME_TYPES: Record<ExportFormat, string> = {
  tsv: "text/tab-separated-values;charset=utf-8",
  csv: "text/csv;charset=utf-8",
  json: "application/json;charset=utf-8",
};

/** Serializes words and triggers a download in the current page context. */
export function downloadVocabularyExport(words: Vocabulary[], format: ExportFormat): void {
  const blob = new Blob([exportVocabulary(words, format)], { type: MIME_TYPES[format] });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `vocavault.${format}`;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
