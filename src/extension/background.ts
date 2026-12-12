import { createVocabularyStore, resolveStorageArea } from "@/features/vocabulary/storage";

import {
  isSaveSelectionMessage,
  MESSAGE_SAVE_SELECTION,
  type SaveSelectionMessage,
  type SaveSelectionResponse,
} from "./messages";

const CONTEXT_MENU_ID = "vocavault-save-selection";
const MAX_WORD_LENGTH = 120;

const store = createVocabularyStore(resolveStorageArea().area);

const logError = (message: string, error: unknown) => {
  console.error(`[vocavault] ${message}`, error);
};

async function seedVault(): Promise<void> {
  try {
    await store.ensureSeeded();
  } catch (error) {
    logError("could not seed the vault", error);
  }
}

async function saveSelection(input: SaveSelectionMessage): Promise<SaveSelectionResponse> {
  const word = input.word.trim().replace(/\s+/g, " ").slice(0, MAX_WORD_LENGTH);
  if (!word) return { ok: false, error: "The selection is empty." };

  const result = await store.addWord({
    word,
    ...(input.context ? { context: input.context } : {}),
    ...(input.sourceUrl ? { sourceUrl: input.sourceUrl } : {}),
    priority: "normal",
  });

  return { ok: true, added: result.added };
}

function flashBadge(): void {
  void chrome.action.setBadgeBackgroundColor({ color: "#2f6f5c" });
  void chrome.action.setBadgeText({ text: "✓" });
  setTimeout(() => {
    void chrome.action.setBadgeText({ text: "" });
  }, 1500);
}

function registerContextMenu(): void {
  // removeAll keeps installs/updates idempotent instead of stacking menus.
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: CONTEXT_MENU_ID,
      title: 'Save "%s" to VocaVault',
      contexts: ["selection"],
    });
  });
}

chrome.runtime.onInstalled.addListener(() => {
  void seedVault();
  registerContextMenu();
});

chrome.runtime.onStartup.addListener(() => {
  void seedVault();
});

chrome.contextMenus.onClicked.addListener((info) => {
  if (info.menuItemId !== CONTEXT_MENU_ID) return;

  const selected = info.selectionText ?? "";
  if (!selected.trim()) return;

  void saveSelection({
    type: MESSAGE_SAVE_SELECTION,
    word: selected,
    ...(info.pageUrl ? { sourceUrl: info.pageUrl } : {}),
  })
    .then((response) => {
      if (response.ok) flashBadge();
    })
    .catch((error: unknown) => logError("could not save the selected word", error));
});

chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
  if (!isSaveSelectionMessage(message)) return;

  void saveSelection(message)
    .then((response) => sendResponse(response))
    .catch((error: unknown) => {
      logError("could not save a captured word", error);
      sendResponse({ ok: false, error: "Storage write failed." } satisfies SaveSelectionResponse);
    });

  // Keep the channel open for the async response.
  return true;
});
