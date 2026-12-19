import {
  createVocabularyStore,
  parseSettings,
  resolveStorageArea,
  STORAGE_KEYS,
} from "@/features/vocabulary/storage";

import { lookupDictionaryDetails } from "./dictionary";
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
  dictionaryLookup: lookupDictionaryDetails,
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

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local") return;
  const settingsChange = changes[STORAGE_KEYS.settings];
  if (!settingsChange) return;
  if (parseSettings(settingsChange.newValue).extensionEnabled) {
    controller.registerContextMenu();
  } else {
    chrome.contextMenus.removeAll(() => {});
  }
});

chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
  return controller.handleRuntimeMessage(message, sendResponse);
});
