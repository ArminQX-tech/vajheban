import { sampleWords, type Priority, type Vocabulary } from "./vocabulary";

/**
 * Versioned storage keys. Bump the suffix and add a migration when a shape
 * changes — never reuse a key with a different payload.
 */
export const STORAGE_KEYS = {
  words: "vocavault.words.v1",
  settings: "vocavault.settings.v1",
  meta: "vocavault.meta.v1",
} as const;

export type Settings = {
  audioEnabled: boolean;
};

export const defaultSettings: Settings = {
  audioEnabled: true,
};

/** Minimal async key/value area shared by chrome.storage.local and localStorage. */
export type StorageArea = {
  get(keys: readonly string[]): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
};

export type StorageKind = "chrome" | "local" | "memory";

export type ResolvedStorage = {
  area: StorageArea;
  kind: StorageKind;
};

type ChromeStorageArea = {
  get(keys: string[]): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
};

type ChromeApi = {
  storage?: {
    local?: ChromeStorageArea;
    onChanged?: {
      addListener(callback: (changes: Record<string, unknown>, areaName: string) => void): void;
      removeListener(callback: (changes: Record<string, unknown>, areaName: string) => void): void;
    };
  };
};

export function getChromeApi(): ChromeApi | undefined {
  return (globalThis as { chrome?: ChromeApi }).chrome;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** In-memory area used for tests, SSR, and browsers where storage is blocked. */
export function createMemoryArea(initial: Record<string, unknown> = {}): StorageArea {
  const data = new Map<string, unknown>(Object.entries(clone(initial)));

  return {
    async get(keys) {
      const out: Record<string, unknown> = {};
      for (const key of keys) {
        if (data.has(key)) out[key] = clone(data.get(key));
      }
      return out;
    },
    async set(items) {
      for (const [key, value] of Object.entries(items)) {
        data.set(key, clone(value));
      }
    },
  };
}

function safeParse(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return undefined;
  }
}

/** localStorage area; returns null when unavailable (SSR, private mode, quota). */
export function createWebStorageArea(): StorageArea | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    const probe = "__vocavault_probe__";
    window.localStorage.setItem(probe, "1");
    window.localStorage.removeItem(probe);
  } catch {
    return null;
  }

  const storage = window.localStorage;

  return {
    async get(keys) {
      const out: Record<string, unknown> = {};
      for (const key of keys) {
        const raw = storage.getItem(key);
        if (raw === null) continue;
        const value = safeParse(raw);
        if (value !== undefined) out[key] = value;
      }
      return out;
    },
    async set(items) {
      for (const [key, value] of Object.entries(items)) {
        storage.setItem(key, JSON.stringify(value));
      }
    },
  };
}

function wrapChromeArea(area: ChromeStorageArea): StorageArea {
  return {
    get: (keys) => area.get([...keys]),
    set: (items) => area.set(items),
  };
}

/**
 * Prefer chrome.storage.local, then localStorage, then memory. Safe to call
 * during SSR: it never touches browser APIs unless they exist.
 */
export function resolveStorageArea(): ResolvedStorage {
  const chromeArea = getChromeApi()?.storage?.local;
  if (chromeArea) {
    return { area: wrapChromeArea(chromeArea), kind: "chrome" };
  }

  const webArea = createWebStorageArea();
  if (webArea) {
    return { area: webArea, kind: "local" };
  }

  return { area: createMemoryArea(), kind: "memory" };
}

export type NewWordInput = {
  word: string;
  translation?: string;
  pronunciation?: string;
  pos?: string;
  context?: string;
  priority?: Priority;
  sourceUrl?: string;
  date?: string;
  favorite?: boolean;
};

export type AddWordResult =
  | { added: true; word: Vocabulary; words: Vocabulary[] }
  | { added: false; existing: Vocabulary; words: Vocabulary[] };

export type UpdateWordPatch = Partial<Omit<Vocabulary, "id">>;

export type SeedOptions = {
  seed?: Vocabulary[];
  now?: () => Date;
};

export function normalizeWord(word: string): string {
  return word.trim().replace(/\s+/g, " ");
}

export function wordsMatch(a: string, b: string): boolean {
  return normalizeWord(a).toLowerCase() === normalizeWord(b).toLowerCase();
}

function pad(value: number): string {
  return value.toString().padStart(2, "0");
}

export function toLocalDateString(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function createId(): string {
  const cryptoApi = (globalThis as { crypto?: Crypto }).crypto;
  if (cryptoApi?.randomUUID) return cryptoApi.randomUUID();
  return `w-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function isVocabulary(value: unknown): value is Vocabulary {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate["id"] === "string" &&
    typeof candidate["word"] === "string" &&
    typeof candidate["translation"] === "string"
  );
}

function parseWords(value: unknown): Vocabulary[] {
  return Array.isArray(value) ? value.filter(isVocabulary) : [];
}

function parseSettings(value: unknown): Settings {
  if (typeof value !== "object" || value === null) return { ...defaultSettings };
  const candidate = value as Record<string, unknown>;
  return {
    audioEnabled:
      typeof candidate["audioEnabled"] === "boolean"
        ? candidate["audioEnabled"]
        : defaultSettings.audioEnabled,
  };
}

export type VocabularyStore = ReturnType<typeof createVocabularyStore>;

/**
 * Owns the persistence contract. Every method reads the latest snapshot before
 * writing so separate contexts (popup, dashboard, worker) do not clobber each
 * other with a stale array.
 */
export function createVocabularyStore(area: StorageArea, options: SeedOptions = {}) {
  const seedWords = options.seed ?? sampleWords;
  const now = options.now ?? (() => new Date());

  const readWords = async (): Promise<Vocabulary[]> => {
    const data = await area.get([STORAGE_KEYS.words]);
    return parseWords(data[STORAGE_KEYS.words]);
  };

  const writeWords = async (words: Vocabulary[]): Promise<void> => {
    await area.set({ [STORAGE_KEYS.words]: words });
  };

  const readSettings = async (): Promise<Settings> => {
    const data = await area.get([STORAGE_KEYS.settings]);
    return parseSettings(data[STORAGE_KEYS.settings]);
  };

  const writeSettings = async (settings: Settings): Promise<void> => {
    await area.set({ [STORAGE_KEYS.settings]: settings });
  };

  const ensureSeeded = async (): Promise<Vocabulary[]> => {
    const data = await area.get([STORAGE_KEYS.words, STORAGE_KEYS.meta]);
    const words = parseWords(data[STORAGE_KEYS.words]);
    const meta = data[STORAGE_KEYS.meta] as { seeded?: unknown } | undefined;

    if (meta?.seeded === true) return words;

    const next = words.length > 0 ? words : clone(seedWords);
    await area.set({
      [STORAGE_KEYS.words]: next,
      [STORAGE_KEYS.meta]: { seeded: true, seededAt: now().toISOString() },
    });
    return next;
  };

  const addWord = async (input: NewWordInput): Promise<AddWordResult> => {
    const word = normalizeWord(input.word);
    if (!word) throw new Error("Cannot save an empty word.");

    const words = await readWords();
    const existing = words.find((entry) => wordsMatch(entry.word, word));
    if (existing) return { added: false, existing, words };

    const entry: Vocabulary = {
      id: createId(),
      word,
      pronunciation: input.pronunciation?.trim() ?? "",
      pos: input.pos?.trim() ?? "",
      translation: input.translation?.trim() ?? "",
      context: input.context?.trim() ?? "",
      priority: input.priority ?? "normal",
      date: input.date ?? toLocalDateString(now()),
      favorite: input.favorite ?? false,
      ...(input.sourceUrl ? { sourceUrl: input.sourceUrl } : {}),
    };

    const next = [entry, ...words];
    await writeWords(next);
    return { added: true, word: entry, words: next };
  };

  const updateWord = async (id: string, patch: UpdateWordPatch): Promise<Vocabulary[]> => {
    const words = await readWords();
    const next = words.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry));
    await writeWords(next);
    return next;
  };

  const removeWord = async (
    id: string,
  ): Promise<{ words: Vocabulary[]; removed: Vocabulary | null }> => {
    const words = await readWords();
    const removed = words.find((entry) => entry.id === id) ?? null;
    if (!removed) return { words, removed: null };

    const next = words.filter((entry) => entry.id !== id);
    await writeWords(next);
    return { words: next, removed };
  };

  const restoreWord = async (word: Vocabulary): Promise<Vocabulary[]> => {
    const words = await readWords();
    if (words.some((entry) => entry.id === word.id || wordsMatch(entry.word, word.word))) {
      return words;
    }

    const next = [word, ...words];
    await writeWords(next);
    return next;
  };

  const setFavorite = async (id: string, favorite: boolean): Promise<Vocabulary[]> =>
    updateWord(id, { favorite });

  const setPriority = async (id: string, priority: Priority): Promise<Vocabulary[]> =>
    updateWord(id, { priority });

  return {
    readWords,
    writeWords,
    readSettings,
    writeSettings,
    ensureSeeded,
    addWord,
    updateWord,
    removeWord,
    restoreWord,
    setFavorite,
    setPriority,
  };
}
