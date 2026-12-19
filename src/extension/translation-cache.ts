import { normalizeWord, type StorageArea } from "@/features/vocabulary/storage";

/**
 * Translation cache stored separately from the saved words in
 * `chrome.storage.local`. Entries are keyed by normalized word + short context
 * + target language and evicted least-recently-used first.
 */
export const TRANSLATION_CACHE_STORAGE_KEY = "translation_cache";
export const MAX_TRANSLATION_CACHE_ENTRIES = 3000;
export const MAX_TRANSLATION_CONTEXT_LENGTH = 200;

export type TranslationCacheEntry = {
  translation: string;
  createdAt: number;
  lastAccessedAt: number;
};

type TranslationCacheStore = {
  version: 1;
  entries: Record<string, TranslationCacheEntry>;
};

export type TranslationCache = {
  get(key: string): Promise<string | null>;
  set(key: string, translation: string): Promise<void>;
  size(): Promise<number>;
  clear(): Promise<void>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** Context is only a disambiguator, so keep the key short and stable. */
export function normalizeTranslationContext(context: string | undefined): string {
  if (!context) return "";
  return context.trim().replace(/\s+/g, " ").toLowerCase().slice(0, MAX_TRANSLATION_CONTEXT_LENGTH);
}

export function createTranslationCacheKey(
  word: string,
  context: string | undefined,
  targetLanguage: string,
): string {
  return [
    normalizeWord(word).toLowerCase(),
    normalizeTranslationContext(context),
    targetLanguage.trim().toLowerCase(),
  ].join("|");
}

function emptyStore(): TranslationCacheStore {
  return { version: 1, entries: {} };
}

function parseStore(value: unknown): TranslationCacheStore {
  if (!isRecord(value) || value["version"] !== 1 || !isRecord(value["entries"])) {
    return emptyStore();
  }

  const entries: Record<string, TranslationCacheEntry> = {};
  for (const [key, candidate] of Object.entries(value["entries"])) {
    if (!isRecord(candidate)) continue;
    const translation = candidate["translation"];
    if (typeof translation !== "string" || !translation.trim()) continue;

    const lastAccessedAt =
      typeof candidate["lastAccessedAt"] === "number" ? candidate["lastAccessedAt"] : 0;
    const createdAt =
      typeof candidate["createdAt"] === "number" ? candidate["createdAt"] : lastAccessedAt;

    entries[key] = { translation, createdAt, lastAccessedAt };
  }

  return { version: 1, entries };
}

function isQuotaError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /quota|quota_bytes|exceeded/i.test(message);
}

/**
 * Best-effort cache: every operation is serialized, and storage failures never
 * break the save flow. Quota errors shrink the cache and retry the write.
 */
export function createTranslationCache(options: {
  area: StorageArea;
  now?: () => number;
  maxEntries?: number;
}): TranslationCache {
  const { area } = options;
  const now = options.now ?? (() => Date.now());
  const maxEntries = Math.max(1, options.maxEntries ?? MAX_TRANSLATION_CACHE_ENTRIES);

  let queue: Promise<unknown> = Promise.resolve();
  const enqueue = <T>(task: () => Promise<T>): Promise<T> => {
    const run = queue.then(task, task);
    queue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  };

  const read = async (): Promise<TranslationCacheStore> => {
    try {
      const data = await area.get([TRANSLATION_CACHE_STORAGE_KEY]);
      return parseStore(data[TRANSLATION_CACHE_STORAGE_KEY]);
    } catch {
      return emptyStore();
    }
  };

  const evictOldest = (store: TranslationCacheStore, count: number): number => {
    const entries = Object.entries(store.entries);
    if (!entries.length || count <= 0) return 0;

    entries.sort((a, b) => a[1].lastAccessedAt - b[1].lastAccessedAt);
    let removed = 0;
    for (const [key] of entries) {
      if (removed >= count) break;
      delete store.entries[key];
      removed += 1;
    }
    return removed;
  };

  const persist = async (store: TranslationCacheStore): Promise<void> => {
    for (let attempt = 0; attempt < 4; attempt += 1) {
      try {
        await area.set({ [TRANSLATION_CACHE_STORAGE_KEY]: store });
        return;
      } catch (error) {
        if (!isQuotaError(error)) return;
        // Drop the oldest quarter and try again with a smaller payload.
        const removed = evictOldest(
          store,
          Math.max(1, Math.ceil(Object.keys(store.entries).length / 4)),
        );
        if (!removed) return;
      }
    }
  };

  const get = (key: string): Promise<string | null> =>
    enqueue(async () => {
      const store = await read();
      const entry = store.entries[key];
      if (!entry) return null;
      entry.lastAccessedAt = now();
      await persist(store);
      return entry.translation;
    });

  const set = (key: string, translation: string): Promise<void> =>
    enqueue(async () => {
      const value = translation.trim();
      if (!value) return;

      const store = await read();
      const timestamp = now();
      const existing = store.entries[key];
      store.entries[key] = {
        translation: value,
        createdAt: existing?.createdAt ?? timestamp,
        lastAccessedAt: timestamp,
      };

      const overflow = Object.keys(store.entries).length - maxEntries;
      if (overflow > 0) evictOldest(store, overflow);

      await persist(store);
    });

  const size = (): Promise<number> =>
    enqueue(async () => Object.keys((await read()).entries).length);

  const clear = (): Promise<void> =>
    enqueue(async () => {
      try {
        await area.set({ [TRANSLATION_CACHE_STORAGE_KEY]: emptyStore() });
      } catch {
        // Cache cleanup is best effort.
      }
    });

  return { get, set, size, clear };
}
