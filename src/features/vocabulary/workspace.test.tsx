import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { STORAGE_KEYS } from "./storage";
import { sampleWords, type Vocabulary } from "./vocabulary";
import { VocabularyWorkspace } from "./workspace";

type ChangeListener = (changes: Record<string, unknown>, areaName: string) => void;

type ChromeStub = {
  storage: {
    local: {
      get(keys: string[]): Promise<Record<string, unknown>>;
      set(items: Record<string, unknown>): Promise<void>;
    };
    onChanged: {
      addListener(listener: ChangeListener): void;
      removeListener(listener: ChangeListener): void;
    };
  };
};

function installChromeStorage(initial: Record<string, unknown> = {}) {
  const data = new Map<string, unknown>(Object.entries(initial));
  const listeners = new Set<ChangeListener>();

  const stub: ChromeStub = {
    storage: {
      local: {
        async get(keys) {
          const out: Record<string, unknown> = {};
          for (const key of keys) if (data.has(key)) out[key] = data.get(key);
          return out;
        },
        async set(items) {
          const changes: Record<string, unknown> = {};
          for (const [key, value] of Object.entries(items)) {
            changes[key] = { oldValue: data.get(key), newValue: value };
            data.set(key, value);
          }
          for (const listener of listeners) {
            listener(changes, "local");
          }
        },
      },
      onChanged: {
        addListener: (listener) => {
          listeners.add(listener);
        },
        removeListener: (listener) => {
          listeners.delete(listener);
        },
      },
    },
  };

  (globalThis as unknown as { chrome?: ChromeStub }).chrome = stub;
  return { data, stub };
}

afterEach(() => {
  cleanup();
  delete (globalThis as unknown as { chrome?: ChromeStub }).chrome;
  window.localStorage.clear();
  vi.unstubAllGlobals();
});

describe("Vocabulary workspace", () => {
  it("seeds the sample words once and reports chrome.storage", async () => {
    const { data } = installChromeStorage();

    render(<VocabularyWorkspace />);

    expect(await screen.findByText("Serendipity")).toBeInTheDocument();
    expect(screen.getByText("Saved on this device")).toBeInTheDocument();
    expect(data.get(STORAGE_KEYS.meta)).toMatchObject({ seeded: true });
  });

  it("persists favorites across a remount", async () => {
    installChromeStorage();

    const first = render(<VocabularyWorkspace />);

    fireEvent.click(await screen.findByRole("button", { name: "Favorite Resilience" }));
    await screen.findByRole("button", { name: "Unfavorite Resilience" });

    first.unmount();
    render(<VocabularyWorkspace />);

    expect(
      await screen.findByRole("button", { name: "Unfavorite Resilience" }),
    ).toBeInTheDocument();
  });

  it("deletes a word and restores it from the undo toast", async () => {
    installChromeStorage();

    render(<VocabularyWorkspace />);

    fireEvent.click(await screen.findByRole("button", { name: "Delete Serendipity" }));

    await waitFor(() => {
      expect(screen.queryByText("Serendipity")).not.toBeInTheDocument();
    });

    fireEvent.click(await screen.findByRole("button", { name: "Undo" }));

    expect(await screen.findByText("Serendipity")).toBeInTheDocument();
  });

  it("shows the missing-translation state for captured words", async () => {
    const captured: Vocabulary = {
      ...sampleWords[0]!,
      id: "captured-1",
      word: "Esprit",
      translation: "",
      context: "A touch of esprit.",
      sourceUrl: "https://example.com/story",
    };

    installChromeStorage({
      [STORAGE_KEYS.words]: [captured],
      [STORAGE_KEYS.meta]: { seeded: true },
    });

    render(<VocabularyWorkspace />);

    expect(await screen.findByText("Needs translation")).toBeInTheDocument();
    expect(screen.queryByText("Serendipity")).not.toBeInTheDocument();
  });

  it("renders an empty vault without re-seeding it", async () => {
    const { data } = installChromeStorage({
      [STORAGE_KEYS.words]: [],
      [STORAGE_KEYS.meta]: { seeded: true },
    });

    render(<VocabularyWorkspace />);

    expect(await screen.findByText("No words found")).toBeInTheDocument();
    expect(data.get(STORAGE_KEYS.words)).toEqual([]);
  });

  it("syncs live changes from chrome.storage.onChanged", async () => {
    const { stub } = installChromeStorage({
      [STORAGE_KEYS.words]: [],
      [STORAGE_KEYS.meta]: { seeded: true },
    });

    render(<VocabularyWorkspace />);
    expect(await screen.findByText("No words found")).toBeInTheDocument();

    await stub.storage.local.set({
      [STORAGE_KEYS.words]: [
        {
          ...sampleWords[0]!,
          id: "live-1",
          word: "Sonder",
          translation: "",
          context: "A sudden moment of sonder.",
        },
      ],
    });

    expect(await screen.findByText("Sonder")).toBeInTheDocument();
    expect(screen.getByText("Needs translation")).toBeInTheDocument();
  });

  it("recovers from an initial storage error when clicking Try again", async () => {
    const { stub } = installChromeStorage();
    const realGet = stub.storage.local.get;
    let shouldFail = true;
    stub.storage.local.get = async (keys) => {
      if (shouldFail) throw new Error("temporary read failure");
      return realGet(keys);
    };

    render(<VocabularyWorkspace />);

    expect(
      await screen.findByText("Your vault could not be opened on this device."),
    ).toBeInTheDocument();

    shouldFail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByText("Serendipity")).toBeInTheDocument();
  });

  it("keeps DetailDialog state fresh after saving without wiping unsaved text on priority click", async () => {
    installChromeStorage({
      [STORAGE_KEYS.words]: [
        {
          ...sampleWords[0]!,
          id: "captured-edit",
          word: "Esprit",
          translation: "",
          context: "A touch of esprit.",
          priority: "normal",
        },
      ],
      [STORAGE_KEYS.meta]: { seeded: true },
    });

    render(<VocabularyWorkspace />);
    fireEvent.click(await screen.findByRole("button", { name: "Esprit" }));

    const translationInput = await screen.findByPlaceholderText("ترجمه فارسی");
    fireEvent.change(translationInput, { target: { value: "ذوق و ظرافت" } });

    fireEvent.click(screen.getByRole("button", { name: "حیاتی" }));
    expect(translationInput).toHaveValue("ذوق و ظرافت");

    const saveButton = screen.getByRole("button", { name: "Save changes" });
    expect(saveButton).toBeEnabled();
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
    });
  });

  it("opens the export center without blindly preselecting every word", async () => {
    installChromeStorage();

    render(<VocabularyWorkspace />);
    await screen.findByText("Serendipity");

    fireEvent.click(screen.getByRole("button", { name: /Export center/i }));

    expect(await screen.findByText("0 words selected")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Select words to export" })).toBeDisabled();
  });

  it("preselects checked dashboard rows when exporting selected words", async () => {
    installChromeStorage();

    render(<VocabularyWorkspace />);
    fireEvent.click(await screen.findByRole("checkbox", { name: "Select Serendipity" }));
    fireEvent.click(await screen.findByRole("button", { name: /Export selected/i }));

    expect(await screen.findByText("1 word selected")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download 1 word" })).toBeEnabled();
  });

  it("opens the dedicated Translator tab, translates FA→EN, and saves the English word with its Persian meaning", async () => {
    const { data } = installChromeStorage();
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => ({
      ok: true,
      status: 200,
      json: async () => ({ translation: "Hello" }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    render(<VocabularyWorkspace />);
    await screen.findByText("Serendipity");

    const switcher = screen.getByRole("group", { name: "View switcher" });
    fireEvent.click(within(switcher).getByRole("button", { name: "Translator" }));

    const textarea = await screen.findByLabelText("Text to translate");
    fireEvent.change(textarea, { target: { value: "سلام" } });
    fireEvent.click(screen.getByRole("button", { name: "Translate" }));

    expect(await screen.findByText("Hello")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save to VocaVault" }));

    await waitFor(() => {
      const stored = (data.get(STORAGE_KEYS.words) ?? []) as Vocabulary[];
      expect(stored.some((word) => word.word === "Hello" && word.translation === "سلام")).toBe(
        true,
      );
    });
  });

  it("toggles the extension from the header and persists the disabled state", async () => {
    const { data } = installChromeStorage();

    const first = render(<VocabularyWorkspace />);
    const toggle = await screen.findByRole("switch", { name: "خاموش کردن افزونه" });
    expect(toggle).toHaveAttribute("aria-checked", "true");

    fireEvent.click(toggle);

    const offToggle = await screen.findByRole("switch", { name: "روشن کردن افزونه" });
    expect(offToggle).toHaveAttribute("aria-checked", "false");
    await waitFor(() => {
      expect(data.get(STORAGE_KEYS.settings)).toMatchObject({
        audioEnabled: true,
        extensionEnabled: false,
      });
    });

    first.unmount();
    render(<VocabularyWorkspace />);
    expect(await screen.findByRole("switch", { name: "روشن کردن افزونه" })).toHaveAttribute(
      "aria-checked",
      "false",
    );

    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    expect(await screen.findByText(/chrome:\/\/extensions/)).toBeInTheDocument();
  });
});
