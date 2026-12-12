import { useState } from "react";
import { ArrowRight, Download, FileJson, FileSpreadsheet, GraduationCap } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import type { Vocabulary } from "../vocabulary";
import type { ExportFormat } from "../export-download";

const options = [
  {
    id: "tsv" as const,
    icon: GraduationCap,
    title: "Anki deck",
    subtitle: "Tab-separated file · .tsv",
  },
  {
    id: "csv" as const,
    icon: FileSpreadsheet,
    title: "Excel / CSV",
    subtitle: "Spreadsheet-ready · .csv",
  },
  {
    id: "json" as const,
    icon: FileJson,
    title: "JSON backup",
    subtitle: "Your complete collection · .json",
  },
];

export function ExportDialog({
  open,
  onOpenChange,
  words,
  selectedCount,
  onDownload,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  words: Vocabulary[];
  selectedCount: number;
  onDownload: (format: ExportFormat) => void;
}) {
  const [format, setFormat] = useState<ExportFormat>("tsv");
  const preview = words[0];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="export-dialog">
        <DialogHeader>
          <span className="modal-icon">
            <Download />
          </span>
          <DialogTitle>Take your words with you.</DialogTitle>
          <DialogDescription>
            Export {words.length} {selectedCount ? "selected" : "saved"} words from your personal
            vault.
          </DialogDescription>
        </DialogHeader>
        <div className="export-options">
          {options.map((option) => (
            <Button
              key={option.id}
              variant="outline"
              className={`export-option ${format === option.id ? "chosen" : ""}`}
              onClick={() => setFormat(option.id)}
              aria-pressed={format === option.id}
            >
              <option.icon />
              <span>
                <strong>{option.title}</strong>
                <small>{option.subtitle}</small>
              </span>
              <span className="radio-circle">{format === option.id && <span />}</span>
            </Button>
          ))}
        </div>
        {format === "tsv" && preview && (
          <div className="mapping-preview">
            <span className="eyebrow">ANKI FIELD PREVIEW</span>
            <div>
              <span>FRONT</span>
              <strong>Word + Context sentence</strong>
              <p>
                {preview.word}
                <br />
                {preview.context}
              </p>
            </div>
            <div>
              <span>BACK</span>
              <strong>Persian translation + Part of speech</strong>
              <p lang="fa" dir="rtl" className="persian">
                {preview.translation || "—"} <span dir="ltr">({preview.pos || "—"})</span>
              </p>
            </div>
          </div>
        )}
        <Button
          className="download-button"
          disabled={!words.length}
          onClick={() => onDownload(format)}
        >
          <Download />
          Download {format === "tsv" ? "Anki file" : format === "csv" ? "CSV file" : "JSON backup"}
          <ArrowRight />
        </Button>
      </DialogContent>
    </Dialog>
  );
}
