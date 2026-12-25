import { afterEach, describe, expect, it, vi } from "vitest";

import { downloadVocabularyExports, printVocabularyExport } from "./export-download";
import { STORAGE_KEYS } from "./storage";
import { sampleWords } from "./vocabulary";

function installExtensionPrintStub(options: { failCreate?: boolean; failSet?: boolean } = {}) {
  const set = vi.fn(async () => {
    if (options.failSet) throw new Error("quota");
  });
  const remove = vi.fn(async () => {});
  const create = vi.fn(async () => {
    if (options.failCreate) throw new Error("tabs unavailable");
    return { id: 1 };
  });
  (globalThis as unknown as { chrome?: unknown }).chrome = {
    runtime: { getURL: (path: string) => `chrome-extension://test/${path}` },
    tabs: { create },
    storage: { session: { set, remove } },
  };
  return { set, remove, create };
}

afterEach(() => {
  delete (globalThis as unknown as { chrome?: unknown }).chrome;
  vi.restoreAllMocks();
});

describe("PDF export handoff", () => {
  it("stores the printable HTML and opens the extension print tab", async () => {
    const { set, create } = installExtensionPrintStub();

    const result = await printVocabularyExport([sampleWords[0]!]);

    expect(result).toEqual({ ok: true });
    expect(set).toHaveBeenCalledWith({
      [STORAGE_KEYS.print]: expect.stringContaining("Serendipity"),
    });
    expect(create).toHaveBeenCalledWith({
      url: "chrome-extension://test/print.html",
      active: true,
    });
  });

  it("reports a clear error and clears the payload when the print tab fails", async () => {
    const { remove } = installExtensionPrintStub({ failCreate: true });

    const result = await printVocabularyExport([sampleWords[0]!]);

    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/PDF print tab/i);
    expect(remove).toHaveBeenCalledWith([STORAGE_KEYS.print]);
  });

  it("reports a clear error when the print payload cannot be stored", async () => {
    installExtensionPrintStub({ failSet: true });

    const result = await downloadVocabularyExports([sampleWords[0]!], ["pdf"]);

    expect(result.pdf?.ok).toBe(false);
    expect(result.pdf?.error).toMatch(/prepare the PDF export/i);
  });

  it("starts file downloads before opening the extension print tab", async () => {
    const order: string[] = [];
    const { set, create } = installExtensionPrintStub();
    set.mockImplementation(async () => {
      order.push("session");
    });
    create.mockImplementation(async () => {
      order.push("tab");
      return { id: 1 };
    });
    if (typeof URL.createObjectURL !== "function") {
      Object.defineProperty(URL, "createObjectURL", {
        configurable: true,
        writable: true,
        value: () => "blob:test",
      });
      Object.defineProperty(URL, "revokeObjectURL", {
        configurable: true,
        writable: true,
        value: () => {},
      });
    }
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:test");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {
      order.push("download");
    });

    const result = await downloadVocabularyExports([sampleWords[0]!], ["csv", "pdf"]);

    expect(result.pdf).toEqual({ ok: true });
    expect(order).toEqual(["download", "session", "tab"]);
  });
});
