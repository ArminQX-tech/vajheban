import { isPingMessage, type PingResponse } from "./messages";

const VERSION = "0.1.0";

declare global {
  interface Window {
    __vocavaultContentReady?: boolean;
  }
}

/**
 * Step 4 adds the selection chip. For now the content script only proves the
 * message channel between the page, the worker, and the popup works, and guards
 * against double injection.
 */
if (!window.__vocavaultContentReady) {
  window.__vocavaultContentReady = true;

  chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
    if (!isPingMessage(message)) return;
    sendResponse({ ok: true, version: VERSION } satisfies PingResponse);
  });
}
