import type { Priority, Vocabulary } from "@/features/vocabulary/vocabulary";

/** Messages exchanged between the popup/dashboard, worker, and content script. */
export const MESSAGE_PING = "VOCAVAULT_PING";
export const MESSAGE_SAVE_SELECTION = "VOCAVAULT_SAVE_SELECTION";
export const MESSAGE_TRANSLATE_SELECTION = "VOCAVAULT_TRANSLATE_SELECTION";

export type PingMessage = { type: typeof MESSAGE_PING };

export type SaveSelectionMessage = {
  type: typeof MESSAGE_SAVE_SELECTION;
  word: string;
  context?: string;
  sourceUrl?: string;
  priority?: Priority;
  /**
   * Translation the chip already fetched for this exact selection. When set,
   * the worker stores it as-is instead of issuing another translation request.
   */
  translation?: string;
};

export type TranslateSelectionMessage = {
  type: typeof MESSAGE_TRANSLATE_SELECTION;
  word: string;
  context?: string;
};

export type PingResponse = { ok: true; version: string };

export type SaveSelectionResponse =
  { ok: true; added: boolean; word?: Vocabulary } | { ok: false; error: string };

export type TranslateSelectionResponse =
  | {
      ok: true;
      translation: string | null;
      /** Optional dictionary metadata when the available translation API supplies it. */
      partOfSpeech?: string | null;
      pronunciation?: string | null;
      audioUrl?: string | null;
    }
  | { ok: false; error: string };

export type WorkerResponse = SaveSelectionResponse | TranslateSelectionResponse;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function isPingMessage(value: unknown): value is PingMessage {
  return isRecord(value) && value["type"] === MESSAGE_PING;
}

export function isSaveSelectionMessage(value: unknown): value is SaveSelectionMessage {
  if (!isRecord(value)) return false;
  if (value["type"] !== MESSAGE_SAVE_SELECTION) return false;
  if (typeof value["word"] !== "string") return false;
  if (value["context"] !== undefined && typeof value["context"] !== "string") return false;
  if (value["sourceUrl"] !== undefined && typeof value["sourceUrl"] !== "string") return false;
  if (value["translation"] !== undefined && typeof value["translation"] !== "string") return false;
  if (
    value["priority"] !== undefined &&
    value["priority"] !== "urgent" &&
    value["priority"] !== "medium" &&
    value["priority"] !== "normal"
  ) {
    return false;
  }
  return true;
}

export function isTranslateSelectionMessage(value: unknown): value is TranslateSelectionMessage {
  if (!isRecord(value)) return false;
  if (value["type"] !== MESSAGE_TRANSLATE_SELECTION) return false;
  if (typeof value["word"] !== "string") return false;
  if (value["context"] !== undefined && typeof value["context"] !== "string") return false;
  return true;
}
