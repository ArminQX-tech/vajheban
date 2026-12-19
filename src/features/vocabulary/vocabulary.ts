export type Priority = "urgent" | "medium" | "normal";
export type Vocabulary = {
  id: string;
  word: string;
  pronunciation: string;
  pos: string;
  translation: string;
  context: string;
  priority: Priority;
  date: string;
  favorite: boolean;
  /** Page the word was captured from, when it came from the content script. */
  sourceUrl?: string;
};

/** Captured words start with an empty translation until the user fills it in. */
export function needsTranslation(word: Vocabulary): boolean {
  return word.translation.trim().length === 0;
}
export const priorities: { value: Priority; label: string; english: string }[] = [
  { value: "urgent", label: "حیاتی", english: "Urgent" },
  { value: "medium", label: "متوسط", english: "Medium" },
  { value: "normal", label: "عادی", english: "Normal" },
];
export const sampleWords: Vocabulary[] = [
  {
    id: "1",
    word: "Serendipity",
    pronunciation: "/ˌser.ənˈdɪp.ə.ti/",
    pos: "noun",
    translation: "اتفاق خوشایند، خوش‌شانسی",
    context: "Finding that little bookshop was a moment of pure serendipity.",
    priority: "medium",
    date: "2026-12-06",
    favorite: true,
  },
  {
    id: "2",
    word: "Resilience",
    pronunciation: "/rɪˈzɪl.i.əns/",
    pos: "noun",
    translation: "تاب‌آوری، انعطاف‌پذیری",
    context: "Her resilience helped her overcome even the toughest challenges.",
    priority: "urgent",
    date: "2026-12-06",
    favorite: false,
  },
  {
    id: "3",
    word: "Ephemeral",
    pronunciation: "/ɪˈfem.ər.əl/",
    pos: "adj.",
    translation: "زودگذر، ناپایدار",
    context: "The beauty of cherry blossoms is wonderfully ephemeral.",
    priority: "normal",
    date: "2026-12-06",
    favorite: false,
  },
  {
    id: "4",
    word: "Eloquent",
    pronunciation: "/ˈel.ə.kwənt/",
    pos: "adj.",
    translation: "شیوا، فصیح",
    context: "She gave an eloquent speech about the importance of education.",
    priority: "medium",
    date: "2026-12-05",
    favorite: true,
  },
  {
    id: "5",
    word: "Pragmatic",
    pronunciation: "/præɡˈmæt.ɪk/",
    pos: "adj.",
    translation: "عمل‌گرا، واقع‌بین",
    context: "We need a pragmatic approach to solving this problem.",
    priority: "urgent",
    date: "2026-12-05",
    favorite: false,
  },
  {
    id: "6",
    word: "Wanderlust",
    pronunciation: "/ˈwɒn.də.lʌst/",
    pos: "noun",
    translation: "اشتیاق به سفر، سفرخواهی",
    context: "The photographs awakened a sense of wanderlust in him.",
    priority: "normal",
    date: "2026-12-04",
    favorite: false,
  },
];
export const selectedWord: Vocabulary = {
  id: "ubiquitous",
  word: "Ubiquitous",
  pronunciation: "/juːˈbɪk.wɪ.təs/",
  pos: "adj.",
  translation: "همه‌جا حاضر، فراگیر",
  context: "Technology has become ubiquitous in our everyday lives.",
  priority: "medium",
  date: "2026-12-06",
  favorite: false,
};
export function filterWords(
  words: Vocabulary[],
  query: string,
  tags: Priority[],
  favorites = false,
  sort = "newest",
) {
  const q = query.trim().toLowerCase();
  return words
    .filter(
      (w) =>
        (!q || `${w.word} ${w.translation} ${w.context}`.toLowerCase().includes(q)) &&
        (!tags.length || tags.includes(w.priority)) &&
        (!favorites || w.favorite),
    )
    .sort((a, b) =>
      sort === "alphabetical"
        ? a.word.localeCompare(b.word)
        : sort === "oldest"
          ? a.date.localeCompare(b.date)
          : b.date.localeCompare(a.date),
    );
}
export type ExportFormat = "csv" | "tsv" | "pdf" | "json";

/**
 * The single column schema shared by every export format. CSV/TSV headers,
 * JSON keys (via the record fields), and the PDF table all read from this list.
 */
export type ExportRecord = {
  word: string;
  translation: string;
  contextSentence: string;
  partOfSpeech: string;
  priority: string;
  status: string;
  sourceUrl: string;
  createdAt: string;
};

export const exportColumns: readonly {
  key: keyof ExportRecord;
  header: string;
  width: string;
}[] = [
  { key: "word", header: "Word", width: "10%" },
  { key: "translation", header: "Translation", width: "14%" },
  { key: "contextSentence", header: "Context Sentence", width: "24%" },
  { key: "partOfSpeech", header: "Part of Speech", width: "8%" },
  { key: "priority", header: "Priority", width: "7%" },
  { key: "status", header: "Status", width: "9%" },
  { key: "sourceUrl", header: "Source URL", width: "18%" },
  { key: "createdAt", header: "Created At", width: "10%" },
];

export type ExportPriorityFilter = Priority | "all";
export type ExportStatusFilter = "all" | "translated" | "needs-translation";

export function filterExportWords(
  words: Vocabulary[],
  filters: { priority: ExportPriorityFilter; status: ExportStatusFilter },
): Vocabulary[] {
  return words.filter((word) => {
    if (filters.priority !== "all" && word.priority !== filters.priority) return false;
    if (filters.status === "translated" && needsTranslation(word)) return false;
    if (filters.status === "needs-translation" && !needsTranslation(word)) return false;
    return true;
  });
}

/** Keeps only the chosen ids, preserving the vault's order. */
export function selectExportWords(words: Vocabulary[], ids: Iterable<string>): Vocabulary[] {
  const selected = new Set(ids);
  return words.filter((word) => selected.has(word.id));
}

export function toExportRecord(word: Vocabulary): ExportRecord {
  return {
    word: word.word,
    translation: word.translation.trim(),
    contextSentence: word.context.trim(),
    partOfSpeech: word.pos.trim(),
    priority:
      priorities.find((priority) => priority.value === word.priority)?.english ?? word.priority,
    status: needsTranslation(word) ? "Needs translation" : "Translated",
    sourceUrl: word.sourceUrl?.trim() ?? "",
    createdAt: word.date,
  };
}

export function exportVocabularyRecords(words: Vocabulary[]): ExportRecord[] {
  return words.map(toExportRecord);
}

function csvCell(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}

/** RFC 4180 CSV with a UTF-8 BOM so Excel opens Persian text correctly. */
export function serializeCsvRecords(records: ExportRecord[]): string {
  const header = exportColumns.map((column) => column.header);
  const rows = records.map((record) => exportColumns.map((column) => record[column.key]));
  return "\uFEFF" + [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
}

export function escapeTsvField(value: string): string {
  return value
    .replaceAll("\\", "\\\\")
    .replaceAll("\t", "\\t")
    .replaceAll("\r", "\\r")
    .replaceAll("\n", "\\n");
}

/** Tab-separated text with header row and escaped control characters. */
export function serializeTsvRecords(records: ExportRecord[]): string {
  const header = exportColumns.map((column) => escapeTsvField(column.header));
  const rows = records.map((record) =>
    exportColumns.map((column) => escapeTsvField(record[column.key])),
  );
  return [header, ...rows].map((row) => row.join("\t")).join("\n");
}

export function serializeJsonRecords(records: ExportRecord[]): string {
  return JSON.stringify(records, null, 2);
}

const RTL_TEXT = /[\u0591-\u07FF\uFB1D-\uFEFC]/;

function escapeHtml(value: string): string {
  const entities: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  };
  return value.replace(/[&<>"']/g, (char) => entities[char] ?? char);
}

/**
 * Print-ready HTML used for the PDF export. The browser's print engine handles
 * pagination, repeated table headers, Persian shaping, and mixed bidi text.
 */
export function buildPdfTableHtml(words: Vocabulary[]): string {
  const records = exportVocabularyRecords(words);
  const colgroup = exportColumns.map((column) => `<col style="width:${column.width}" />`).join("");
  const headers = exportColumns
    .map((column) => `<th scope="col">${escapeHtml(column.header)}</th>`)
    .join("");
  const body = records
    .map((record) => {
      const cells = exportColumns
        .map((column) => {
          const value = record[column.key];
          const attrs = ['dir="auto"'];
          if (RTL_TEXT.test(value)) attrs.unshift('lang="fa"');
          return `<td ${attrs.join(" ")}>${escapeHtml(value)}</td>`;
        })
        .join("");
      return `<tr>${cells}</tr>`;
    })
    .join("\n");
  const count = records.length;
  const noun = count === 1 ? "word" : "words";

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>VocaVault Vocabulary Export</title>
<style>
@page { size: A4 landscape; margin: 10mm; }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; color: #111; font-family: "DM Sans", "Vazirmatn", "Segoe UI", Tahoma, sans-serif; font-size: 9pt; line-height: 1.45; }
.export-heading { display: flex; align-items: baseline; justify-content: space-between; gap: 12pt; margin-bottom: 10pt; }
.export-heading h1 { margin: 0; font-size: 15pt; font-weight: 600; }
.export-heading p { margin: 0; color: #555; font-size: 8.5pt; }
table { width: 100%; border-collapse: collapse; table-layout: fixed; }
thead { display: table-header-group; }
tr { break-inside: avoid; page-break-inside: avoid; }
th, td { border: 0.6pt solid #8a8a8a; padding: 5pt 6pt; vertical-align: top; text-align: start; overflow-wrap: anywhere; word-break: break-word; }
th { background: #f1f3f2; font-size: 8pt; font-weight: 700; text-transform: uppercase; letter-spacing: 0.03em; }
td[lang="fa"] { font-family: "Vazirmatn", "Segoe UI", Tahoma, sans-serif; font-size: 9.5pt; }
</style>
</head>
<body>
<header class="export-heading">
  <h1>VocaVault Vocabulary Export</h1>
  <p>${count} ${noun} &middot; ${exportColumns.length} columns</p>
</header>
<table>
  <colgroup>${colgroup}</colgroup>
  <thead><tr>${headers}</tr></thead>
  <tbody>
${body}
  </tbody>
</table>
</body>
</html>`;
}

export function exportVocabulary(words: Vocabulary[], format: ExportFormat): string {
  const records = exportVocabularyRecords(words);
  switch (format) {
    case "pdf":
      return buildPdfTableHtml(words);
    case "json":
      return serializeJsonRecords(records);
    case "tsv":
      return serializeTsvRecords(records);
    case "csv":
      return serializeCsvRecords(records);
  }
}
