import { createVocabularyStore, resolveStorageArea } from "@/features/vocabulary/storage";

import { createTranslator } from "./translation";
import { createWorkerController } from "./worker";

const area = resolveStorageArea().area;
const store = createVocabularyStore(area);
const translator = createTranslator({
  area,
  onError: (message, error) => {
    console.warn(`[vocavault] ${message}`, error);
  },
});
const controller = createWorkerController({
  store,
  translator,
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
