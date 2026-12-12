import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { STORAGE_KEYS } from "./storage";
import { sampleWords, type Vocabulary } from "./vocabulary";
import { VocabularyWorkspace } from "./workspace";

type ChromeStub = {
  storage: {
    local: {
      get(keys: string[]): Promise<Record<string, unknown>>;
      set(items: Record<string, unknown>): Promise<void>;
    };
    onChanged: {
      addListener(): void;
      removeListener(): void;
    };
  };
};

function installChromeStorage(initial: Record<string, unknown> = {}) {
  const data = new Map<string, unknown>(Object.entries(initial));

  const stub: ChromeStub = {
    storage: {
      local: {
        async get(keys) {
          const out: Record<string, unknown> = {};
          for (const key of keys) if (data.has(key)) out[key] = data.get(key);
          return out;
        },
        async set(items) {
          for (const [key, value] of Object.entries(items)) data.set(key, value);
        },
      },
      onChanged: {
        addListener: () => {},
        removeListener: () => {},
      },
    },
  };

  (globalThis as unknown as { chrome?: ChromeStub }).chrome = stub;
  return data;
}

afterEach(() => {
  cleanup();
  delete (globalThis as unknown as { chrome?: ChromeStub }).chrome;
  window.localStorage.clear();
});

describe("Vocabulary workspace", () => {
  it("seeds the sample words once and reports chrome.storage", async () => {
    const data = installChromeStorage();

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
    const data = installChromeStorage({
      [STORAGE_KEYS.words]: [],
      [STORAGE_KEYS.meta]: { seeded: true },
    });

    render(<VocabularyWorkspace />);

    expect(await screen.findByText("No words found")).toBeInTheDocument();
    expect(data.get(STORAGE_KEYS.words)).toEqual([]);
  });
});
