import { sampleWords, type Priority, type Vocabulary } from "./vocabulary";

/**
 * Versioned storage keys. Bump the suffix and add a migration when a shape
 * changes — never reuse a key with a different payload.
 */
export const STORAGE_KEYS = {
  words: "vocavault.words.v1",
  settings: "vocavault.settings.v1",
  meta: "vocavault.meta.v1",
  /** Ephemeral handoff payload for the extension print tab (not vault data). */
  print: "vocavault.print.v1",
  /** Anonymous install ID for privacy-friendly usage analytics. */
  installId: "vocavault.installId.v1",
} as const;

export type Settings = {
  audioEnabled: boolean;
  /** When false the content script hides its selection chip and ignores page actions. */
  extensionEnabled: boolean;
  /**
   * User-provided BYOK API key for direct translation (highest priority).
   * Never persisted to code — stored only in chrome.storage / localStorage.
   */
  translationApiKey?: string;
  /**
   * Proxy endpoint URL for secure translation through a server-side proxy.
   * Falls back to the keyless MyMemory provider when blank.
   */
  translationProxyUrl?: string;
};

export const defaultSettings: Settings = {
  audioEnabled: true,
  extensionEnabled: true,
  translationApiKey: "",
  translationProxyUrl: "",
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

function sanitizeSourceUrl(value: unknown): string | undefined {
  if (typeof value !== "string" || !value.trim()) return undefined;
  try {
    const parsed = new URL(value);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.href;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function isPriority(value: unknown): value is Priority {
  return value === "urgent" || value === "medium" || value === "normal";
}

function normalizeStoredVocabulary(value: unknown): Vocabulary | null {
  if (typeof value !== "object" || value === null) return null;
  const candidate = value as Record<string, unknown>;
  if (
    typeof candidate["id"] !== "string" ||
    typeof candidate["word"] !== "string" ||
    typeof candidate["translation"] !== "string"
  ) {
    return null;
  }

  const sourceUrl = sanitizeSourceUrl(candidate["sourceUrl"]);

  return {
    id: candidate["id"],
    word: candidate["word"],
    pronunciation: typeof candidate["pronunciation"] === "string" ? candidate["pronunciation"] : "",
    pos: typeof candidate["pos"] === "string" ? candidate["pos"] : "",
    translation: candidate["translation"],
    context: typeof candidate["context"] === "string" ? candidate["context"] : "",
    priority: isPriority(candidate["priority"]) ? candidate["priority"] : "normal",
    date:
      typeof candidate["date"] === "string" && /^\d{4}-\d{2}-\d{2}$/.test(candidate["date"])
        ? candidate["date"]
        : toLocalDateString(new Date()),
    favorite: typeof candidate["favorite"] === "boolean" ? candidate["favorite"] : false,
    ...(sourceUrl ? { sourceUrl } : {}),
  };
}

function parseWords(value: unknown): Vocabulary[] {
  if (!Array.isArray(value)) return [];
  const out: Vocabulary[] = [];
  for (const item of value) {
    const normalized = normalizeStoredVocabulary(item);
    if (normalized) out.push(normalized);
  }
  return out;
}

export function parseSettings(value: unknown): Settings {
  if (typeof value !== "object" || value === null) return { ...defaultSettings };
  const candidate = value as Record<string, unknown>;
  return {
    audioEnabled:
      typeof candidate["audioEnabled"] === "boolean"
        ? candidate["audioEnabled"]
        : defaultSettings.audioEnabled,
    extensionEnabled:
      typeof candidate["extensionEnabled"] === "boolean"
        ? candidate["extensionEnabled"]
        : defaultSettings.extensionEnabled,
    translationApiKey:
      typeof candidate["translationApiKey"] === "string"
        ? candidate["translationApiKey"]
        : (defaultSettings.translationApiKey ?? ""),
    translationProxyUrl:
      typeof candidate["translationProxyUrl"] === "string"
        ? candidate["translationProxyUrl"]
        : (defaultSettings.translationProxyUrl ?? ""),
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
  let queue: Promise<unknown> = Promise.resolve();

  const enqueue = <T>(task: () => Promise<T>): Promise<T> => {
    const run = queue.then(task, task);
    queue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  };

  const readWordsRaw = async (): Promise<Vocabulary[]> => {
    const data = await area.get([STORAGE_KEYS.words]);
    return parseWords(data[STORAGE_KEYS.words]);
  };

  const writeWordsRaw = async (words: Vocabulary[]): Promise<void> => {
    await area.set({ [STORAGE_KEYS.words]: words });
  };

  const readWords = (): Promise<Vocabulary[]> => enqueue(readWordsRaw);

  const writeWords = (words: Vocabulary[]): Promise<void> => enqueue(() => writeWordsRaw(words));

  const readSettings = (): Promise<Settings> =>
    enqueue(async () => {
      const data = await area.get([STORAGE_KEYS.settings]);
      return parseSettings(data[STORAGE_KEYS.settings]);
    });

  const writeSettings = (settings: Settings): Promise<void> =>
    enqueue(async () => {
      await area.set({ [STORAGE_KEYS.settings]: settings });
    });

  const ensureSeeded = (): Promise<Vocabulary[]> =>
    enqueue(async () => {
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
    });

  const addWord = (input: NewWordInput): Promise<AddWordResult> =>
    enqueue(async () => {
      const word = normalizeWord(input.word);
      if (!word) throw new Error("Cannot save an empty word.");

      const words = await readWordsRaw();
      const existing = words.find((entry) => wordsMatch(entry.word, word));
      if (existing) return { added: false, existing, words };

      const sourceUrl = sanitizeSourceUrl(input.sourceUrl);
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
        ...(sourceUrl ? { sourceUrl } : {}),
      };

      const next = [entry, ...words];
      await writeWordsRaw(next);
      return { added: true, word: entry, words: next };
    });

  const updateWord = (id: string, patch: UpdateWordPatch): Promise<Vocabulary[]> =>
    enqueue(async () => {
      const words = await readWordsRaw();
      const next = words.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry));
      await writeWordsRaw(next);
      return next;
    });

  const removeWord = (id: string): Promise<{ words: Vocabulary[]; removed: Vocabulary | null }> =>
    enqueue(async () => {
      const words = await readWordsRaw();
      const removed = words.find((entry) => entry.id === id) ?? null;
      if (!removed) return { words, removed: null };

      const next = words.filter((entry) => entry.id !== id);
      await writeWordsRaw(next);
      return { words: next, removed };
    });

  const restoreWord = (word: Vocabulary): Promise<Vocabulary[]> =>
    enqueue(async () => {
      const words = await readWordsRaw();
      if (words.some((entry) => entry.id === word.id || wordsMatch(entry.word, word.word))) {
        return words;
      }

      const next = [word, ...words];
      await writeWordsRaw(next);
      return next;
    });

  const setFavorite = (id: string, favorite: boolean): Promise<Vocabulary[]> =>
    updateWord(id, { favorite });

  const setPriority = (id: string, priority: Priority): Promise<Vocabulary[]> =>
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

// ----------------------------------------------------------------------------
// Anonymous Install ID (for privacy-friendly analytics)
// ----------------------------------------------------------------------------

/**
 * Generate a random UUID v4.
 */
function generateUUID(): string {
  // Use crypto.randomUUID if available (modern browsers/workers)
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  // Fallback for older environments
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Get or create a persistent anonymous install ID.
 * This ID is generated once on first use and persisted in storage.
 * It contains no personal data — just a random UUID for counting unique installs.
 */
export async function getOrCreateInstallId(area: StorageArea): Promise<string> {
  const key = STORAGE_KEYS.installId;
  const result = await area.get([key]);
  const existing = result[key];
  if (existing && typeof existing === "string" && existing.length > 0) {
    return existing;
  }
  const newId = generateUUID();
  await area.set({ [key]: newId });
  return newId;
}
