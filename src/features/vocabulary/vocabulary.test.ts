import { describe, expect, it } from "vitest";
import {
  buildPdfTableHtml,
  escapeTsvField,
  exportColumns,
  exportVocabulary,
  exportVocabularyRecords,
  filterExportWords,
  filterWords,
  needsTranslation,
  priorities,
  sampleWords,
  selectExportWords,
  selectedWord,
  type Vocabulary,
} from "./vocabulary";

const mixedWord: Vocabulary = {
  ...selectedWord,
  id: "mixed-1",
  word: "Resilience",
  translation: "تاب‌آوری، انعطاف‌پذیری",
  context: 'Line one\twith tab\nand a "quote", plus <tag>.',
  pos: "noun",
  priority: "urgent",
  date: "2026-12-06",
  sourceUrl: "https://example.com/story?q=1&x=2",
};

const needsWork: Vocabulary = {
  ...selectedWord,
  id: "needs-1",
  word: "Sonder",
  translation: "",
  context: "A sudden moment of sonder.",
  pos: "noun",
  priority: "urgent",
  sourceUrl: "https://example.com/sonder",
};

describe("Vocabulary rules", () => {
  it("supports three priority labels", () => {
    expect(priorities.map((p) => [p.value, p.label])).toEqual([
      ["urgent", "حیاتی"],
      ["medium", "متوسط"],
      ["normal", "عادی"],
    ]);
  });
  it("combines multiple priority filters", () => {
    expect(filterWords(sampleWords, "", ["urgent", "medium"]).map((w) => w.word)).toEqual([
      "Serendipity",
      "Resilience",
      "Eloquent",
      "Pragmatic",
    ]);
  });
  it("searches Persian translations", () => {
    expect(filterWords(sampleWords, "تاب‌آوری", []).map((w) => w.word)).toEqual(["Resilience"]);
  });
  it("marks captured words without a translation as needing one", () => {
    expect(needsTranslation(needsWork)).toBe(true);
    expect(needsTranslation(selectedWord)).toBe(false);
  });
});

describe("Shared export schema", () => {
  it("builds records with priority label, status, source URL, and created date", () => {
    expect(exportVocabularyRecords([needsWork])).toEqual([
      {
        word: "Sonder",
        translation: "",
        contextSentence: "A sudden moment of sonder.",
        partOfSpeech: "noun",
        priority: "Urgent",
        status: "Needs translation",
        sourceUrl: "https://example.com/sonder",
        createdAt: "2026-12-06",
      },
    ]);
    expect(exportVocabularyRecords([mixedWord])[0]).toMatchObject({
      priority: "Urgent",
      status: "Translated",
      sourceUrl: "https://example.com/story?q=1&x=2",
      createdAt: "2026-12-06",
    });
  });

  it("keeps every format on the same column order and values", () => {
    const record = exportVocabularyRecords([mixedWord])[0]!;
    const headers = exportColumns.map((column) => column.header);
    const csvRow = exportVocabulary([mixedWord], "csv").split("\r\n")[1]!.split('","');
    const tsvRow = exportVocabulary([mixedWord], "tsv").split("\n")[1]!.split("\t");
    const json = JSON.parse(exportVocabulary([mixedWord], "json")) as Record<string, string>[];

    expect(json).toHaveLength(1);
    expect(Object.keys(json[0]!)).toEqual(exportColumns.map((column) => column.key));
    expect(tsvRow).toEqual(exportColumns.map((column) => escapeTsvField(record[column.key])));
    expect(csvRow).toHaveLength(headers.length);
    expect(exportVocabulary([mixedWord], "csv").split("\r\n")[0]).toBe(
      `\uFEFF${headers.map((header) => `"${header}"`).join(",")}`,
    );
    expect(json[0]).toEqual(record);
  });
});

describe("Export serializers", () => {
  it("writes Excel-ready CSV with a UTF-8 BOM, RFC 4180 quoting, and CRLF rows", () => {
    const csv = exportVocabulary([mixedWord], "csv");
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv.split("\r\n")).toHaveLength(2);
    expect(csv).toContain('"Line one\twith tab\nand a ""quote"", plus <tag>."');
    expect(csv).toContain('"تاب‌آوری، انعطاف‌پذیری"');
    expect(csv).toContain('"Urgent","Translated","https://example.com/story?q=1&x=2","2026-12-06"');
  });

  it("escapes tabs, newlines, carriage returns, and backslashes in TSV cells", () => {
    const tricky: Vocabulary = { ...mixedWord, context: "a\\b\tc\nd\re" };
    const tsv = exportVocabulary([tricky], "tsv");
    const lines = tsv.split("\n");
    expect(lines).toHaveLength(2);
    const cells = lines[1]!.split("\t");
    expect(cells).toHaveLength(exportColumns.length);
    expect(cells[2]).toBe("a\\\\b\\tc\\nd\\re");
    expect(escapeTsvField("plain")).toBe("plain");
  });

  it("exports JSON as an array of objects matching the shared schema", () => {
    const parsed = JSON.parse(exportVocabulary([mixedWord, needsWork], "json")) as unknown[];
    expect(Array.isArray(parsed)).toBe(true);
    expect(parsed).toEqual(exportVocabularyRecords([mixedWord, needsWork]));
    expect(exportVocabularyRecords([mixedWord, needsWork]).map((record) => record.status)).toEqual([
      "Translated",
      "Needs translation",
    ]);
  });

  it("builds a printable PDF table with borders, repeating header, fixed widths, and RTL support", () => {
    const html = buildPdfTableHtml([mixedWord]);
    expect(html).toContain("@page");
    expect(html).toContain("border-collapse: collapse");
    expect(html).toContain("display: table-header-group");
    expect(html).toContain("table-layout: fixed");
    expect(html).toContain("overflow-wrap: anywhere");
    expect(html).toContain(`<col style="width:${exportColumns[0]!.width}"`);
    expect(html).toContain("<thead><tr>");
    expect(html).toContain('lang="fa"');
    expect(html).toContain('dir="auto"');
    expect(html).toContain("تاب‌آوری، انعطاف‌پذیری");
    expect(html).toContain("&lt;tag&gt;");
    expect(html).not.toContain("<tag>");
    expect(html).toContain("Urgent");
    expect(html).toContain("https://example.com/story?q=1&amp;x=2");
    expect(html).toContain("<title>VocaVault Vocabulary Export</title>");
  });

  it("keeps mixed Persian and English text readable in PDF cells", () => {
    const mixed: Vocabulary = {
      ...selectedWord,
      translation: "هوش مصنوعی (AI) و یادگیری ماشین",
    };
    const html = buildPdfTableHtml([mixed]);
    expect(html).toContain('<td lang="fa" dir="auto">هوش مصنوعی (AI) و یادگیری ماشین</td>');
  });

  it("includes only the words passed to the PDF table", () => {
    const html = buildPdfTableHtml([selectedWord]);
    expect(html).toContain("Ubiquitous");
    expect(html).not.toContain("Serendipity");
    expect(html).toContain("1 word &middot; 8 columns");
  });
});

describe("Selective export", () => {
  const words = [...sampleWords, needsWork];

  it("filters words by priority and translation status", () => {
    expect(
      filterExportWords(words, { priority: "urgent", status: "needs-translation" }).map(
        (word) => word.word,
      ),
    ).toEqual(["Sonder"]);
    expect(
      filterExportWords(words, { priority: "medium", status: "translated" }).map(
        (word) => word.word,
      ),
    ).toEqual(["Serendipity", "Eloquent"]);
    expect(
      filterExportWords(words, { priority: "urgent", status: "translated" }).map(
        (word) => word.word,
      ),
    ).toEqual(["Resilience", "Pragmatic"]);
    expect(filterExportWords(words, { priority: "all", status: "needs-translation" })).toEqual([
      needsWork,
    ]);
  });

  it("selects only chosen ids while preserving vault order", () => {
    expect(selectExportWords(words, ["5", "2"]).map((word) => word.word)).toEqual([
      "Resilience",
      "Pragmatic",
    ]);
    expect(selectExportWords(words, [])).toEqual([]);
    expect(selectExportWords(words, ["missing-id"])).toEqual([]);
  });

  it("exports only the selected subset without leaking unselected words", () => {
    const chosen = selectExportWords(words, ["1", "needs-1"]);
    const csv = exportVocabulary(chosen, "csv");
    const tsv = exportVocabulary(chosen, "tsv");
    const json = exportVocabulary(chosen, "json");
    const pdf = buildPdfTableHtml(chosen);

    for (const payload of [csv, tsv, json, pdf]) {
      expect(payload).toContain("Serendipity");
      expect(payload).toContain("Sonder");
      expect(payload).not.toContain("Resilience");
      expect(payload).not.toContain("Ephemeral");
    }
  });
});
