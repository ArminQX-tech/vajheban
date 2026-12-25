import {
  createVocabularyStore,
  getOrCreateInstallId,
  parseSettings,
  resolveStorageArea,
  STORAGE_KEYS,
} from "@/features/vocabulary/storage";

import { lookupDictionaryDetails } from "./dictionary";
import { createTranslator, DEFAULT_TRANSLATION_PROXY_URL } from "./translation";
import { createWorkerController } from "./worker";

const area = resolveStorageArea().area;
const store = createVocabularyStore(area);

/** Cached install ID (lazy-initialized once). */
let cachedInstallId: string | null = null;

/** Get the anonymous install ID, caching it after first read. */
async function getInstallId(): Promise<string> {
  if (!cachedInstallId) {
    cachedInstallId = await getOrCreateInstallId(area);
  }
  return cachedInstallId;
}

/** Read translation settings from storage, defaulting to the deployed proxy. */
async function readTranslationSettings(): Promise<{
  apiKey?: string;
  proxyUrl?: string;
  clientId?: string;
}> {
  const [settings, clientId] = await Promise.all([store.readSettings(), getInstallId()]);
  const apiKey = settings.translationApiKey?.trim();
  const proxyUrl = settings.translationProxyUrl?.trim() || DEFAULT_TRANSLATION_PROXY_URL;
  return {
    ...(apiKey ? { apiKey } : {}),
    proxyUrl,
    clientId,
  };
}

const translator = createTranslator({
  area,
  settingsReader: readTranslationSettings,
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
