import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  Table2,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import { downloadVocabularyExports, type ExportFormat } from "../export-download";
import {
  exportColumns,
  filterExportWords,
  needsTranslation,
  priorities,
  selectExportWords,
  type Priority,
  type Vocabulary,
} from "../vocabulary";
import { PriorityBadge } from "./priority-badge";

const formatOptions: {
  id: ExportFormat;
  icon: typeof FileSpreadsheet;
  title: string;
  subtitle: string;
}[] = [
  {
    id: "csv",
    icon: FileSpreadsheet,
    title: "CSV",
    subtitle: "Excel-ready · UTF-8 with BOM",
  },
  {
    id: "tsv",
    icon: Table2,
    title: "TSV",
    subtitle: "Anki & Quizlet · tab-separated",
  },
  {
    id: "pdf",
    icon: FileText,
    title: "PDF",
    subtitle: "Printable table · Save as PDF",
  },
  {
    id: "json",
    icon: FileJson,
    title: "JSON",
    subtitle: "Structured backup · same fields",
  },
];

type PriorityFilter = Priority | "all";
type StatusFilter = "all" | "translated" | "needs-translation";

export function ExportDialog({
  open,
  onOpenChange,
  words,
  initialSelectedIds,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  words: Vocabulary[];
  /** Words already checked in the dashboard, used when the dialog opens. */
  initialSelectedIds?: string[] | undefined;
}) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [formats, setFormats] = useState<ExportFormat[]>(["csv"]);
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const wasOpen = useRef(false);

  useEffect(() => {
    if (open && !wasOpen.current) {
      const validIds = new Set(words.map((word) => word.id));
      setSelectedIds((initialSelectedIds ?? []).filter((id) => validIds.has(id)));
      setPriorityFilter("all");
      setStatusFilter("all");
    }
    wasOpen.current = open;
  }, [open, initialSelectedIds, words]);

  const filteredWords = useMemo(
    () => filterExportWords(words, { priority: priorityFilter, status: statusFilter }),
    [words, priorityFilter, statusFilter],
  );
  const selectedWords = useMemo(() => selectExportWords(words, selectedIds), [words, selectedIds]);
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allFilteredSelected =
    filteredWords.length > 0 && filteredWords.every((word) => selectedSet.has(word.id));

  const toggleWord = (id: string) => {
    setSelectedIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  };

  const selectAllFiltered = () => {
    setSelectedIds((current) => [
      ...new Set([...current, ...filteredWords.map((word) => word.id)]),
    ]);
  };

  const allWordsSelected = words.length > 0 && words.every((word) => selectedSet.has(word.id));

  const selectAllWords = () => setSelectedIds(words.map((word) => word.id));

  const clearSelection = () => setSelectedIds([]);

  const toggleFormat = (format: ExportFormat) => {
    setFormats((current) =>
      current.includes(format) ? current.filter((item) => item !== format) : [...current, format],
    );
  };

  const handleDownload = async () => {
    if (!selectedWords.length || !formats.length) return;
    const count = selectedWords.length;
    const noun = count === 1 ? "word" : "words";

    let pdfResult: { ok: boolean; error?: string } | undefined;
    try {
      const result = await downloadVocabularyExports(selectedWords, formats);
      pdfResult = result?.pdf;
    } catch {
      toast.error(
        formats.includes("pdf")
          ? "Couldn't open the PDF print dialog. Please try again."
          : "Export failed. Please try again.",
      );
      return;
    }

    if (formats.includes("pdf") && pdfResult && !pdfResult.ok) {
      toast.error(pdfResult.error ?? "Couldn't open the PDF print dialog. Please try again.");
      return;
    }

    if (formats.length === 1 && formats[0] === "pdf") {
      toast.success(`Opening print dialog for ${count} ${noun}`);
    } else if (formats.includes("pdf")) {
      toast.success(`${count} ${noun} exported — print dialog opened for PDF`);
    } else {
      toast.success(
        `${count} ${noun} exported as ${formats.map((format) => format.toUpperCase()).join(" + ")}`,
      );
    }
  };

  const count = selectedWords.length;
  const noun = count === 1 ? "word" : "words";
  const formatSummary = formats.length
    ? formats.map((format) => format.toUpperCase()).join(" + ")
    : "Pick at least one format";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="export-dialog">
        <DialogHeader>
          <span className="modal-icon">
            <Download />
          </span>
          <DialogTitle>Take your words with you.</DialogTitle>
          <DialogDescription>
            {count
              ? `${count} of ${words.length} ${words.length === 1 ? "word" : "words"} selected for export.`
              : "Choose the words and formats to include. Nothing is exported until you select it."}
          </DialogDescription>
        </DialogHeader>

        <section className="export-section" aria-label="Export formats">
          <span className="eyebrow">FORMATS</span>
          <div className="export-options" role="group" aria-label="Choose export formats">
            {formatOptions.map((option) => {
              const chosen = formats.includes(option.id);
              return (
                <Button
                  key={option.id}
                  type="button"
                  variant="outline"
                  className={`export-option ${chosen ? "chosen" : ""}`}
                  onClick={() => toggleFormat(option.id)}
                  aria-pressed={chosen}
                >
                  <option.icon />
                  <span>
                    <strong>{option.title}</strong>
                    <small>{option.subtitle}</small>
                  </span>
                  <span className="check-box" aria-hidden="true">
                    {chosen && <Check />}
                  </span>
                </Button>
              );
            })}
          </div>
        </section>

        <section className="export-section" aria-label="Words to export">
          <div className="export-section-head">
            <span className="eyebrow">WORDS TO EXPORT</span>
            <strong className="export-count" aria-live="polite">
              {count} {noun} selected
            </strong>
          </div>

          <div className="export-filters">
            <label className="export-filter">
              <span>Priority</span>
              <select
                aria-label="Filter by priority"
                value={priorityFilter}
                onChange={(event) => setPriorityFilter(event.target.value as PriorityFilter)}
              >
                <option value="all">All priorities</option>
                {priorities.map((priority) => (
                  <option key={priority.value} value={priority.value}>
                    {priority.english}
                  </option>
                ))}
              </select>
            </label>
            <label className="export-filter">
              <span>Translation</span>
              <select
                aria-label="Filter by translation status"
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}
              >
                <option value="all">All statuses</option>
                <option value="translated">Translated</option>
                <option value="needs-translation">Needs translation</option>
              </select>
            </label>
          </div>

          <div className="export-bulk">
            <span>
              Showing {filteredWords.length} of {words.length}
            </span>
            <div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={selectAllFiltered}
                disabled={!filteredWords.length || allFilteredSelected}
              >
                Select all{filteredWords.length ? ` (${filteredWords.length})` : ""}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={selectAllWords}
                disabled={!words.length || allWordsSelected}
              >
                Select all words
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={clearSelection}
                disabled={!count}
              >
                Clear
              </Button>
            </div>
          </div>

          <div className="export-word-list" role="group" aria-label="Words available to export">
            {filteredWords.map((word) => {
              const checked = selectedSet.has(word.id);
              return (
                <div key={word.id} className={`export-word-row ${checked ? "chosen" : ""}`}>
                  <Checkbox
                    aria-label={`Include ${word.word} in export`}
                    checked={checked}
                    onCheckedChange={() => toggleWord(word.id)}
                  />
                  <button
                    type="button"
                    className="export-word-main"
                    onClick={() => toggleWord(word.id)}
                  >
                    <span className="export-word-title">
                      <strong>{word.word}</strong>
                      {word.pos && <span className="word-pos">{word.pos}</span>}
                    </span>
                    {needsTranslation(word) ? (
                      <span className="missing-translation">Needs translation</span>
                    ) : (
                      <span className="export-word-translation persian" lang="fa" dir="rtl">
                        {word.translation}
                      </span>
                    )}
                  </button>
                  <PriorityBadge priority={word.priority} />
                </div>
              );
            })}
            {!filteredWords.length && <p className="export-empty">No words match these filters.</p>}
          </div>
        </section>

        <div className="export-schema" aria-label="Shared export columns">
          <span className="eyebrow">SHARED COLUMNS</span>
          <p>{exportColumns.map((column) => column.header).join(" · ")}</p>
        </div>

        <div className="export-summary" aria-live="polite">
          <span>
            <strong>
              {count} {noun}
            </strong>{" "}
            ready to export
          </span>
          <span>{formatSummary}</span>
        </div>

        <Button
          type="button"
          className="download-button"
          disabled={!count || !formats.length}
          onClick={handleDownload}
        >
          <Download />
          {count ? `Download ${count} ${noun}` : "Select words to export"}
          <ArrowRight />
        </Button>
      </DialogContent>
    </Dialog>
  );
}
