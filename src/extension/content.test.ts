import { afterEach, describe, expect, it, vi } from "vitest";

import { STORAGE_KEYS } from "@/features/vocabulary/storage";

type SettingsChange = Record<string, { newValue?: unknown; oldValue?: unknown }>;
type ChangeListener = (changes: SettingsChange, areaName: string) => void;

async function flush() {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

function installChrome(initialSettings: unknown) {
  const listeners = new Set<ChangeListener>();
  const runtimeOnMessage = vi.fn();
  const chromeStub = {
    runtime: {
      sendMessage: vi.fn(),
      onMessage: { addListener: runtimeOnMessage },
    },
    storage: {
      local: {
        get: vi.fn(async (keys: string[]) => {
          if (!keys.includes(STORAGE_KEYS.settings) || initialSettings === undefined) return {};
          return { [STORAGE_KEYS.settings]: initialSettings };
        }),
        set: vi.fn(async () => {}),
      },
      onChanged: {
        addListener: vi.fn((listener: ChangeListener) => listeners.add(listener)),
        removeListener: vi.fn((listener: ChangeListener) => listeners.delete(listener)),
      },
    },
  };
  (globalThis as unknown as { chrome?: unknown }).chrome = chromeStub;
  return { chromeStub, listeners, runtimeOnMessage };
}

async function loadContent(initialSettings: unknown) {
  const harness = installChrome(initialSettings);
  vi.resetModules();
  delete (window as unknown as { __vocavaultContentReady?: boolean }).__vocavaultContentReady;
  await import("./content");
  await flush();
  return harness;
}

function emitSettings(listeners: Set<ChangeListener>, settings: unknown) {
  for (const listener of listeners) {
    listener({ [STORAGE_KEYS.settings]: { newValue: settings } }, "local");
  }
}

afterEach(() => {
  document.getElementById("vocavault-selection-host")?.remove();
  document.body.innerHTML = "";
  window.getSelection()?.removeAllRanges();
  delete (globalThis as unknown as { chrome?: unknown }).chrome;
  delete (window as unknown as { __vocavaultContentReady?: boolean }).__vocavaultContentReady;
});

describe("content script extension toggle", () => {
  it("keeps the selection chip off while disabled and still answers pings", async () => {
    const { listeners, runtimeOnMessage } = await loadContent({
      audioEnabled: true,
      extensionEnabled: false,
    });

    expect(runtimeOnMessage).toHaveBeenCalledTimes(1);
    expect(document.getElementById("vocavault-selection-host")).toBeNull();

    const listener = runtimeOnMessage.mock.calls[0]?.[0] as (
      message: unknown,
      sender: unknown,
      sendResponse: (response: unknown) => void,
    ) => void;
    const sendResponse = vi.fn();
    listener({ type: "VOCAVAULT_PING" }, {}, sendResponse);
    expect(sendResponse).toHaveBeenCalledWith({ ok: true, version: "0.1.0" });

    emitSettings(listeners, { audioEnabled: true, extensionEnabled: true });
    expect(document.getElementById("vocavault-selection-host")).not.toBeNull();

    emitSettings(listeners, { audioEnabled: true, extensionEnabled: false });
    expect(document.getElementById("vocavault-selection-host")).toBeNull();
  });

  it("mounts the chip by default when no stored setting exists", async () => {
    const { listeners } = await loadContent(undefined);

    expect(document.getElementById("vocavault-selection-host")).not.toBeNull();

    emitSettings(listeners, { audioEnabled: true, extensionEnabled: false });
    expect(document.getElementById("vocavault-selection-host")).toBeNull();
  });
});
