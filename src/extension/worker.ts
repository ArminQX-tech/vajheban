import { normalizeWord, wordsMatch, type VocabularyStore } from "@/features/vocabulary/storage";

import { isSingleWordLookupCandidate, type DictionaryDetails } from "./dictionary";
import {
  isSaveSelectionMessage,
  isTranslateSelectionMessage,
  MESSAGE_SAVE_SELECTION,
  type SaveSelectionMessage,
  type SaveSelectionResponse,
  type TranslateSelectionMessage,
  type TranslateSelectionResponse,
  type WorkerResponse,
} from "./messages";

export const CONTEXT_MENU_ID = "vocavault-save-selection";
export const MAX_WORD_LENGTH = 120;
export const MAX_CONTEXT_LENGTH = 500;

export type BadgeKind = "added" | "duplicate" | "error";

export type WordTranslator = {
  translate(input: { word: string; context?: string }): Promise<{ translation: string | null }>;
};

export type WorkerActionApi = {
  setBadgeBackgroundColor(details: { color: string }): Promise<void> | void;
  setBadgeTextColor?(details: { color: string }): Promise<void> | void;
  setBadgeText(details: { text: string }): Promise<void> | void;
};

export type WorkerContextMenusApi = {
  removeAll(callback: () => void): void;
  create(createProperties: chrome.contextMenus.CreateProperties): void;
};

function clampAtWordBoundary(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  const sliced = text.slice(0, maxLength).trimEnd();
  const lastSpace = sliced.lastIndexOf(" ");
  if (lastSpace > maxLength * 0.5) {
    return sliced.slice(0, lastSpace).trimEnd();
  }
  return sliced;
}

function sanitizeContext(context: string | undefined): string | undefined {
  if (!context) return undefined;
  const normalized = context.trim().replace(/\s+/g, " ");
  if (!normalized) return undefined;
  if (normalized.length <= MAX_CONTEXT_LENGTH) return normalized;
  return `${clampAtWordBoundary(normalized, MAX_CONTEXT_LENGTH - 1)}…`;
}

function sanitizeSourceUrl(url: string | undefined): string | undefined {
  if (!url) return undefined;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.href;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function createWorkerController(deps: {
  store: VocabularyStore;
  action?: WorkerActionApi;
  contextMenus?: WorkerContextMenusApi;
  translator?: WordTranslator;
  dictionaryLookup?: (word: string) => Promise<DictionaryDetails | null>;
  onError?: (message: string, error: unknown) => void;
}) {
  const { store, action, contextMenus, translator, dictionaryLookup } = deps;
  const logError =
    deps.onError ??
    ((message: string, error: unknown) => {
      console.error(`[vocavault] ${message}`, error);
    });

  let badgeTimer: ReturnType<typeof setTimeout> | undefined;

  const flashBadge = (kind: BadgeKind): void => {
    if (!action) return;

    if (badgeTimer !== undefined) {
      clearTimeout(badgeTimer);
      badgeTimer = undefined;
    }

    const color = kind === "error" ? "#b91c1c" : kind === "duplicate" ? "#526b62" : "#2f6f5c";
    const text = kind === "error" ? "!" : "✓";
    const duration = kind === "error" ? 2200 : 1500;

    void Promise.resolve(action.setBadgeBackgroundColor({ color })).catch(() => {});
    if (action.setBadgeTextColor) {
      void Promise.resolve(action.setBadgeTextColor({ color: "#ffffff" })).catch(() => {});
    }
    void Promise.resolve(action.setBadgeText({ text })).catch(() => {});

    badgeTimer = setTimeout(() => {
      badgeTimer = undefined;
      void Promise.resolve(action.setBadgeText({ text: "" })).catch(() => {});
    }, duration);
  };

  const seedVault = async (): Promise<void> => {
    try {
      await store.ensureSeeded();
    } catch (error) {
      logError("could not seed the vault", error);
    }
  };

  const isExtensionEnabled = async (): Promise<boolean> => {
    try {
      return (await store.readSettings()).extensionEnabled;
    } catch {
      return true;
    }
  };

  const resolveTranslation = async (word: string, context?: string): Promise<string> => {
    if (!translator) return "";
    try {
      const result = await translator.translate({ word, ...(context ? { context } : {}) });
      return result.translation?.trim() ?? "";
    } catch (error) {
      logError("could not translate a captured word", error);
      return "";
    }
  };

  const resolveDictionaryDetails = async (word: string): Promise<DictionaryDetails | null> => {
    if (!dictionaryLookup || !isSingleWordLookupCandidate(word)) return null;
    try {
      return await dictionaryLookup(word);
    } catch (error) {
      logError("could not look up dictionary details", error);
      return null;
    }
  };

  const translateSelection = async (
    input: TranslateSelectionMessage,
  ): Promise<TranslateSelectionResponse> => {
    const normalizedWord = clampAtWordBoundary(normalizeWord(input.word), MAX_WORD_LENGTH);
    if (!normalizedWord) {
      return { ok: false, error: "The selection is empty." };
    }
    if (!(await isExtensionEnabled())) {
      return { ok: false, error: "VocaVault is turned off." };
    }

    const context = sanitizeContext(input.context);
    const [translation, details] = await Promise.all([
      resolveTranslation(normalizedWord, context),
      resolveDictionaryDetails(normalizedWord),
    ]);
    return {
      ok: true,
      translation: translation.trim() ? translation.trim() : null,
      ...(details?.partOfSpeech ? { partOfSpeech: details.partOfSpeech } : {}),
      ...(details?.pronunciation ? { pronunciation: details.pronunciation } : {}),
      ...(details?.audioUrl ? { audioUrl: details.audioUrl } : {}),
    };
  };

  const saveSelection = async (input: SaveSelectionMessage): Promise<SaveSelectionResponse> => {
    const normalizedWord = clampAtWordBoundary(normalizeWord(input.word), MAX_WORD_LENGTH);
    if (!normalizedWord) {
      flashBadge("error");
      return { ok: false, error: "The selection is empty." };
    }
    if (!(await isExtensionEnabled())) {
      return { ok: false, error: "VocaVault is turned off." };
    }

    const context = sanitizeContext(input.context);
    const sourceUrl = sanitizeSourceUrl(input.sourceUrl);

    try {
      await store.ensureSeeded();

      // Report duplicates before translating: a repeated save must not wait on
      // the provider chain (or six-second timeouts) just to say "already saved".
      const existing = (await store.readWords()).find((entry) =>
        wordsMatch(entry.word, normalizedWord),
      );
      if (existing) {
        flashBadge("duplicate");
        return { ok: true, added: false, word: existing };
      }

      // Reuse a translation the chip already fetched for this selection; only
      // call the provider chain when none was supplied.
      const translation =
        input.translation?.trim() || (await resolveTranslation(normalizedWord, context));
      const result = await store.addWord({
        word: normalizedWord,
        translation,
        ...(context ? { context } : {}),
        ...(sourceUrl ? { sourceUrl } : {}),
        priority: input.priority ?? "normal",
      });

      flashBadge(result.added ? "added" : "duplicate");
      return {
        ok: true,
        added: result.added,
        word: result.added ? result.word : result.existing,
      };
    } catch (error) {
      logError("could not save a captured word", error);
      flashBadge("error");
      return { ok: false, error: "Storage write failed." };
    }
  };

  const registerContextMenu = (): void => {
    if (!contextMenus) return;
    // removeAll keeps installs/updates idempotent instead of stacking menus.
    contextMenus.removeAll(() => {
      contextMenus.create({
        id: CONTEXT_MENU_ID,
        title: 'Save "%s" to VocaVault',
        contexts: ["selection"],
      });
    });
  };

  const handleContextMenuClick = (
    info: Pick<chrome.contextMenus.OnClickData, "menuItemId" | "selectionText" | "pageUrl">,
  ): Promise<SaveSelectionResponse | null> => {
    if (info.menuItemId !== CONTEXT_MENU_ID) return Promise.resolve(null);

    const selected = info.selectionText ?? "";
    if (!selected.trim()) return Promise.resolve(null);

    return saveSelection({
      type: MESSAGE_SAVE_SELECTION,
      word: selected,
      ...(info.pageUrl ? { sourceUrl: info.pageUrl } : {}),
    });
  };

  const handleRuntimeMessage = (
    message: unknown,
    sendResponse: (response: WorkerResponse) => void,
  ): boolean => {
    if (isSaveSelectionMessage(message)) {
      void saveSelection(message).then((response) => {
        sendResponse(response);
      });
      // Keep the channel open for the async response.
      return true;
    }

    if (isTranslateSelectionMessage(message)) {
      void translateSelection(message).then((response) => {
        sendResponse(response);
      });
      return true;
    }

    return false;
  };

  return {
    seedVault,
    saveSelection,
    translateSelection,
    flashBadge,
    registerContextMenu,
    handleContextMenuClick,
    handleRuntimeMessage,
  };
}
