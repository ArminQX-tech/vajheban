import { afterEach, describe, expect, it, vi } from "vitest";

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
});
