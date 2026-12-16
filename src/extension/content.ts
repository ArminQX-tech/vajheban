import type { Priority } from "@/features/vocabulary/vocabulary";

import {
  isPingMessage,
  MESSAGE_SAVE_SELECTION,
  type PingResponse,
  type SaveSelectionMessage,
  type SaveSelectionResponse,
} from "./messages";
import { mountSelectionChip } from "./selection-chip";

const VERSION = "0.1.0";

declare global {
  interface Window {
    __vocavaultContentReady?: boolean;
  }
}

function sendSaveSelection(payload: {
  word: string;
  context: string;
  sourceUrl?: string;
  priority: Priority;
}): Promise<SaveSelectionResponse> {
  return new Promise((resolve) => {
    const message: SaveSelectionMessage = {
      type: MESSAGE_SAVE_SELECTION,
      word: payload.word,
      priority: payload.priority,
      ...(payload.context ? { context: payload.context } : {}),
      ...(payload.sourceUrl ? { sourceUrl: payload.sourceUrl } : {}),
    };

    try {
      chrome.runtime.sendMessage(message, (response: unknown) => {
        const runtimeError = chrome.runtime.lastError;
        if (runtimeError) {
          const invalidated = /context invalidated/i.test(runtimeError.message ?? "");
          resolve({
            ok: false,
            error: invalidated ? "Reload page to save" : "Couldn't save",
          });
          return;
        }

        if (typeof response === "object" && response !== null && "ok" in response) {
          resolve(response as SaveSelectionResponse);
          return;
        }

        resolve({ ok: false, error: "Couldn't save" });
      });
    } catch {
      resolve({ ok: false, error: "Reload page to save" });
    }
  });
}

if (!window.__vocavaultContentReady) {
  window.__vocavaultContentReady = true;

  chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
    if (!isPingMessage(message)) return;
    sendResponse({ ok: true, version: VERSION } satisfies PingResponse);
  });

  mountSelectionChip({ onSave: sendSaveSelection });
}
