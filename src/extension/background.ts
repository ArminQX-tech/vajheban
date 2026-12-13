import { createVocabularyStore, resolveStorageArea } from "@/features/vocabulary/storage";

import { createWorkerController } from "./worker";

const store = createVocabularyStore(resolveStorageArea().area);
const controller = createWorkerController({
  store,
  action: chrome.action,
  contextMenus: chrome.contextMenus,
});

chrome.runtime.onInstalled.addListener(() => {
  void controller.seedVault();
  controller.registerContextMenu();
});

chrome.runtime.onStartup.addListener(() => {
  void controller.seedVault();
});

chrome.contextMenus.onClicked.addListener((info) => {
  void controller.handleContextMenuClick(info);
});

chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
  return controller.handleRuntimeMessage(message, sendResponse);
});
