import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { STORAGE_KEYS } from "@/features/vocabulary/storage";
import { sampleWords } from "@/features/vocabulary/vocabulary";

import { PopupApp } from "./PopupApp";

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
  return { stub, data };
}

afterEach(() => {
  cleanup();
  delete (globalThis as unknown as { chrome?: ChromeStub }).chrome;
  window.localStorage.clear();
});

describe("PopupApp loading and empty states", () => {
  it("shows an error state and recovers when clicking Try again", async () => {
    const { stub } = installChromeStorage();
    const realGet = stub.storage.local.get;
    let shouldFail = true;
    stub.storage.local.get = async (keys) => {
      if (shouldFail) throw new Error("storage failed");
      return realGet(keys);
    };

    render(<PopupApp />);

    expect(
      await screen.findByText("Your vault could not be opened on this device."),
    ).toBeInTheDocument();

    shouldFail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByText("Serendipity")).toBeInTheDocument();
  });

  it("distinguishes an empty vault from filtered-empty results", async () => {
    installChromeStorage({
      [STORAGE_KEYS.words]: [],
      [STORAGE_KEYS.meta]: { seeded: true },
    });

    const first = render(<PopupApp />);
    expect(await screen.findByText("Your vault is empty")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reset filters" })).not.toBeInTheDocument();
    first.unmount();

    installChromeStorage({
      [STORAGE_KEYS.words]: [sampleWords[0]!],
      [STORAGE_KEYS.meta]: { seeded: true },
    });

    render(<PopupApp />);
    const input = await screen.findByPlaceholderText("Find a word...");
    fireEvent.change(input, { target: { value: "not-in-vault" } });

    expect(await screen.findByText("No words found")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reset filters" }));

    expect(await screen.findByText("Serendipity")).toBeInTheDocument();
  });

  it("toggles the extension from the popup header and stays usable when disabled", async () => {
    const { data } = installChromeStorage();

    const first = render(<PopupApp />);
    const toggle = await screen.findByRole("switch", { name: "خاموش کردن افزونه" });
    expect(toggle).toHaveAttribute("aria-checked", "true");

    fireEvent.click(toggle);

    expect(await screen.findByRole("switch", { name: "روشن کردن افزونه" })).toHaveAttribute(
      "aria-checked",
      "false",
    );
    await waitFor(() => {
      expect(data.get(STORAGE_KEYS.settings)).toMatchObject({
        audioEnabled: true,
        extensionEnabled: false,
      });
    });
    expect(screen.getByText("Serendipity")).toBeInTheDocument();

    first.unmount();
    render(<PopupApp />);
    expect(await screen.findByRole("switch", { name: "روشن کردن افزونه" })).toHaveAttribute(
      "aria-checked",
      "false",
    );
  });

  it("renders a compact footer link to the GitHub repository", async () => {
    installChromeStorage();

    render(<PopupApp />);
    const link = await screen.findByRole("link", {
      name: "VocaVault on GitHub (star or report an issue)",
    });
    expect(link).toHaveAttribute("href", "https://github.com/ArminQX-tech/vajheban");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("keeps the popup focused without embedding the Translator", async () => {
    installChromeStorage();

    render(<PopupApp />);
    expect(await screen.findByText("Serendipity")).toBeInTheDocument();
    expect(screen.queryByLabelText("Text to translate")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Translate" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Open full dashboard/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Export/i })).toBeInTheDocument();
  });
});
