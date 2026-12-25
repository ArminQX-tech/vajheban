import { parseSettings, STORAGE_KEYS } from "@/features/vocabulary/storage";
import type { Priority } from "@/features/vocabulary/vocabulary";

import {
  isPingMessage,
  MESSAGE_SAVE_SELECTION,
  MESSAGE_TRANSLATE_SELECTION,
  type PingResponse,
  type SaveSelectionMessage,
  type SaveSelectionResponse,
  type TranslateSelectionMessage,
  type TranslateSelectionResponse,
} from "./messages";
import { mountSelectionChip } from "./selection-chip";

const VERSION = "0.1.0";

declare global {
  interface Window {
    __vocavaultContentReady?: boolean;
  }
}

function sendRuntimeMessage<T>(message: unknown, fallbackError: string): Promise<T> {
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage(message, (response: unknown) => {
        const runtimeError = chrome.runtime.lastError;
        if (runtimeError) {
          const invalidated = /context invalidated/i.test(runtimeError.message ?? "");
          resolve({
            ok: false,
            error: invalidated ? "Reload page to retry" : fallbackError,
          } as T);
          return;
        }

        if (typeof response === "object" && response !== null && "ok" in response) {
          resolve(response as T);
          return;
        }

        resolve({ ok: false, error: fallbackError } as T);
      });
    } catch {
      resolve({ ok: false, error: "Reload page to retry" } as T);
    }
  });
}

function sendSaveSelection(payload: {
  word: string;
  context: string;
  sourceUrl?: string;
  priority: Priority;
  translation?: string;
}): Promise<SaveSelectionResponse> {
  const message: SaveSelectionMessage = {
    type: MESSAGE_SAVE_SELECTION,
    word: payload.word,
    priority: payload.priority,
    ...(payload.context ? { context: payload.context } : {}),
    ...(payload.sourceUrl ? { sourceUrl: payload.sourceUrl } : {}),
    ...(payload.translation ? { translation: payload.translation } : {}),
  };

  return sendRuntimeMessage<SaveSelectionResponse>(message, "Couldn't save");
}

function sendTranslateSelection(payload: {
  word: string;
  context: string;
  sourceUrl?: string;
}): Promise<TranslateSelectionResponse> {
  const message: TranslateSelectionMessage = {
    type: MESSAGE_TRANSLATE_SELECTION,
    word: payload.word,
    ...(payload.context ? { context: payload.context } : {}),
  };

  return sendRuntimeMessage<TranslateSelectionResponse>(message, "Couldn't translate");
}

if (!window.__vocavaultContentReady) {
  window.__vocavaultContentReady = true;

  chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
    if (!isPingMessage(message)) return;
    sendResponse({ ok: true, version: VERSION } satisfies PingResponse);
  });

  let chip: ReturnType<typeof mountSelectionChip> | null = null;

  const applyExtensionEnabled = (enabled: boolean) => {
    if (enabled) {
      if (!chip) {
        chip = mountSelectionChip({
          onSave: sendSaveSelection,
          onTranslate: sendTranslateSelection,
        });
      }
      return;
    }
    if (chip) {
      chip.destroy();
      chip = null;
    }
  };

  const readEnabled = (value: unknown) => parseSettings(value).extensionEnabled;

  try {
    const storage = chrome.storage?.local;
    if (storage) {
      void storage
        .get([STORAGE_KEYS.settings])
        .then((data) => applyExtensionEnabled(readEnabled(data[STORAGE_KEYS.settings])))
        .catch(() => applyExtensionEnabled(true));

      chrome.storage?.onChanged?.addListener((changes, areaName) => {
        if (areaName !== "local" || !(STORAGE_KEYS.settings in changes)) return;
        const change = changes[STORAGE_KEYS.settings] as { newValue?: unknown } | undefined;
        applyExtensionEnabled(readEnabled(change?.newValue));
      });
    } else {
      applyExtensionEnabled(true);
    }
  } catch {
    applyExtensionEnabled(true);
  }
}
