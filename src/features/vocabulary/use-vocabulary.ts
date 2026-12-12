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
  reload: () => Promise<void>;
};

/**
 * Loads the vocabulary from the best available storage area and keeps it in
 * sync across extension contexts. Safe under SSR: storage is only touched
 * inside effects, so the first client render matches the server.
 */
export function useVocabulary(): VocabularyVault {
  const [resolved] = useState(resolveStorageArea);
  const store = useMemo(() => createVocabularyStore(resolved.area), [resolved.area]);

  const [status, setStatus] = useState<VaultStatus>("loading");
  const [words, setWords] = useState<Vocabulary[]>([]);
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const wordsRef = useRef<Vocabulary[]>([]);

  const setAllWords = useCallback((next: Vocabulary[]) => {
    wordsRef.current = next;
    setWords(next);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const [nextWords, nextSettings] = await Promise.all([
        store.readWords(),
        store.readSettings(),
      ]);
      setAllWords(nextWords);
      setSettings(nextSettings);
    } catch (error) {
      console.error("[vocavault] could not refresh storage", error);
    }
  }, [store, setAllWords]);

  const reportError = useCallback(
    (error: unknown) => {
      console.error("[vocavault] storage write failed", error);
      toast.error("Could not save to your vault.");
      void refresh();
    },
    [refresh],
  );

  useEffect(() => {
    let active = true;

    const load = async () => {
      try {
        const seeded = await store.ensureSeeded();
        const loadedSettings = await store.readSettings();
        if (!active) return;
        setAllWords(seeded);
        setSettings(loadedSettings);
        setStatus("ready");
      } catch (error) {
        console.error("[vocavault] could not load storage", error);
        if (!active) return;
        setAllWords([]);
        setStatus("error");
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, [store, setAllWords]);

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
        const result = await store.addWord(input);
        setAllWords(result.words);
        return result.added
          ? { added: true, word: result.word }
          : { added: false, existing: result.existing };
      } catch (error) {
        reportError(error);
        return { added: false };
      }
    },
    [store, setAllWords, reportError],
  );

  const updateWord = useCallback(
    async (id: string, patch: UpdateWordPatch) => {
      try {
        setAllWords(await store.updateWord(id, patch));
      } catch (error) {
        reportError(error);
      }
    },
    [store, setAllWords, reportError],
  );

  const removeWord = useCallback(
    async (id: string): Promise<Vocabulary | null> => {
      try {
        const result = await store.removeWord(id);
        setAllWords(result.words);
        return result.removed;
      } catch (error) {
        reportError(error);
        return null;
      }
    },
    [store, setAllWords, reportError],
  );

  const restoreWord = useCallback(
    async (word: Vocabulary) => {
      try {
        setAllWords(await store.restoreWord(word));
      } catch (error) {
        reportError(error);
      }
    },
    [store, setAllWords, reportError],
  );

  const toggleFavorite = useCallback(
    async (id: string) => {
      const current = wordsRef.current.find((entry) => entry.id === id);
      if (!current) return;

      const nextFavorite = !current.favorite;
      setAllWords(
        wordsRef.current.map((entry) =>
          entry.id === id ? { ...entry, favorite: nextFavorite } : entry,
        ),
      );

      try {
        await store.setFavorite(id, nextFavorite);
      } catch (error) {
        reportError(error);
      }
    },
    [store, setAllWords, reportError],
  );

  const setPriority = useCallback(
    async (id: string, priority: Priority) => {
      try {
        setAllWords(await store.setPriority(id, priority));
      } catch (error) {
        reportError(error);
      }
    },
    [store, setAllWords, reportError],
  );

  const setAudioEnabled = useCallback(
    async (enabled: boolean) => {
      setSettings((current) => ({ ...current, audioEnabled: enabled }));
      try {
        const current = await store.readSettings();
        await store.writeSettings({ ...current, audioEnabled: enabled });
      } catch (error) {
        setSettings((current) => ({ ...current, audioEnabled: !enabled }));
        reportError(error);
      }
    },
    [store, reportError],
  );

  return useMemo(
    () => ({
      status,
      words,
      settings,
      storageKind: resolved.kind,
      addWord,
      updateWord,
      removeWord,
      restoreWord,
      toggleFavorite,
      setPriority,
      setAudioEnabled,
      reload: refresh,
    }),
    [
      status,
      words,
      settings,
      resolved.kind,
      addWord,
      updateWord,
      removeWord,
      restoreWord,
      toggleFavorite,
      setPriority,
      setAudioEnabled,
      refresh,
    ],
  );
}
