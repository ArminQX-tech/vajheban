import { afterEach, describe, expect, it, vi } from "vitest";

import {
  createMemoryArea,
  createVocabularyStore,
  STORAGE_KEYS,
  type StorageArea,
} from "@/features/vocabulary/storage";
import { needsTranslation } from "@/features/vocabulary/vocabulary";

import { MESSAGE_SAVE_SELECTION, MESSAGE_TRANSLATE_SELECTION } from "./messages";
import { CONTEXT_MENU_ID, createWorkerController } from "./worker";

function createMockAction() {
  return {
    setBadgeBackgroundColor: vi.fn(),
    setBadgeTextColor: vi.fn(),
    setBadgeText: vi.fn(),
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("extension worker controller", () => {
  it("seeds initial vault before saving a new selection with empty translation", async () => {
    vi.useFakeTimers();
    const area = createMemoryArea();
    const store = createVocabularyStore(area, {
      seed: [
        {
          id: "seed-1",
          word: "Serendipity",
          pronunciation: "",
          pos: "noun",
          translation: "اتفاق خوشایند",
          context: "Seed context.",
          priority: "medium",
          date: "2026-12-06",
          favorite: false,
        },
      ],
    });
    const action = createMockAction();
    const controller = createWorkerController({ store, action });

    const response = await controller.saveSelection({
      type: MESSAGE_SAVE_SELECTION,
      word: "  Ubiquitous ",
      context: "Technology has become ubiquitous today.",
      sourceUrl: "https://example.com/article",
    });

    expect(response.ok).toBe(true);
    if (!response.ok) return;
    expect(response.added).toBe(true);
    expect(response.word?.translation).toBe("");
    expect(needsTranslation(response.word!)).toBe(true);
    expect(response.word?.sourceUrl).toBe("https://example.com/article");
    expect(response.word?.priority).toBe("normal");

    const words = await store.readWords();
    expect(words.map((w) => w.word)).toEqual(["Ubiquitous", "Serendipity"]);
    expect(action.setBadgeBackgroundColor).toHaveBeenCalledWith({ color: "#2f6f5c" });
    expect(action.setBadgeText).toHaveBeenCalledWith({ text: "✓" });

    vi.advanceTimersByTime(1500);
    expect(action.setBadgeText).toHaveBeenLastCalledWith({ text: "" });
  });

  it("deduplicates case-insensitively and flashes duplicate badge", async () => {
    const area = createMemoryArea({ [STORAGE_KEYS.meta]: { seeded: true } });
    const store = createVocabularyStore(area, { seed: [] });
    const action = createMockAction();
    const controller = createWorkerController({ store, action });

    await controller.saveSelection({
      type: MESSAGE_SAVE_SELECTION,
      word: "Ephemeral",
      context: "Cherry blossoms are ephemeral.",
    });

    const duplicate = await controller.saveSelection({
      type: MESSAGE_SAVE_SELECTION,
      word: "ephemeral",
    });

    expect(duplicate).toMatchObject({ ok: true, added: false });
    expect(await store.readWords()).toHaveLength(1);
    expect(action.setBadgeBackgroundColor).toHaveBeenLastCalledWith({ color: "#526b62" });
  });

  it("flashes error badge and returns error response when storage fails", async () => {
    const failingArea: StorageArea = {
      async get() {
        throw new Error("storage offline");
      },
      async set() {
        throw new Error("storage offline");
      },
    };
    const store = createVocabularyStore(failingArea, { seed: [] });
    const action = createMockAction();
    const onError = vi.fn();
    const controller = createWorkerController({ store, action, onError });

    const response = await controller.saveSelection({
      type: MESSAGE_SAVE_SELECTION,
      word: "Resilience",
    });

    expect(response).toEqual({ ok: false, error: "Storage write failed." });
    expect(action.setBadgeBackgroundColor).toHaveBeenCalledWith({ color: "#b91c1c" });
    expect(action.setBadgeText).toHaveBeenCalledWith({ text: "!" });
    expect(onError).toHaveBeenCalled();
  });

  it("handles runtime messages asynchronously and ignores unrelated messages", async () => {
    const store = createVocabularyStore(
      createMemoryArea({ [STORAGE_KEYS.meta]: { seeded: true } }),
      {
        seed: [],
      },
    );
    const controller = createWorkerController({ store, action: createMockAction() });
    const sendResponse = vi.fn();

    expect(controller.handleRuntimeMessage({ type: "OTHER" }, sendResponse)).toBe(false);

    const keepOpen = controller.handleRuntimeMessage(
      {
        type: MESSAGE_SAVE_SELECTION,
        word: "Eloquent",
        context: "An eloquent answer.",
        sourceUrl: "javascript:alert(1)",
      },
      sendResponse,
    );
    expect(keepOpen).toBe(true);

    await vi.waitFor(() => {
      expect(sendResponse).toHaveBeenCalledTimes(1);
    });
    const res = sendResponse.mock.calls[0]?.[0];
    expect(res).toMatchObject({ ok: true, added: true });
    expect(res.word.sourceUrl).toBeUndefined();
  });

  it("skips translation for an already-saved word", async () => {
    const store = createVocabularyStore(
      createMemoryArea({ [STORAGE_KEYS.meta]: { seeded: true } }),
      { seed: [] },
    );
    const translator = {
      translate: vi.fn().mockResolvedValue({ translation: "واژه", provider: "mymemory" }),
    };
    const controller = createWorkerController({
      store,
      action: createMockAction(),
      translator,
    });

    await controller.saveSelection({ type: MESSAGE_SAVE_SELECTION, word: "Candor" });
    expect(translator.translate).toHaveBeenCalledTimes(1);

    const duplicate = await controller.saveSelection({
      type: MESSAGE_SAVE_SELECTION,
      word: "  candor ",
      context: "A different sentence.",
    });

    expect(duplicate).toMatchObject({ ok: true, added: false });
    expect(translator.translate).toHaveBeenCalledTimes(1);
    expect(await store.readWords()).toHaveLength(1);
  });

  it("stores the priority chosen at save time", async () => {
    const store = createVocabularyStore(
      createMemoryArea({ [STORAGE_KEYS.meta]: { seeded: true } }),
      { seed: [] },
    );
    const controller = createWorkerController({ store, action: createMockAction() });

    const response = await controller.saveSelection({
      type: MESSAGE_SAVE_SELECTION,
      word: "Candor",
      priority: "urgent",
    });

    expect(response).toMatchObject({ ok: true, added: true });
    if (!response.ok) return;
    expect(response.word?.priority).toBe("urgent");
    expect((await store.readWords())[0]?.priority).toBe("urgent");
  });

  it("stores the automatic translation returned by the translator", async () => {
    const store = createVocabularyStore(
      createMemoryArea({ [STORAGE_KEYS.meta]: { seeded: true } }),
      { seed: [] },
    );
    const translator = {
      translate: vi.fn().mockResolvedValue({ translation: "همه‌جا حاضر", provider: "mymemory" }),
    };
    const controller = createWorkerController({ store, action: createMockAction(), translator });

    const response = await controller.saveSelection({
      type: MESSAGE_SAVE_SELECTION,
      word: "Ubiquitous",
      context: "Technology is ubiquitous today.",
    });

    expect(response).toMatchObject({ ok: true, added: true });
    if (!response.ok) return;
    expect(response.word?.translation).toBe("همه‌جا حاضر");
    expect(needsTranslation(response.word!)).toBe(false);
    expect(translator.translate).toHaveBeenCalledWith({
      word: "Ubiquitous",
      context: "Technology is ubiquitous today.",
    });
  });

  it("still saves with Needs translation when no translation is available", async () => {
    const store = createVocabularyStore(
      createMemoryArea({ [STORAGE_KEYS.meta]: { seeded: true } }),
      { seed: [] },
    );
    const controller = createWorkerController({
      store,
      action: createMockAction(),
      translator: { translate: vi.fn().mockResolvedValue({ translation: null, provider: null }) },
    });

    const response = await controller.saveSelection({
      type: MESSAGE_SAVE_SELECTION,
      word: "Candor",
    });

    expect(response).toMatchObject({ ok: true, added: true });
    if (!response.ok) return;
    expect(response.word?.translation).toBe("");
    expect(needsTranslation(response.word!)).toBe(true);
    expect(await store.readWords()).toHaveLength(1);
  });

  it("stores a translation supplied by the chip without translating again", async () => {
    const store = createVocabularyStore(
      createMemoryArea({ [STORAGE_KEYS.meta]: { seeded: true } }),
      { seed: [] },
    );
    const translator = {
      translate: vi.fn().mockResolvedValue({ translation: "unused", provider: "mymemory" }),
    };
    const controller = createWorkerController({ store, action: createMockAction(), translator });

    const response = await controller.saveSelection({
      type: MESSAGE_SAVE_SELECTION,
      word: "Resilience",
      translation: "تاب‌آوری",
    });

    expect(response).toMatchObject({ ok: true, added: true });
    if (!response.ok) return;
    expect(response.word?.translation).toBe("تاب‌آوری");
    expect(translator.translate).not.toHaveBeenCalled();
  });

  it("translates a selection on request without saving it", async () => {
    const store = createVocabularyStore(
      createMemoryArea({ [STORAGE_KEYS.meta]: { seeded: true } }),
      { seed: [] },
    );
    const translator = {
      translate: vi.fn().mockResolvedValue({ translation: " تاب‌آوری ", provider: "mymemory" }),
    };
    const controller = createWorkerController({ store, action: createMockAction(), translator });

    const response = await controller.translateSelection({
      type: MESSAGE_TRANSLATE_SELECTION,
      word: "Resilience",
      context: "Her resilience helped.",
    });

    expect(response).toEqual({ ok: true, translation: "تاب‌آوری" });
    expect(translator.translate).toHaveBeenCalledWith({
      word: "Resilience",
      context: "Her resilience helped.",
    });
    expect(await store.readWords()).toHaveLength(0);
  });

  it("merges optional dictionary metadata into translate responses", async () => {
    const store = createVocabularyStore(
      createMemoryArea({ [STORAGE_KEYS.meta]: { seeded: true } }),
      { seed: [] },
    );
    const translator = {
      translate: vi.fn().mockResolvedValue({ translation: "تاب‌آوری", provider: "mymemory" }),
    };
    const dictionaryLookup = vi.fn().mockResolvedValue({
      partOfSpeech: "noun",
      pronunciation: "/rɪˈzɪliəns/",
      audioUrl: "https://example.com/resilience.mp3",
    });
    const controller = createWorkerController({
      store,
      action: createMockAction(),
      translator,
      dictionaryLookup,
    });

    const response = await controller.translateSelection({
      type: MESSAGE_TRANSLATE_SELECTION,
      word: "Resilience",
      context: "Her resilience helped.",
    });

    expect(response).toEqual({
      ok: true,
      translation: "تاب‌آوری",
      partOfSpeech: "noun",
      pronunciation: "/rɪˈzɪliəns/",
      audioUrl: "https://example.com/resilience.mp3",
    });
    expect(dictionaryLookup).toHaveBeenCalledWith("Resilience");
    expect(translator.translate).toHaveBeenCalledWith({
      word: "Resilience",
      context: "Her resilience helped.",
    });
  });

  it("skips dictionary lookup for phrases and tolerates lookup failures", async () => {
    const store = createVocabularyStore(
      createMemoryArea({ [STORAGE_KEYS.meta]: { seeded: true } }),
      { seed: [] },
    );
    const translator = {
      translate: vi.fn().mockResolvedValue({ translation: "معنی", provider: "mymemory" }),
    };
    const dictionaryLookup = vi.fn().mockRejectedValue(new Error("dictionary offline"));
    const onError = vi.fn();
    const controller = createWorkerController({
      store,
      action: createMockAction(),
      translator,
      dictionaryLookup,
      onError,
    });

    await expect(
      controller.translateSelection({
        type: MESSAGE_TRANSLATE_SELECTION,
        word: "two words",
      }),
    ).resolves.toEqual({ ok: true, translation: "معنی" });
    expect(dictionaryLookup).not.toHaveBeenCalled();

    await expect(
      controller.translateSelection({
        type: MESSAGE_TRANSLATE_SELECTION,
        word: "Candor",
      }),
    ).resolves.toEqual({ ok: true, translation: "معنی" });
    expect(dictionaryLookup).toHaveBeenCalledWith("Candor");
    expect(onError).toHaveBeenCalledWith("could not look up dictionary details", expect.any(Error));
  });

  it("reports no translation when the translator returns nothing", async () => {
    const store = createVocabularyStore(
      createMemoryArea({ [STORAGE_KEYS.meta]: { seeded: true } }),
      { seed: [] },
    );
    const controller = createWorkerController({
      store,
      action: createMockAction(),
      translator: { translate: vi.fn().mockResolvedValue({ translation: null, provider: null }) },
    });

    await expect(
      controller.translateSelection({ type: MESSAGE_TRANSLATE_SELECTION, word: "Candor" }),
    ).resolves.toEqual({ ok: true, translation: null });
    expect(await store.readWords()).toHaveLength(0);
  });

  it("handles translate runtime messages", async () => {
    const store = createVocabularyStore(
      createMemoryArea({ [STORAGE_KEYS.meta]: { seeded: true } }),
      { seed: [] },
    );
    const controller = createWorkerController({
      store,
      action: createMockAction(),
      translator: {
        translate: vi.fn().mockResolvedValue({ translation: "آرام", provider: "mymemory" }),
      },
    });
    const sendResponse = vi.fn();

    const keepOpen = controller.handleRuntimeMessage(
      { type: MESSAGE_TRANSLATE_SELECTION, word: "Calm" },
      sendResponse,
    );
    expect(keepOpen).toBe(true);

    await vi.waitFor(() => {
      expect(sendResponse).toHaveBeenCalledWith({ ok: true, translation: "آرام" });
    });
  });

  it("ignores page selection actions while the extension is turned off", async () => {
    const store = createVocabularyStore(
      createMemoryArea({
        [STORAGE_KEYS.meta]: { seeded: true },
        [STORAGE_KEYS.settings]: { audioEnabled: true, extensionEnabled: false },
      }),
      { seed: [] },
    );
    const action = createMockAction();
    const controller = createWorkerController({ store, action });

    await expect(
      controller.saveSelection({ type: MESSAGE_SAVE_SELECTION, word: "Candor" }),
    ).resolves.toEqual({ ok: false, error: "VocaVault is turned off." });
    await expect(
      controller.translateSelection({ type: MESSAGE_TRANSLATE_SELECTION, word: "Candor" }),
    ).resolves.toEqual({ ok: false, error: "VocaVault is turned off." });
    expect(await store.readWords()).toEqual([]);
    expect(action.setBadgeText).not.toHaveBeenCalled();
  });

  it("saves via context menu clicks and ignores other menu items", async () => {
    const store = createVocabularyStore(
      createMemoryArea({ [STORAGE_KEYS.meta]: { seeded: true } }),
      {
        seed: [],
      },
    );
    const action = createMockAction();
    const controller = createWorkerController({ store, action });

    expect(
      await controller.handleContextMenuClick({
        menuItemId: "other-menu",
        selectionText: "Candor",
      }),
    ).toBeNull();

    const result = await controller.handleContextMenuClick({
      menuItemId: CONTEXT_MENU_ID,
      selectionText: "Candor",
      pageUrl: "https://example.org/post",
    });

    expect(result).toMatchObject({ ok: true, added: true });
    expect(action.setBadgeText).toHaveBeenCalledWith({ text: "✓" });
  });
});
