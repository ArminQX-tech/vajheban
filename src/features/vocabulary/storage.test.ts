import { afterEach, describe, expect, it } from "vitest";

import {
  createMemoryArea,
  createVocabularyStore,
  createWebStorageArea,
  resolveStorageArea,
  STORAGE_KEYS,
  toLocalDateString,
  type StorageArea,
  type StorageKind,
} from "./storage";
import type { Vocabulary } from "./vocabulary";

const fixedNow = () => new Date("2026-12-10T09:30:00");

function word(overrides: Partial<Vocabulary> = {}): Vocabulary {
  return {
    id: "seed-1",
    word: "Serendipity",
    pronunciation: "/ˌser.ənˈdɪp.ə.ti/",
    pos: "noun",
    translation: "اتفاق خوشایند",
    context: "Finding that bookshop was pure serendipity.",
    priority: "medium",
    date: "2026-12-06",
    favorite: true,
    ...overrides,
  };
}

async function readArea(area: StorageArea, key: string) {
  return (await area.get([key]))[key];
}

afterEach(() => {
  delete (globalThis as { chrome?: unknown }).chrome;
  window.localStorage.clear();
});

describe("vocabulary storage", () => {
  it("seeds the sample collection exactly once", async () => {
    const area = createMemoryArea();
    const store = createVocabularyStore(area, { seed: [word()], now: fixedNow });

    expect((await store.ensureSeeded()).map((entry) => entry.word)).toEqual(["Serendipity"]);
    expect(await readArea(area, STORAGE_KEYS.meta)).toMatchObject({ seeded: true });

    await store.writeWords([]);
    expect(await store.ensureSeeded()).toEqual([]);
  });

  it("keeps existing words when the seed flag is missing", async () => {
    const area = createMemoryArea({ [STORAGE_KEYS.words]: [word({ id: "kept" })] });
    const store = createVocabularyStore(area, { seed: [word({ id: "seed" })], now: fixedNow });

    const words = await store.ensureSeeded();

    expect(words.map((entry) => entry.id)).toEqual(["kept"]);
  });

  it("trims, collapses spaces, and rejects duplicates case-insensitively", async () => {
    const store = createVocabularyStore(createMemoryArea(), { seed: [], now: fixedNow });

    const first = await store.addWord({ word: "  Ubiquitous   word ", translation: "  همه‌جا  " });

    expect(first.added).toBe(true);
    if (!first.added) return;
    expect(first.word.word).toBe("Ubiquitous word");
    expect(first.word.translation).toBe("همه‌جا");
    expect(first.word.date).toBe("2026-12-10");
    expect(first.word.priority).toBe("normal");
    expect(first.word.favorite).toBe(false);

    const duplicate = await store.addWord({ word: "ubiquitous WORD" });

    expect(duplicate.added).toBe(false);
    expect((await store.readWords()).length).toBe(1);
  });

  it("throws on an empty word instead of persisting junk", async () => {
    const store = createVocabularyStore(createMemoryArea(), { seed: [], now: fixedNow });

    await expect(store.addWord({ word: "   " })).rejects.toThrow(/empty/i);
    expect(await store.readWords()).toEqual([]);
  });

  it("removes and restores a word without duplicating it", async () => {
    const area = createMemoryArea();
    const store = createVocabularyStore(area, { seed: [word()], now: fixedNow });
    await store.ensureSeeded();

    const { removed, words } = await store.removeWord("seed-1");
    expect(removed?.word).toBe("Serendipity");
    expect(words).toEqual([]);

    const restored = await store.restoreWord(removed as Vocabulary);
    expect(restored.map((entry) => entry.id)).toEqual(["seed-1"]);

    expect(await store.restoreWord(removed as Vocabulary)).toHaveLength(1);
  });

  it("persists favorites, priorities, and patches", async () => {
    const store = createVocabularyStore(createMemoryArea(), {
      seed: [word({ favorite: false, priority: "normal" })],
      now: fixedNow,
    });
    await store.ensureSeeded();

    await store.setFavorite("seed-1", true);
    await store.setPriority("seed-1", "urgent");
    const words = await store.updateWord("seed-1", { translation: "خوش‌شانسی" });

    expect(words[0]).toMatchObject({
      favorite: true,
      priority: "urgent",
      translation: "خوش‌شانسی",
    });
  });

  it("round-trips settings and falls back to defaults", async () => {
    const area = createMemoryArea();
    const store = createVocabularyStore(area, { now: fixedNow });

    expect(await store.readSettings()).toEqual({
      audioEnabled: true,
      extensionEnabled: true,
      translationApiKey: "",
      translationProxyUrl: "",
    });

    await store.writeSettings({ audioEnabled: false, extensionEnabled: false });
    expect(await store.readSettings()).toEqual({
      audioEnabled: false,
      extensionEnabled: false,
      translationApiKey: "",
      translationProxyUrl: "",
    });

    await area.set({ [STORAGE_KEYS.settings]: { audioEnabled: "yes", extensionEnabled: "no" } });
    expect(await store.readSettings()).toEqual({
      audioEnabled: true,
      extensionEnabled: true,
      translationApiKey: "",
      translationProxyUrl: "",
    });

    await area.set({ [STORAGE_KEYS.settings]: { extensionEnabled: false } });
    expect(await store.readSettings()).toEqual({
      audioEnabled: true,
      extensionEnabled: false,
      translationApiKey: "",
      translationProxyUrl: "",
    });
  });

  it("formats dates in local time", () => {
    expect(toLocalDateString(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });

  it("serializes concurrent writes without losing updates", async () => {
    const backing = createMemoryArea();
    const slowArea: StorageArea = {
      async get(keys) {
        await new Promise((resolve) => setTimeout(resolve, 5));
        return backing.get(keys);
      },
      async set(items) {
        await new Promise((resolve) => setTimeout(resolve, 5));
        return backing.set(items);
      },
    };
    const store = createVocabularyStore(slowArea, { seed: [], now: fixedNow });

    await Promise.all([
      store.addWord({ word: "Ephemeral" }),
      store.addWord({ word: "Eloquent" }),
      store.addWord({ word: "Resilience" }),
    ]);

    const words = await store.readWords();
    expect(words.map((entry) => entry.word).sort()).toEqual([
      "Eloquent",
      "Ephemeral",
      "Resilience",
    ]);
  });

  it("normalizes partial stored entries and drops unsafe sourceUrl schemes", async () => {
    const area = createMemoryArea({
      [STORAGE_KEYS.words]: [
        { id: "p-1", word: "Candor", translation: "", sourceUrl: "javascript:alert(1)" },
        { id: "bad-entry", word: 123 },
      ],
    });
    const store = createVocabularyStore(area, { seed: [], now: fixedNow });

    const words = await store.readWords();
    expect(words).toHaveLength(1);
    expect(words[0]).toMatchObject({
      id: "p-1",
      word: "Candor",
      translation: "",
      context: "",
      pos: "",
      priority: "normal",
      favorite: false,
    });
    expect(words[0]?.sourceUrl).toBeUndefined();
  });
});

describe("storage targets", () => {
  it("prefers chrome.storage.local and round-trips through it", async () => {
    const data = new Map<string, unknown>();
    const local = {
      async get(keys: string[]) {
        const out: Record<string, unknown> = {};
        for (const key of keys) if (data.has(key)) out[key] = data.get(key);
        return out;
      },
      async set(items: Record<string, unknown>) {
        for (const [key, value] of Object.entries(items)) data.set(key, value);
      },
    };
    (globalThis as { chrome?: unknown }).chrome = { storage: { local } };

    const resolved = resolveStorageArea();
    const store = createVocabularyStore(resolved.area, { seed: [word()], now: fixedNow });
    await store.ensureSeeded();

    expect(resolved.kind satisfies StorageKind).toBe("chrome");
    expect(data.get(STORAGE_KEYS.words)).toHaveLength(1);
  });

  it("falls back to localStorage in a normal browser tab", async () => {
    const resolved = resolveStorageArea();
    expect(resolved.kind).toBe("local");

    const store = createVocabularyStore(resolved.area, { seed: [], now: fixedNow });
    await store.addWord({ word: "Ephemeral" });

    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEYS.words) ?? "[]")).toHaveLength(1);
  });

  it("returns null when localStorage throws", () => {
    const original = Object.getOwnPropertyDescriptor(window, "localStorage");
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get() {
        throw new Error("blocked");
      },
    });

    try {
      expect(createWebStorageArea()).toBeNull();
    } finally {
      if (original) Object.defineProperty(window, "localStorage", original);
    }
  });
});
