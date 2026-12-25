import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import type { Priority, Vocabulary } from "./vocabulary";
import {
  createVocabularyStore,
  defaultSettings,
  getChromeApi,
  resolveStorageArea,
  STORAGE_KEYS,
  type NewWordInput,
  type Settings,
  type StorageKind,
  type UpdateWordPatch,
  type VocabularyStore,
} from "./storage";

export type VaultStatus = "loading" | "ready" | "error";

export type AddWordOutcome =
  { added: true; word: Vocabulary } | { added: false; existing?: Vocabulary };

export type VocabularyVault = {
  status: VaultStatus;
  words: Vocabulary[];
  settings: Settings;
  storageKind: StorageKind;
  addWord: (input: NewWordInput) => Promise<AddWordOutcome>;
  updateWord: (id: string, patch: UpdateWordPatch) => Promise<void>;
  removeWord: (id: string) => Promise<Vocabulary | null>;
  restoreWord: (word: Vocabulary) => Promise<void>;
  toggleFavorite: (id: string) => Promise<void>;
  setPriority: (id: string, priority: Priority) => Promise<void>;
  setAudioEnabled: (enabled: boolean) => Promise<void>;
  setExtensionEnabled: (enabled: boolean) => Promise<void>;
  setTranslationProxyUrl: (url: string) => Promise<void>;
  reload: () => Promise<void>;
};

/**
 * Loads the vocabulary from the best available storage area and keeps it in
 * sync across extension contexts. Safe under SSR: storage is only touched
 * inside effects, so the first client render matches the server.
 */
export function useVocabulary(): VocabularyVault {
  const [storageKind, setStorageKind] = useState<StorageKind>("memory");
  const storeRef = useRef<VocabularyStore | null>(null);
  const mountedRef = useRef(true);
  const refreshSeqRef = useRef(0);

  const [status, setStatus] = useState<VaultStatus>("loading");
  const [words, setWords] = useState<Vocabulary[]>([]);
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const wordsRef = useRef<Vocabulary[]>([]);

  const ensureStore = useCallback((): VocabularyStore => {
    if (!storeRef.current) {
      const resolved = resolveStorageArea();
      setStorageKind(resolved.kind);
      storeRef.current = createVocabularyStore(resolved.area);
    }
    return storeRef.current;
  }, []);

  const setAllWords = useCallback((next: Vocabulary[]) => {
    wordsRef.current = next;
    setWords(next);
  }, []);

  const refresh = useCallback(async () => {
    const store = storeRef.current;
    if (!store) return;

    const seq = ++refreshSeqRef.current;
    try {
      const [nextWords, nextSettings] = await Promise.all([
        store.readWords(),
        store.readSettings(),
      ]);
      if (!mountedRef.current || seq !== refreshSeqRef.current) return;
      setAllWords(nextWords);
      setSettings(nextSettings);
    } catch (error) {
      console.error("[vocavault] could not refresh storage", error);
    }
  }, [setAllWords]);

  const loadVault = useCallback(async () => {
    const seq = ++refreshSeqRef.current;
    setStatus("loading");
    try {
      const resolved = resolveStorageArea();
      if (!mountedRef.current || seq !== refreshSeqRef.current) return;
      setStorageKind(resolved.kind);
      const store = createVocabularyStore(resolved.area);
      storeRef.current = store;

      const [seeded, loadedSettings] = await Promise.all([
        store.ensureSeeded(),
        store.readSettings(),
      ]);
      if (!mountedRef.current || seq !== refreshSeqRef.current) return;
      setAllWords(seeded);
      setSettings(loadedSettings);
      setStatus("ready");
    } catch (error) {
      console.error("[vocavault] could not load storage", error);
      if (!mountedRef.current || seq !== refreshSeqRef.current) return;
      setAllWords([]);
      setStatus("error");
    }
  }, [setAllWords]);

  const reportError = useCallback(
    (error: unknown) => {
      console.error("[vocavault] storage write failed", error);
      toast.error("Could not save to your vault.");
      void refresh();
    },
    [refresh],
  );

  useEffect(() => {
    mountedRef.current = true;
    void loadVault();
    return () => {
      mountedRef.current = false;
    };
  }, [loadVault]);

  useEffect(() => {
    if (status !== "ready") return;

    const watchingKeys: string[] = [STORAGE_KEYS.words, STORAGE_KEYS.settings];

    const onChromeChange = (changes: Record<string, unknown>, areaName: string) => {
      if (areaName !== "local") return;
      if (!watchingKeys.some((key) => key in changes)) return;
      void refresh();
    };

    const chromeApi = getChromeApi();
    chromeApi?.storage?.onChanged?.addListener(onChromeChange);

    const onStorage = (event: StorageEvent) => {
      if (!event.key || !watchingKeys.includes(event.key)) return;
      void refresh();
    };
    window.addEventListener("storage", onStorage);

    return () => {
      chromeApi?.storage?.onChanged?.removeListener(onChromeChange);
      window.removeEventListener("storage", onStorage);
    };
  }, [status, refresh]);

  const addWord = useCallback(
    async (input: NewWordInput): Promise<AddWordOutcome> => {
      try {
        refreshSeqRef.current += 1;
        const result = await ensureStore().addWord(input);
        setAllWords(result.words);
        return result.added
          ? { added: true, word: result.word }
          : { added: false, existing: result.existing };
      } catch (error) {
        reportError(error);
        return { added: false };
      }
    },
    [ensureStore, setAllWords, reportError],
  );

  const updateWord = useCallback(
    async (id: string, patch: UpdateWordPatch) => {
      try {
        refreshSeqRef.current += 1;
        setAllWords(await ensureStore().updateWord(id, patch));
      } catch (error) {
        reportError(error);
      }
    },
    [ensureStore, setAllWords, reportError],
  );

  const removeWord = useCallback(
    async (id: string): Promise<Vocabulary | null> => {
      try {
        refreshSeqRef.current += 1;
        const result = await ensureStore().removeWord(id);
        setAllWords(result.words);
        return result.removed;
      } catch (error) {
        reportError(error);
        return null;
      }
    },
    [ensureStore, setAllWords, reportError],
  );

  const restoreWord = useCallback(
    async (word: Vocabulary) => {
      try {
        refreshSeqRef.current += 1;
        setAllWords(await ensureStore().restoreWord(word));
      } catch (error) {
        reportError(error);
      }
    },
    [ensureStore, setAllWords, reportError],
  );

  const toggleFavorite = useCallback(
    async (id: string) => {
      const current = wordsRef.current.find((entry) => entry.id === id);
      if (!current) return;

      const nextFavorite = !current.favorite;
      refreshSeqRef.current += 1;
      setAllWords(
        wordsRef.current.map((entry) =>
          entry.id === id ? { ...entry, favorite: nextFavorite } : entry,
        ),
      );

      try {
        await ensureStore().setFavorite(id, nextFavorite);
      } catch (error) {
        reportError(error);
      }
    },
    [ensureStore, setAllWords, reportError],
  );

  const setPriority = useCallback(
    async (id: string, priority: Priority) => {
      try {
        refreshSeqRef.current += 1;
        setAllWords(await ensureStore().setPriority(id, priority));
      } catch (error) {
        reportError(error);
      }
    },
    [ensureStore, setAllWords, reportError],
  );

  const setBooleanSetting = useCallback(
    async (key: "audioEnabled" | "extensionEnabled", enabled: boolean) => {
      refreshSeqRef.current += 1;
      setSettings((current) => ({ ...current, [key]: enabled }));
      try {
        const store = ensureStore();
        const current = await store.readSettings();
        await store.writeSettings({ ...current, [key]: enabled });
      } catch (error) {
        setSettings((current) => ({ ...current, [key]: !enabled }));
        reportError(error);
      }
    },
    [ensureStore, reportError],
  );

  const setAudioEnabled = useCallback(
    (enabled: boolean) => setBooleanSetting("audioEnabled", enabled),
    [setBooleanSetting],
  );

  const setExtensionEnabled = useCallback(
    (enabled: boolean) => setBooleanSetting("extensionEnabled", enabled),
    [setBooleanSetting],
  );

  const setTranslationProxyUrl = useCallback(
    async (url: string) => {
      refreshSeqRef.current += 1;
      setSettings((current) => ({ ...current, translationProxyUrl: url }));
      try {
        const store = ensureStore();
        const current = await store.readSettings();
        await store.writeSettings({ ...current, translationProxyUrl: url });
      } catch (error) {
        reportError(error);
      }
    },
    [ensureStore, reportError],
  );

  const reload = useCallback(async () => {
    if (status !== "ready") {
      await loadVault();
      return;
    }
    await refresh();
  }, [status, loadVault, refresh]);

  return useMemo(
    () => ({
      status,
      words,
      settings,
      storageKind,
      addWord,
      updateWord,
      removeWord,
      restoreWord,
      toggleFavorite,
      setPriority,
      setAudioEnabled,
      setExtensionEnabled,
      setTranslationProxyUrl,
      reload,
    }),
    [
      status,
      words,
      settings,
      storageKind,
      addWord,
      updateWord,
      removeWord,
      restoreWord,
      toggleFavorite,
      setPriority,
      setAudioEnabled,
      setExtensionEnabled,
      setTranslationProxyUrl,
      reload,
    ],
  );
}
