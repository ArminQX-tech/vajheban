import { afterEach, describe, expect, it, vi } from "vitest";

import type { TranslateSelectionResponse } from "./messages";
import { computeChipPosition, mountSelectionChip } from "./selection-chip";

function mockRect(left: number, top: number, width = 80, height = 20): DOMRect {
  return {
    left,
    top,
    right: left + width,
    bottom: top + height,
    width,
    height,
    x: left,
    y: top,
    toJSON: () => ({}),
  } as DOMRect;
}

function mountWithShadow(options: Parameters<typeof mountSelectionChip>[0]) {
  let capturedShadow: ShadowRoot | null = null;
  const origAttachShadow = Element.prototype.attachShadow;
  const spy = vi.spyOn(Element.prototype, "attachShadow").mockImplementation(function (
    this: Element,
    init: ShadowRootInit,
  ) {
    const root = origAttachShadow.call(this, init);
    capturedShadow = root;
    return root;
  });
  const controller = mountSelectionChip(options);
  spy.mockRestore();
  const shadow = capturedShadow as ShadowRoot | null;
  if (!shadow) throw new Error("selection chip shadow root was not attached");
  return { controller, shadow };
}

function selectWord(word: string): void {
  document.body.insertAdjacentHTML(
    "afterbegin",
    `<p>Her <span id="w">${word}</span> inspired everyone.</p>`,
  );
  const target = document.getElementById("w")!;
  const range = document.createRange();
  range.selectNodeContents(target);
  range.getBoundingClientRect = () => mockRect(150, 120);
  const selection = window.getSelection()!;
  selection.removeAllRanges();
  selection.addRange(range);
}

function installSpeechSynthesis() {
  const speak = vi.fn();
  const cancel = vi.fn();
  class MockUtterance {
    text: string;
    lang = "";
    constructor(text: string) {
      this.text = text;
    }
  }
  Object.defineProperty(window, "speechSynthesis", {
    configurable: true,
    writable: true,
    value: { speak, cancel },
  });
  Object.defineProperty(window, "SpeechSynthesisUtterance", {
    configurable: true,
    writable: true,
    value: MockUtterance,
  });
  return { speak, cancel };
}

describe("computeChipPosition", () => {
  it("places chip above selection and clamps within viewport", () => {
    expect(
      computeChipPosition(
        mockRect(200, 120),
        { width: 180, height: 32 },
        { width: 1000, height: 700 },
      ),
    ).toEqual({ left: 150, top: 78 });

    // Near top edge: flips below selection
    expect(
      computeChipPosition(
        mockRect(10, 12),
        { width: 180, height: 32 },
        { width: 1000, height: 700 },
      ),
    ).toEqual({ left: 8, top: 42 });
  });
});

describe("selection chip (closed Shadow DOM)", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      writable: true,
      value: undefined,
    });
    Object.defineProperty(window, "SpeechSynthesisUtterance", {
      configurable: true,
      writable: true,
      value: undefined,
    });
    document.body.innerHTML = "";
    window.getSelection()?.removeAllRanges();
  });

  it("mounts inside a closed Shadow DOM and saves selection with context", async () => {
    let capturedShadow: ShadowRoot | null = null;
    const origAttachShadow = Element.prototype.attachShadow;
    const spy = vi.spyOn(Element.prototype, "attachShadow").mockImplementation(function (
      this: Element,
      init: ShadowRootInit,
    ) {
      const root = origAttachShadow.call(this, init);
      capturedShadow = root;
      return root;
    });

    const onSave = vi.fn().mockResolvedValue({ ok: true, added: true });
    const controller = mountSelectionChip({ onSave });
    spy.mockRestore();

    const host = document.getElementById("vocavault-selection-host")!;
    expect(host).toBeInTheDocument();
    // Closed shadow root must not be exposed via host.shadowRoot
    expect(host.shadowRoot).toBeNull();
    expect(capturedShadow).not.toBeNull();

    document.body.insertAdjacentHTML(
      "afterbegin",
      `<p id="para">Intro sentence. Her <span id="target">resilience</span> inspired everyone. Next.</p>`,
    );
    const target = document.getElementById("target")!;
    const range = document.createRange();
    range.selectNodeContents(target);
    range.getBoundingClientRect = () => mockRect(150, 120);

    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);

    controller.syncFromSelection();

    const chip = capturedShadow!.querySelector(".vv-chip") as HTMLElement;
    const saveBtn = capturedShadow!.querySelector(".vv-save") as HTMLButtonElement;
    const wordEl = capturedShadow!.querySelector(".vv-word") as HTMLElement;

    expect(chip.dataset["visible"]).toBe("true");
    expect(wordEl.textContent).toBe("resilience");

    saveBtn.click();

    await vi.waitFor(() => {
      expect(onSave).toHaveBeenCalledWith({
        word: "resilience",
        context: "Her resilience inspired everyone.",
        sourceUrl: window.location.href,
        priority: "normal",
      });
    });

    await vi.waitFor(() => {
      expect(chip.dataset["status"]).toBe("saved");
      expect(saveBtn.textContent).toBe("Saved");
    });

    controller.destroy();
  });

  it("shows duplicate and error feedback, and dismisses on Escape", async () => {
    let capturedShadow: ShadowRoot | null = null;
    const origAttachShadow = Element.prototype.attachShadow;
    const spy = vi.spyOn(Element.prototype, "attachShadow").mockImplementation(function (
      this: Element,
      init: ShadowRootInit,
    ) {
      const root = origAttachShadow.call(this, init);
      capturedShadow = root;
      return root;
    });

    const onSave = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, added: false })
      .mockResolvedValueOnce({ ok: false, error: "Storage write failed." });

    const controller = mountSelectionChip({ onSave });
    spy.mockRestore();

    document.body.insertAdjacentHTML(
      "afterbegin",
      `<p>A <span id="w">serendipity</span> test.</p>`,
    );
    const target = document.getElementById("w")!;
    const range = document.createRange();
    range.selectNodeContents(target);
    range.getBoundingClientRect = () => mockRect(150, 120);

    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);

    controller.syncFromSelection();

    const chip = capturedShadow!.querySelector(".vv-chip") as HTMLElement;
    const saveBtn = capturedShadow!.querySelector(".vv-save") as HTMLButtonElement;

    saveBtn.click();
    await vi.waitFor(() => {
      expect(chip.dataset["status"]).toBe("duplicate");
      expect(saveBtn.textContent).toBe("Already saved");
    });

    // Dismiss the duplicate feedback, then retry the same selection.
    controller.hide();
    controller.syncFromSelection();
    saveBtn.click();
    await vi.waitFor(() => {
      expect(chip.dataset["status"]).toBe("error");
      expect(saveBtn.textContent).toBe("Storage write failed.");
    });

    document.dispatchEvent(new KeyboardEvent("keyup", { key: "Escape" }));
    expect(chip.dataset["visible"]).toBe("false");

    controller.destroy();
  });

  it("defaults to normal priority and sends the chosen priority", async () => {
    let capturedShadow: ShadowRoot | null = null;
    const origAttachShadow = Element.prototype.attachShadow;
    const spy = vi.spyOn(Element.prototype, "attachShadow").mockImplementation(function (
      this: Element,
      init: ShadowRootInit,
    ) {
      const root = origAttachShadow.call(this, init);
      capturedShadow = root;
      return root;
    });

    const onSave = vi.fn().mockResolvedValue({ ok: true, added: true });
    const controller = mountSelectionChip({ onSave });
    spy.mockRestore();

    document.body.insertAdjacentHTML(
      "afterbegin",
      `<p>Learning <span id="w">ubiquitous</span> words.</p>`,
    );
    const target = document.getElementById("w")!;
    const range = document.createRange();
    range.selectNodeContents(target);
    range.getBoundingClientRect = () => mockRect(150, 120);

    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);

    controller.syncFromSelection();

    const shadow = capturedShadow!;
    const saveBtn = shadow.querySelector(".vv-save") as HTMLButtonElement;
    const priorityButton = (value: string) =>
      shadow.querySelector(`[data-priority="${value}"]`) as HTMLButtonElement;

    expect(priorityButton("urgent").textContent).toContain("حیاتی");
    expect(priorityButton("medium").textContent).toContain("متوسط");
    expect(priorityButton("normal").textContent).toContain("عادی");
    expect(priorityButton("normal").getAttribute("aria-pressed")).toBe("true");

    // Simulate a real mouse click (mousedown → mouseup → click) and give any
    // deferred selection sync a chance to run, since that was what reset the
    // picker back to "normal" after a priority click.
    const realClick = async (element: HTMLElement) => {
      element.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, composed: true }));
      element.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, composed: true }));
      element.click();
      await new Promise((resolve) => setTimeout(resolve, 10));
    };

    // Unchanged selection saves with the normal default.
    await realClick(saveBtn);
    await vi.waitFor(() => {
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({ word: "ubiquitous", priority: "normal" }),
      );
    });

    controller.hide();
    controller.syncFromSelection();
    expect(priorityButton("normal").getAttribute("aria-pressed")).toBe("true");

    // حیاتی
    await realClick(priorityButton("urgent"));
    expect(priorityButton("urgent").getAttribute("aria-pressed")).toBe("true");
    expect(priorityButton("medium").getAttribute("aria-pressed")).toBe("false");
    expect(priorityButton("normal").getAttribute("aria-pressed")).toBe("false");

    await realClick(saveBtn);
    await vi.waitFor(() => {
      expect(onSave).toHaveBeenLastCalledWith(
        expect.objectContaining({ word: "ubiquitous", priority: "urgent" }),
      );
    });

    controller.hide();
    controller.syncFromSelection();
    expect(priorityButton("normal").getAttribute("aria-pressed")).toBe("true");

    // متوسط
    await realClick(priorityButton("medium"));
    expect(priorityButton("medium").getAttribute("aria-pressed")).toBe("true");
    expect(priorityButton("urgent").getAttribute("aria-pressed")).toBe("false");
    expect(priorityButton("normal").getAttribute("aria-pressed")).toBe("false");

    await realClick(saveBtn);
    await vi.waitFor(() => {
      expect(onSave).toHaveBeenLastCalledWith(
        expect.objectContaining({ word: "ubiquitous", priority: "medium" }),
      );
    });

    controller.destroy();
  });

  it("shows the action UI on selection without auto-translating or saving", () => {
    const onTranslate = vi.fn();
    const onSave = vi.fn();
    const copyText = vi.fn();
    const { controller, shadow } = mountWithShadow({ onSave, onTranslate, copyText });

    selectWord("resilience");
    controller.syncFromSelection();

    const chip = shadow.querySelector(".vv-chip") as HTMLElement;
    expect(chip.dataset["visible"]).toBe("true");
    expect(chip.dataset["mode"]).toBe("chip");
    expect(shadow.querySelector(".vv-translate")?.textContent).toBe("Translate");
    expect(shadow.querySelector(".vv-save")?.textContent).toBe("Save");
    expect(shadow.querySelector(".vv-copy")?.textContent).toBe("Copy");
    expect(chip.dataset["translate"]).toBe("idle");

    expect(onTranslate).not.toHaveBeenCalled();
    expect(onSave).not.toHaveBeenCalled();
    expect(copyText).not.toHaveBeenCalled();

    controller.destroy();
  });

  it("translates inline without saving and reuses it on Save", async () => {
    const onTranslate = vi.fn().mockResolvedValue({ ok: true, translation: "تاب‌آوری" });
    const onSave = vi.fn().mockResolvedValue({ ok: true, added: true });
    const copyText = vi.fn();
    const { controller, shadow } = mountWithShadow({ onSave, onTranslate, copyText });

    selectWord("resilience");
    controller.syncFromSelection();

    const chip = shadow.querySelector(".vv-chip") as HTMLElement;
    const translateBtn = shadow.querySelector(".vv-translate") as HTMLButtonElement;
    const saveBtn = shadow.querySelector(".vv-save") as HTMLButtonElement;
    const result = shadow.querySelector(".vv-result") as HTMLElement;

    translateBtn.click();

    await vi.waitFor(() => {
      expect(chip.dataset["translate"]).toBe("ready");
      expect(result.dataset["visible"]).toBe("true");
      expect(result.textContent).toBe("تاب‌آوری");
    });
    expect(onTranslate).toHaveBeenCalledTimes(1);
    expect(onTranslate).toHaveBeenCalledWith({
      word: "resilience",
      context: "Her resilience inspired everyone.",
      sourceUrl: window.location.href,
    });
    expect(onSave).not.toHaveBeenCalled();

    saveBtn.click();

    await vi.waitFor(() => {
      expect(onSave).toHaveBeenCalledWith({
        word: "resilience",
        context: "Her resilience inspired everyone.",
        sourceUrl: window.location.href,
        priority: "normal",
        translation: "تاب‌آوری",
      });
      expect(chip.dataset["status"]).toBe("saved");
    });
    // Save reuses the fetched translation instead of translating again.
    expect(onTranslate).toHaveBeenCalledTimes(1);
    expect(copyText).not.toHaveBeenCalled();

    controller.destroy();
  });

  it("saves without translating when Translate was never clicked", async () => {
    const onTranslate = vi.fn();
    const onSave = vi.fn().mockResolvedValue({ ok: true, added: true });
    const { controller, shadow } = mountWithShadow({ onSave, onTranslate });

    selectWord("resilience");
    controller.syncFromSelection();

    const saveBtn = shadow.querySelector(".vv-save") as HTMLButtonElement;
    saveBtn.click();

    await vi.waitFor(() => {
      expect(onSave).toHaveBeenCalledTimes(1);
    });
    expect(onSave.mock.calls[0]?.[0]).not.toHaveProperty("translation");
    expect(onTranslate).not.toHaveBeenCalled();

    controller.destroy();
  });

  it("waits for an in-flight translation before saving", async () => {
    let resolveTranslate: ((response: TranslateSelectionResponse) => void) | undefined;
    const onTranslate = vi.fn(
      () =>
        new Promise<TranslateSelectionResponse>((resolve) => {
          resolveTranslate = resolve;
        }),
    );
    const onSave = vi.fn().mockResolvedValue({ ok: true, added: true });
    const { controller, shadow } = mountWithShadow({ onSave, onTranslate });

    selectWord("resilience");
    controller.syncFromSelection();

    const translateBtn = shadow.querySelector(".vv-translate") as HTMLButtonElement;
    const saveBtn = shadow.querySelector(".vv-save") as HTMLButtonElement;

    translateBtn.click();
    saveBtn.click();

    expect(onSave).not.toHaveBeenCalled();
    resolveTranslate?.({ ok: true, translation: "تاب‌آوری" });

    await vi.waitFor(() => {
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({ word: "resilience", translation: "تاب‌آوری" }),
      );
    });
    expect(onTranslate).toHaveBeenCalledTimes(1);

    controller.destroy();
  });

  it("shows unavailable feedback and still allows saving via the worker", async () => {
    const onTranslate = vi.fn().mockResolvedValue({ ok: true, translation: null });
    const onSave = vi.fn().mockResolvedValue({ ok: true, added: true });
    const { controller, shadow } = mountWithShadow({ onSave, onTranslate });

    selectWord("resilience");
    controller.syncFromSelection();

    const chip = shadow.querySelector(".vv-chip") as HTMLElement;
    const translateBtn = shadow.querySelector(".vv-translate") as HTMLButtonElement;
    const saveBtn = shadow.querySelector(".vv-save") as HTMLButtonElement;
    const result = shadow.querySelector(".vv-result") as HTMLElement;

    translateBtn.click();
    await vi.waitFor(() => {
      expect(chip.dataset["translate"]).toBe("unavailable");
      expect(chip.dataset["mode"]).toBe("dictionary");
      expect(result.textContent).toBe("No translation available");
    });
    expect(onTranslate).toHaveBeenCalledTimes(1);

    saveBtn.click();
    await vi.waitFor(() => {
      expect(onSave).toHaveBeenCalledTimes(1);
    });
    // The worker still runs its own translation/Needs translation path.
    expect(onSave.mock.calls[0]?.[0]).not.toHaveProperty("translation");
    expect(onTranslate).toHaveBeenCalledTimes(1);

    controller.destroy();
  });

  it("copies the selected text with brief Copied feedback and no side effects", async () => {
    vi.useFakeTimers();
    const copyText = vi.fn().mockResolvedValue(true);
    const onTranslate = vi.fn();
    const onSave = vi.fn();
    const { controller, shadow } = mountWithShadow({ onSave, onTranslate, copyText });

    selectWord("resilience");
    controller.syncFromSelection();

    const chip = shadow.querySelector(".vv-chip") as HTMLElement;
    const copyBtn = shadow.querySelector(".vv-copy") as HTMLButtonElement;

    copyBtn.click();
    await vi.advanceTimersByTimeAsync(0);

    expect(copyText).toHaveBeenCalledWith("resilience");
    expect(copyBtn.textContent).toBe("Copied");
    expect(chip.dataset["copied"]).toBe("true");
    expect(onTranslate).not.toHaveBeenCalled();
    expect(onSave).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1300);
    expect(copyBtn.textContent).toBe("Copy");
    expect(chip.dataset["copied"]).toBe("false");

    controller.destroy();
  });

  it("shows a brief failure label when copying fails", async () => {
    vi.useFakeTimers();
    const copyText = vi.fn().mockResolvedValue(false);
    const { controller, shadow } = mountWithShadow({
      onSave: vi.fn(),
      onTranslate: vi.fn(),
      copyText,
    });

    selectWord("resilience");
    controller.syncFromSelection();

    const copyBtn = shadow.querySelector(".vv-copy") as HTMLButtonElement;
    copyBtn.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(copyBtn.textContent).toBe("Copy failed");

    await vi.advanceTimersByTimeAsync(1800);
    expect(copyBtn.textContent).toBe("Copy");

    controller.destroy();
  });

  it("dismisses on outside click and when the selection is cleared", () => {
    const { controller, shadow } = mountWithShadow({
      onSave: vi.fn(),
      onTranslate: vi.fn(),
    });

    selectWord("resilience");
    controller.syncFromSelection();

    const chip = shadow.querySelector(".vv-chip") as HTMLElement;
    expect(chip.dataset["visible"]).toBe("true");

    // Clicking anywhere on the page dismisses the chip.
    const paragraph = document.querySelector("p")!;
    paragraph.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    expect(chip.dataset["visible"]).toBe("false");

    controller.syncFromSelection();
    expect(chip.dataset["visible"]).toBe("true");

    // Clearing the selection dismisses the chip.
    window.getSelection()?.removeAllRanges();
    document.dispatchEvent(new Event("selectionchange"));
    expect(chip.dataset["visible"]).toBe("false");

    controller.destroy();
  });

  it("opens a dictionary card after Translate with metadata, context, highlight, and closes cleanly", async () => {
    const play = vi.fn().mockResolvedValue(undefined);
    const pause = vi.fn();
    const createdSrc: string[] = [];
    class MockAudio {
      constructor(src: string) {
        createdSrc.push(src);
      }
      play = play;
      pause = pause;
    }
    vi.stubGlobal("Audio", MockAudio);

    const onTranslate = vi.fn().mockResolvedValue({
      ok: true,
      translation: "تاب‌آوری",
      partOfSpeech: "noun",
      pronunciation: "/rɪˈzɪliəns/",
      audioUrl: "https://example.com/audio/resilience.mp3",
    });
    const onSave = vi.fn().mockResolvedValue({ ok: true, added: true });
    const { controller, shadow } = mountWithShadow({ onSave, onTranslate });

    selectWord("resilience");
    controller.syncFromSelection();

    const chip = shadow.querySelector(".vv-chip") as HTMLElement;
    const translateBtn = shadow.querySelector(".vv-translate") as HTMLButtonElement;
    translateBtn.click();

    await vi.waitFor(() => {
      expect(chip.dataset["translate"]).toBe("ready");
    });

    expect(chip.dataset["mode"]).toBe("dictionary");
    expect(shadow.querySelector(".vv-word")?.textContent).toBe("resilience");

    const pos = shadow.querySelector(".vv-pos") as HTMLElement;
    expect(pos.textContent).toBe("noun");
    expect(pos.dataset["visible"]).toBe("true");

    const pronunciation = shadow.querySelector(".vv-pronunciation") as HTMLElement;
    expect(pronunciation.textContent).toBe("/rɪˈzɪliəns/");
    expect(shadow.querySelector(".vv-pronunciation-row")?.getAttribute("data-visible")).toBe(
      "true",
    );

    const translation = shadow.querySelector(".vv-result") as HTMLElement;
    expect(translation.textContent).toBe("تاب‌آوری");
    expect(translation.dir).toBe("auto");
    expect(translation.lang).toBe("fa");

    const contextBlock = shadow.querySelector(".vv-context-block") as HTMLElement;
    expect(contextBlock.dataset["visible"]).toBe("true");
    expect(shadow.querySelector(".vv-context")?.textContent).toBe(
      "Her resilience inspired everyone.",
    );

    const audioBtn = shadow.querySelector(".vv-audio") as HTMLButtonElement;
    expect(audioBtn).not.toBeNull();
    expect(audioBtn.getAttribute("aria-label")).toBe("Play pronunciation");
    audioBtn.click();
    expect(createdSrc).toEqual(["https://example.com/audio/resilience.mp3"]);
    expect(play).toHaveBeenCalledTimes(1);

    expect(shadow.querySelector(".vv-priority[data-priority='urgent']")?.textContent).toContain(
      "حیاتی",
    );
    expect(shadow.querySelector(".vv-priority[data-priority='medium']")?.textContent).toContain(
      "متوسط",
    );
    expect(shadow.querySelector(".vv-priority[data-priority='normal']")?.textContent).toContain(
      "عادی",
    );
    expect(shadow.querySelector(".vv-save")?.textContent).toBe("Save");
    expect(shadow.querySelector(".vv-close")?.getAttribute("aria-label")).toBe("Close");

    const highlightLayer = shadow.querySelector(".vv-highlight-layer") as HTMLElement;
    expect(highlightLayer.dataset["visible"]).toBe("true");
    expect(shadow.querySelectorAll(".vv-highlight").length).toBeGreaterThan(0);

    (shadow.querySelector(".vv-close") as HTMLButtonElement).click();
    expect(chip.dataset["visible"]).toBe("false");
    expect(chip.dataset["mode"]).toBe("chip");
    expect(highlightLayer.dataset["visible"]).toBe("false");
    expect(shadow.querySelectorAll(".vv-highlight")).toHaveLength(0);
    expect(pause).toHaveBeenCalled();

    // Reopen and close the card with Escape; highlight must be cleaned up too.
    controller.syncFromSelection();
    translateBtn.click();
    await vi.waitFor(() => {
      expect(chip.dataset["mode"]).toBe("dictionary");
      expect(chip.dataset["translate"]).toBe("ready");
    });
    expect(highlightLayer.dataset["visible"]).toBe("true");
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(chip.dataset["visible"]).toBe("false");
    expect(chip.dataset["mode"]).toBe("chip");
    expect(highlightLayer.dataset["visible"]).toBe("false");
    expect(shadow.querySelectorAll(".vv-highlight")).toHaveLength(0);

    controller.destroy();
  });

  it("omits POS, pronunciation, and audio cleanly when the API has no metadata", async () => {
    const onTranslate = vi.fn().mockResolvedValue({ ok: true, translation: "تاب‌آوری" });
    const { controller, shadow } = mountWithShadow({
      onSave: vi.fn().mockResolvedValue({ ok: true, added: true }),
      onTranslate,
    });

    selectWord("resilience");
    controller.syncFromSelection();
    (shadow.querySelector(".vv-translate") as HTMLButtonElement).click();

    await vi.waitFor(() => {
      expect(shadow.querySelector(".vv-chip")?.getAttribute("data-translate")).toBe("ready");
    });

    const chip = shadow.querySelector(".vv-chip") as HTMLElement;
    expect(chip.dataset["mode"]).toBe("dictionary");
    const pos = shadow.querySelector(".vv-pos") as HTMLElement;
    expect(pos.dataset["visible"]).toBe("false");
    expect(pos.textContent).toBe("");
    expect(shadow.querySelector(".vv-pronunciation-row")?.getAttribute("data-visible")).toBe(
      "false",
    );
    expect(shadow.querySelector(".vv-audio")).toBeNull();
    expect(shadow.querySelector(".vv-context-block")?.getAttribute("data-visible")).toBe("true");

    controller.destroy();
  });

  it("speaks the selected word with speechSynthesis when dictionary audio is unavailable", async () => {
    const { speak, cancel } = installSpeechSynthesis();
    const onTranslate = vi.fn().mockResolvedValue({
      ok: true,
      translation: "تاب‌آوری",
      pronunciation: "/rɪˈzɪliəns/",
    });
    const { controller, shadow } = mountWithShadow({
      onSave: vi.fn().mockResolvedValue({ ok: true, added: true }),
      onTranslate,
    });

    selectWord("resilience");
    controller.syncFromSelection();
    (shadow.querySelector(".vv-translate") as HTMLButtonElement).click();

    await vi.waitFor(() => {
      expect(shadow.querySelector(".vv-chip")?.getAttribute("data-translate")).toBe("ready");
    });

    const audioBtn = shadow.querySelector(".vv-audio") as HTMLButtonElement;
    expect(audioBtn).not.toBeNull();
    audioBtn.click();

    await vi.waitFor(() => {
      expect(speak).toHaveBeenCalledTimes(1);
    });
    const utterance = speak.mock.calls[0]?.[0] as { text: string; lang: string };
    expect(utterance.text).toBe("resilience");
    expect(utterance.lang).toBe("en-US");
    expect(cancel).toHaveBeenCalled();

    (shadow.querySelector(".vv-close") as HTMLButtonElement).click();
    expect(cancel.mock.calls.length).toBeGreaterThanOrEqual(2);

    controller.destroy();
  });

  it("falls back to speechSynthesis when dictionary audio playback fails", async () => {
    const { speak } = installSpeechSynthesis();
    const pause = vi.fn();
    const play = vi.fn().mockRejectedValue(new Error("blocked"));
    class MockAudio {
      constructor(_src: string) {}
      play = play;
      pause = pause;
    }
    vi.stubGlobal("Audio", MockAudio);

    const onTranslate = vi.fn().mockResolvedValue({
      ok: true,
      translation: "تاب‌آوری",
      pronunciation: "/rɪˈzɪliəns/",
      audioUrl: "https://example.com/audio/resilience.mp3",
    });
    const { controller, shadow } = mountWithShadow({
      onSave: vi.fn().mockResolvedValue({ ok: true, added: true }),
      onTranslate,
    });

    selectWord("resilience");
    controller.syncFromSelection();
    (shadow.querySelector(".vv-translate") as HTMLButtonElement).click();

    await vi.waitFor(() => {
      expect(shadow.querySelector(".vv-chip")?.getAttribute("data-translate")).toBe("ready");
    });

    (shadow.querySelector(".vv-audio") as HTMLButtonElement).click();

    await vi.waitFor(() => {
      expect(play).toHaveBeenCalledTimes(1);
      expect(speak).toHaveBeenCalledTimes(1);
    });

    controller.destroy();
  });
});
