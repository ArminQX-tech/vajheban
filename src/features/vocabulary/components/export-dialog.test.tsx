import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";

const { downloadVocabularyExports } = vi.hoisted(() => ({
  downloadVocabularyExports: vi.fn(),
}));

vi.mock("../export-download", () => ({
  downloadVocabularyExports,
}));

import { sampleWords, type Vocabulary } from "../vocabulary";
import { ExportDialog } from "./export-dialog";

const needsWork: Vocabulary = {
  ...sampleWords[0]!,
  id: "needs-1",
  word: "Sonder",
  translation: "",
  context: "A sudden moment of sonder.",
  priority: "urgent",
  sourceUrl: "https://example.com/sonder",
};

const words = [...sampleWords, needsWork];

afterEach(() => {
  cleanup();
  downloadVocabularyExports.mockReset();
});

function renderDialog(initialSelectedIds?: string[]) {
  return render(
    <ExportDialog
      open
      onOpenChange={() => {}}
      words={words}
      initialSelectedIds={initialSelectedIds}
    />,
  );
}

describe("ExportDialog", () => {
  it("never preselects the whole vault and blocks export until words are chosen", () => {
    renderDialog();

    expect(screen.getByText("0 words selected")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Select words to export" })).toBeDisabled();
    expect(screen.getByText("0 words selected")).toBeInTheDocument();
  });

  it("starts from the dashboard selection and exports only those words", () => {
    renderDialog(["1"]);

    expect(screen.getByText("1 word selected")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Download 1 word" }));

    expect(downloadVocabularyExports).toHaveBeenCalledWith([sampleWords[0]], ["csv"]);
  });

  it("toggles individual checkboxes and clears the selection", () => {
    renderDialog();

    fireEvent.click(screen.getByRole("checkbox", { name: "Include Serendipity in export" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Include Resilience in export" }));
    expect(screen.getByText("2 words selected")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download 2 words" })).toBeEnabled();

    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(screen.getByText("0 words selected")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Select words to export" })).toBeDisabled();
  });

  it("filters by priority and translation status before selecting all shown", () => {
    renderDialog();

    fireEvent.change(screen.getByLabelText("Filter by priority"), { target: { value: "urgent" } });
    fireEvent.change(screen.getByLabelText("Filter by translation status"), {
      target: { value: "needs-translation" },
    });

    expect(screen.queryByText("Serendipity")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Select all (1)" }));

    expect(screen.getByText("1 word selected")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Download 1 word" }));
    expect(downloadVocabularyExports).toHaveBeenCalledWith([needsWork], ["csv"]);
  });

  it("downloads every chosen format for the selected words only", () => {
    renderDialog(["1"]);

    const csvButton = screen.getByRole("button", { name: /^CSV/ });
    const pdfButton = screen.getByRole("button", { name: /^PDF/ });
    const jsonButton = screen.getByRole("button", { name: /^JSON/ });
    fireEvent.click(csvButton);
    fireEvent.click(pdfButton);
    fireEvent.click(jsonButton);

    expect(csvButton).toHaveAttribute("aria-pressed", "false");
    expect(pdfButton).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("PDF + JSON")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Download 1 word" }));
    expect(downloadVocabularyExports).toHaveBeenCalledWith([sampleWords[0]], ["pdf", "json"]);
  }, 15_000);

  it("selects every saved word with Select all words even while filtered", () => {
    renderDialog();

    fireEvent.change(screen.getByLabelText("Filter by priority"), { target: { value: "urgent" } });
    expect(screen.queryByText("Serendipity")).not.toBeInTheDocument();

    const selectAllWords = screen.getByRole("button", { name: "Select all words" });
    expect(selectAllWords).toBeEnabled();
    fireEvent.click(selectAllWords);

    expect(screen.getByText(`${words.length} words selected`)).toBeInTheDocument();
    expect(selectAllWords).toBeDisabled();
    expect(screen.getByRole("button", { name: `Download ${words.length} words` })).toBeEnabled();

    fireEvent.click(screen.getByRole("button", { name: `Download ${words.length} words` }));
    expect(downloadVocabularyExports).toHaveBeenCalledWith(words, ["csv"]);
  });

  it("surfaces an explicit error toast when the PDF print view is blocked", async () => {
    const errorSpy = vi.spyOn(toast, "error").mockImplementation(() => "");
    downloadVocabularyExports.mockResolvedValue({
      pdf: { ok: false, error: "Couldn't open the PDF print tab." },
    });
    renderDialog(["1"]);

    fireEvent.click(screen.getByRole("button", { name: /^CSV/ }));
    fireEvent.click(screen.getByRole("button", { name: /^PDF/ }));
    fireEvent.click(screen.getByRole("button", { name: "Download 1 word" }));

    await waitFor(() => {
      expect(errorSpy).toHaveBeenCalledWith("Couldn't open the PDF print tab.");
    });
    errorSpy.mockRestore();
  });

  it("disables download when no format is selected", () => {
    renderDialog(["1"]);

    fireEvent.click(screen.getByRole("button", { name: /^CSV/ }));
    expect(screen.getByText("Pick at least one format")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download 1 word" })).toBeDisabled();
  });
});
