/** Messages exchanged between the popup/dashboard, worker, and content script. */
export const MESSAGE_PING = "VOCAVAULT_PING";
export const MESSAGE_SAVE_SELECTION = "VOCAVAULT_SAVE_SELECTION";

export type PingMessage = { type: typeof MESSAGE_PING };

export type SaveSelectionMessage = {
  type: typeof MESSAGE_SAVE_SELECTION;
  word: string;
  context?: string;
  sourceUrl?: string;
};

export type PingResponse = { ok: true; version: string };

export type SaveSelectionResponse = { ok: boolean; added?: boolean; error?: string };

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function isPingMessage(value: unknown): value is PingMessage {
  return isRecord(value) && value["type"] === MESSAGE_PING;
}

export function isSaveSelectionMessage(value: unknown): value is SaveSelectionMessage {
  return (
    isRecord(value) && value["type"] === MESSAGE_SAVE_SELECTION && typeof value["word"] === "string"
  );
}
