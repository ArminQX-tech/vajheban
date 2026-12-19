import { describe, expect, it } from "vitest";

import { createMemoryArea, type StorageArea } from "@/features/vocabulary/storage";

import {
  createTranslationCache,
  createTranslationCacheKey,
  MAX_TRANSLATION_CONTEXT_LENGTH,
  normalizeTranslationContext,
  TRANSLATION_CACHE_STORAGE_KEY,
} from "./translation-cache";

type StoredCache = {
  version: number;
  entries: Record<string, { translation: string; createdAt: number; lastAccessedAt: number }>;
};

async function readStore(area: StorageArea): Promise<StoredCache> {
  const data = await area.get([TRANSLATION_CACHE_STORAGE_KEY]);
  return data[TRANSLATION_CACHE_STORAGE_KEY] as StoredCache;
}

describe("translation cache keys", () => {
  it("normalizes the word, context, and target language", () => {
    expect(createTranslationCacheKey("  Resilience ", "  Her resilience   helped. ", " FA ")).toBe(
      "resilience|her resilience helped.|fa",
    );
  });

  it("truncates long context to the cache-key limit", () => {
    const normalized = normalizeTranslationContext("a".repeat(MAX_TRANSLATION_CONTEXT_LENGTH + 50));
    expect(normalized).toHaveLength(MAX_TRANSLATION_CONTEXT_LENGTH);
  });
});

describe("translation cache", () => {
  it("misses, stores, and hits while refreshing lastAccessedAt", async () => {
    const area = createMemoryArea();
    let clock = 1_000;
    const cache = createTranslationCache({ area, now: () => clock });

    expect(await cache.get("resilience|her resilience helped.|fa")).toBeNull();

    await cache.set("resilience|her resilience helped.|fa", "  تاب‌آوری  ");
    clock = 2_000;
    expect(await cache.get("resilience|her resilience helped.|fa")).toBe("تاب‌آوری");

    const store = await readStore(area);
    expect(store.entries["resilience|her resilience helped.|fa"]).toMatchObject({
      translation: "تاب‌آوری",
      createdAt: 1_000,
      lastAccessedAt: 2_000,
    });

    // A fresh instance reads the persisted cache.
    const reopened = createTranslationCache({ area });
    expect(await reopened.get("resilience|her resilience helped.|fa")).toBe("تاب‌آوری");
  });

  it("evicts the least-recently-used entries when over capacity", async () => {
    const area = createMemoryArea();
    let clock = 0;
    const cache = createTranslationCache({ area, maxEntries: 2, now: () => clock });

    clock = 1;
    await cache.set("a", "A");
    clock = 2;
    await cache.set("b", "B");

    // Touch "a" so "b" becomes the least-recently-used entry.
    clock = 3;
    expect(await cache.get("a")).toBe("A");

    clock = 4;
    await cache.set("c", "C");

    const store = await readStore(area);
    expect(Object.keys(store.entries).sort()).toEqual(["a", "c"]);
    expect(await cache.get("b")).toBeNull();
  });

  it("evicts older entries and retries when storage reports a quota error", async () => {
    const base = createMemoryArea();
    let quotaFailures = 0;
    const area: StorageArea = {
      get: (keys) => base.get(keys),
      async set(items) {
        if (quotaFailures > 0) {
          quotaFailures -= 1;
          throw new Error("QUOTA_BYTES quota exceeded");
        }
        await base.set(items);
      },
    };

    let clock = 0;
    const cache = createTranslationCache({ area, maxEntries: 100, now: () => clock });
    for (const key of ["a", "b", "c", "d"]) {
      clock += 1;
      await cache.set(key, key.toUpperCase());
    }

    quotaFailures = 1;
    clock += 1;
    await cache.set("e", "E");

    const store = await readStore(area);
    expect(store.entries["e"]?.translation).toBe("E");
    // The oldest quarter (2 of 5) was dropped before the retry succeeded.
    expect(store.entries["a"]).toBeUndefined();
    expect(store.entries["b"]).toBeUndefined();
    expect(store.entries["c"]).toBeDefined();
    expect(store.entries["d"]).toBeDefined();
  });
});
