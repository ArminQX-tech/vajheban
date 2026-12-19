import { priorities, type Priority } from "@/features/vocabulary/vocabulary";

import type { SaveSelectionResponse, TranslateSelectionResponse } from "./messages";
import {
  getSelectionCapture,
  type SelectionCapture,
  type SelectionRect,
} from "./selection-context";

export type ChipStatus = "idle" | "saving" | "saved" | "duplicate" | "error";

type TranslationState = "idle" | "loading" | "ready" | "unavailable";

export type SaveCaptureFn = (capture: {
  word: string;
  context: string;
  sourceUrl?: string;
  priority: Priority;
  /** Already-fetched translation for this selection, when available. */
  translation?: string;
}) => Promise<SaveSelectionResponse>;

export type TranslateCaptureFn = (capture: {
  word: string;
  context: string;
  sourceUrl?: string;
}) => Promise<TranslateSelectionResponse>;

export type CopyTextFn = (text: string) => Promise<boolean>;

const HOST_ID = "vocavault-selection-host";
const VIEWPORT_PADDING = 8;
const CHIP_OFFSET = 10;

const CHIP_STYLES = `
:host {
  all: initial !important;
  position: fixed !important;
  top: 0 !important;
  left: 0 !important;
  width: 0 !important;
  height: 0 !important;
  z-index: 2147483647 !important;
  pointer-events: none !important;
}
* {
  box-sizing: border-box;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
}
.vv-chip {
  position: fixed;
  display: flex;
  flex-direction: column;
  gap: 7px;
  max-width: min(340px, calc(100vw - 16px));
  padding: 8px 8px 8px 10px;
  border-radius: 16px;
  background: #ffffff;
  color: #16241f;
  border: 1px solid rgba(22, 36, 31, 0.14);
  box-shadow: 0 10px 28px rgba(15, 36, 28, 0.16), 0 2px 6px rgba(15, 36, 28, 0.08);
  pointer-events: auto;
  font-size: 12.5px;
  line-height: 1.2;
  user-select: none;
  opacity: 0;
  transform: translateY(4px) scale(0.98);
  transition: opacity 120ms ease, transform 120ms ease;
}
.vv-chip[data-visible="true"] {
  opacity: 1;
  transform: translateY(0) scale(1);
}
.vv-chip[data-visible="false"] {
  display: none;
}
.vv-brand {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 999px;
  background: #e9f3ee;
  color: #26644f;
  flex-shrink: 0;
}
.vv-word {
  flex: 1;
  min-width: 0;
  max-width: 210px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
  color: #16241f;
}
.vv-main {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.vv-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}
.vv-action {
  appearance: none;
  border: 1px solid rgba(22, 36, 31, 0.14);
  margin: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  flex: 1;
  min-width: 0;
  padding: 5px 10px;
  border-radius: 999px;
  background: #ffffff;
  color: #16241f;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.2;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 120ms ease, opacity 120ms ease, border-color 120ms ease;
}
.vv-action:hover:not(:disabled) {
  background: #f1f5f2;
}
.vv-action:disabled {
  cursor: default;
  opacity: 0.6;
}
.vv-priorities {
  display: inline-flex;
  align-items: center;
  align-self: flex-start;
  gap: 2px;
  padding: 2px;
  border-radius: 999px;
  background: #eef3f0;
}
.vv-priority {
  appearance: none;
  border: 0;
  margin: 0;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 7px;
  border-radius: 999px;
  background: transparent;
  color: #526b62;
  font-size: 11px;
  font-weight: 600;
  line-height: 1.2;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease;
}
.vv-priority:hover:not(:disabled):not([aria-pressed="true"]) {
  background: rgba(22, 36, 31, 0.06);
}
.vv-priority[aria-pressed="true"] {
  background: #ffffff;
  color: #16241f;
  box-shadow: 0 1px 2px rgba(15, 36, 28, 0.14);
}
.vv-priority:disabled {
  cursor: default;
  opacity: 0.55;
}
.vv-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  flex-shrink: 0;
  background: #526b62;
}
.vv-priority[data-priority="urgent"] .vv-dot {
  background: #b91c1c;
}
.vv-priority[data-priority="medium"] .vv-dot {
  background: #a16207;
}
.vv-priority[data-priority="normal"] .vv-dot {
  background: #2f6f5c;
}
.vv-save {
  flex: 1.2;
  border-color: #2b6e57;
  background: #2b6e57;
  color: #ffffff;
  overflow: hidden;
  text-overflow: ellipsis;
}
.vv-save:hover:not(:disabled) {
  background: #225845;
}
.vv-action:focus-visible,
.vv-close:focus-visible,
.vv-priority:focus-visible {
  outline: 2px solid #2b6e57;
  outline-offset: 2px;
}
.vv-save:disabled {
  cursor: default;
  opacity: 0.85;
}
.vv-chip[data-status="saved"] .vv-save {
  background: #1f6b4b;
}
.vv-chip[data-status="duplicate"] .vv-save {
  border-color: rgba(22, 36, 31, 0.14);
  background: #eef3f0;
  color: #2f4b41;
}
.vv-chip[data-status="error"] .vv-save {
  border-color: #b91c1c;
  background: #b91c1c;
  color: #ffffff;
}
.vv-chip[data-copied="true"] .vv-copy {
  background: #e9f3ee;
  border-color: #2b6e57;
  color: #26644f;
}
.vv-result {
  display: none;
  padding: 6px 8px;
  border-radius: 10px;
  background: #f1f5f2;
  color: #16241f;
  font-size: 13px;
  line-height: 1.45;
  user-select: text;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  max-height: 96px;
  overflow-y: auto;
  text-align: start;
}
.vv-result[data-visible="true"] {
  display: block;
}
.vv-result[data-tone="muted"] {
  color: #5a6d66;
  font-size: 12px;
}
.vv-close {
  appearance: none;
  border: 0;
  margin: 0;
  padding: 0;
  width: 20px;
  height: 20px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  color: #5a6d66;
  cursor: pointer;
  flex-shrink: 0;
}
.vv-close:hover {
  background: rgba(22, 36, 31, 0.08);
  color: #16241f;
}
`;

function createSvgIcon(pathD: string, size = 12): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2.2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");

  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", pathD);
  svg.appendChild(path);
  return svg;
}

/** Clipboard write with a fallback for pages without the async Clipboard API. */
function defaultCopyText(doc: Document, win: Window): CopyTextFn {
  return async (text) => {
    try {
      const clipboard = win.navigator?.clipboard;
      if (clipboard?.writeText) {
        await clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fall back to execCommand below.
    }

    const parent = doc.body ?? doc.documentElement;
    if (!parent) return false;

    const selection = doc.getSelection();
    const savedRanges: Range[] = [];
    if (selection) {
      for (let i = 0; i < selection.rangeCount; i += 1) {
        savedRanges.push(selection.getRangeAt(i).cloneRange());
      }
    }

    const textarea = doc.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.top = "-9999px";
    textarea.style.left = "-9999px";
    textarea.style.opacity = "0";
    parent.appendChild(textarea);

    try {
      textarea.select();
      return typeof doc.execCommand === "function" ? doc.execCommand("copy") : false;
    } catch {
      return false;
    } finally {
      textarea.remove();
      if (selection) {
        selection.removeAllRanges();
        for (const range of savedRanges) selection.addRange(range);
      }
    }
  };
}

export function computeChipPosition(
  rect: SelectionRect,
  chipSize: { width: number; height: number },
  viewport: { width: number; height: number },
): { left: number; top: number } {
  const width = chipSize.width || 190;
  const height = chipSize.height || 34;

  const idealLeft = rect.left + rect.width / 2 - width / 2;
  const maxLeft = Math.max(VIEWPORT_PADDING, viewport.width - width - VIEWPORT_PADDING);
  const left = Math.min(Math.max(VIEWPORT_PADDING, idealLeft), maxLeft);

  const aboveTop = rect.top - height - CHIP_OFFSET;
  const belowTop = rect.bottom + CHIP_OFFSET;
  const fitsAbove = aboveTop >= VIEWPORT_PADDING;
  const fitsBelow = belowTop + height <= viewport.height - VIEWPORT_PADDING;

  let top = fitsAbove || !fitsBelow ? aboveTop : belowTop;
  const maxTop = Math.max(VIEWPORT_PADDING, viewport.height - height - VIEWPORT_PADDING);
  top = Math.min(Math.max(VIEWPORT_PADDING, top), maxTop);

  return { left: Math.round(left), top: Math.round(top) };
}

export function mountSelectionChip(options: {
  onSave: SaveCaptureFn;
  onTranslate?: TranslateCaptureFn;
  copyText?: CopyTextFn;
  doc?: Document;
  win?: Window;
}) {
  const doc = options.doc ?? document;
  const win = options.win ?? window;
  const translateFn: TranslateCaptureFn =
    options.onTranslate ?? (async () => ({ ok: true, translation: null }));
  const copyFn = options.copyText ?? defaultCopyText(doc, win);

  const existing = doc.getElementById(HOST_ID);
  if (existing) existing.remove();

  const host = doc.createElement("div");
  host.id = HOST_ID;

  // Closed Shadow DOM keeps host page CSS and scripts isolated from the chip.
  const shadow = host.attachShadow({ mode: "closed" });

  const style = doc.createElement("style");
  style.textContent = CHIP_STYLES;

  const chip = doc.createElement("div");
  chip.className = "vv-chip";
  chip.setAttribute("role", "dialog");
  chip.setAttribute("aria-label", "VocaVault selection actions");
  chip.dataset["visible"] = "false";
  chip.dataset["status"] = "idle";
  chip.dataset["translate"] = "idle";
  chip.dataset["copied"] = "false";

  const brand = doc.createElement("span");
  brand.className = "vv-brand";
  brand.appendChild(
    createSvgIcon(
      "M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z",
      12,
    ),
  );

  const wordLabel = doc.createElement("span");
  wordLabel.className = "vv-word";

  const translateButton = doc.createElement("button");
  translateButton.type = "button";
  translateButton.className = "vv-action vv-translate";
  translateButton.textContent = "Translate";

  const saveButton = doc.createElement("button");
  saveButton.type = "button";
  saveButton.className = "vv-action vv-save";
  saveButton.textContent = "Save";

  const copyButton = doc.createElement("button");
  copyButton.type = "button";
  copyButton.className = "vv-action vv-copy";
  copyButton.textContent = "Copy";

  const closeButton = doc.createElement("button");
  closeButton.type = "button";
  closeButton.className = "vv-close";
  closeButton.setAttribute("aria-label", "Dismiss VocaVault chip");
  closeButton.appendChild(createSvgIcon("M18 6 6 18 M6 6l12 12", 12));

  const priorityGroup = doc.createElement("div");
  priorityGroup.className = "vv-priorities";
  priorityGroup.setAttribute("role", "group");
  priorityGroup.setAttribute("aria-label", "Save priority");

  const priorityButtons = new Map<Priority, HTMLButtonElement>();
  let selectedPriority: Priority = "normal";

  const setPriority = (priority: Priority) => {
    selectedPriority = priority;
    for (const [value, button] of priorityButtons) {
      button.setAttribute("aria-pressed", String(value === priority));
    }
  };

  for (const priority of priorities) {
    const button = doc.createElement("button");
    button.type = "button";
    button.className = "vv-priority";
    button.dataset["priority"] = priority.value;
    button.setAttribute("aria-pressed", String(priority.value === "normal"));
    button.setAttribute("aria-label", `${priority.label} (${priority.english})`);
    button.title = priority.english;

    const dot = doc.createElement("span");
    dot.className = "vv-dot";
    const label = doc.createElement("span");
    label.textContent = priority.label;
    button.append(dot, label);

    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      setPriority(priority.value);
    });

    priorityButtons.set(priority.value, button);
    priorityGroup.append(button);
  }

  const resultEl = doc.createElement("div");
  resultEl.className = "vv-result";
  resultEl.setAttribute("role", "status");
  resultEl.setAttribute("aria-live", "polite");
  resultEl.dir = "auto";
  resultEl.dataset["visible"] = "false";
  resultEl.dataset["tone"] = "translation";

  const main = doc.createElement("div");
  main.className = "vv-main";
  const actions = doc.createElement("div");
  actions.className = "vv-actions";

  main.append(brand, wordLabel, closeButton);
  actions.append(translateButton, saveButton, copyButton);
  chip.append(main, actions, priorityGroup, resultEl);
  shadow.append(style, chip);

  const mountTarget = doc.body ?? doc.documentElement;
  if (mountTarget) mountTarget.appendChild(host);

  let currentCapture: SelectionCapture | null = null;
  let status: ChipStatus = "idle";
  let translationState: TranslationState = "idle";
  let translationText: string | null = null;
  let translationPromise: Promise<void> | null = null;
  let hideTimer: ReturnType<typeof setTimeout> | undefined;
  let selectionTimer: ReturnType<typeof setTimeout> | undefined;
  let copyTimer: ReturnType<typeof setTimeout> | undefined;
  let destroyed = false;

  const clearTimers = () => {
    if (hideTimer !== undefined) {
      clearTimeout(hideTimer);
      hideTimer = undefined;
    }
    if (selectionTimer !== undefined) {
      clearTimeout(selectionTimer);
      selectionTimer = undefined;
    }
    if (copyTimer !== undefined) {
      clearTimeout(copyTimer);
      copyTimer = undefined;
    }
  };

  const syncActionButtons = () => {
    translateButton.disabled = status === "saving" || translationState === "loading";
    translateButton.textContent = translationState === "loading" ? "Translating…" : "Translate";
    copyButton.disabled = status === "saving";
  };

  const setStatus = (next: ChipStatus, buttonText?: string) => {
    status = next;
    chip.dataset["status"] = next;
    saveButton.disabled = next === "saving" || next === "saved" || next === "duplicate";
    const prioritiesLocked = next === "saving" || next === "saved" || next === "duplicate";
    for (const button of priorityButtons.values()) {
      button.disabled = prioritiesLocked;
    }
    if (buttonText) {
      saveButton.textContent = buttonText;
    } else if (next === "idle") {
      saveButton.textContent = "Save";
    } else if (next === "saving") {
      saveButton.textContent = "Saving…";
    } else if (next === "saved") {
      saveButton.textContent = "Saved";
    } else if (next === "duplicate") {
      saveButton.textContent = "Already saved";
    } else {
      saveButton.textContent = "Couldn't save";
    }
    syncActionButtons();
  };

  const setResult = (text: string, tone: "translation" | "muted") => {
    const visible = text.trim().length > 0;
    resultEl.textContent = visible ? text : "";
    resultEl.dataset["visible"] = String(visible);
    resultEl.dataset["tone"] = tone;
  };

  const resetTransientState = () => {
    translationState = "idle";
    translationText = null;
    translationPromise = null;
    chip.dataset["translate"] = "idle";
    chip.dataset["copied"] = "false";
    copyButton.textContent = "Copy";
    setResult("", "translation");
  };

  const hide = () => {
    if (hideTimer !== undefined) {
      clearTimeout(hideTimer);
      hideTimer = undefined;
    }
    if (copyTimer !== undefined) {
      clearTimeout(copyTimer);
      copyTimer = undefined;
    }
    currentCapture = null;
    resetTransientState();
    chip.dataset["visible"] = "false";
    setStatus("idle");
  };

  const positionChip = (rect: SelectionRect) => {
    const measured = chip.getBoundingClientRect();
    const { left, top } = computeChipPosition(
      rect,
      { width: measured.width, height: measured.height },
      { width: win.innerWidth, height: win.innerHeight },
    );
    chip.style.left = `${left}px`;
    chip.style.top = `${top}px`;
  };

  const show = (capture: SelectionCapture) => {
    if (hideTimer !== undefined) {
      clearTimeout(hideTimer);
      hideTimer = undefined;
    }
    if (copyTimer !== undefined) {
      clearTimeout(copyTimer);
      copyTimer = undefined;
    }
    currentCapture = capture;
    resetTransientState();
    wordLabel.textContent = capture.word;
    wordLabel.title = capture.word;
    setPriority("normal");
    setStatus("idle");
    chip.dataset["visible"] = "true";
    positionChip(capture.rect);
  };

  const syncFromSelection = () => {
    const capture = getSelectionCapture(doc, host);
    if (!capture) {
      if (status === "idle" && translationState === "idle") hide();
      return;
    }

    // While an action is in flight (or its result is showing), don't re-render
    // the same capture: show() would reset the picker and discard the fetched
    // translation or feedback.
    const sameCapture =
      currentCapture !== null &&
      capture.word === currentCapture.word &&
      capture.context === currentCapture.context;
    if (sameCapture && (status !== "idle" || translationState !== "idle")) return;

    show(capture);
  };

  const handleTranslate = async () => {
    if (!currentCapture || translationState === "loading" || status === "saving") return;
    const capture = currentCapture;

    translationState = "loading";
    translationText = null;
    chip.dataset["translate"] = "loading";
    syncActionButtons();
    setResult("Translating…", "muted");
    positionChip(capture.rect);

    const task = (async () => {
      let response: TranslateSelectionResponse;
      try {
        response = await translateFn({
          word: capture.word,
          context: capture.context,
          ...(capture.sourceUrl ? { sourceUrl: capture.sourceUrl } : {}),
        });
      } catch {
        response = { ok: false, error: "Couldn't translate" };
      }

      if (destroyed || currentCapture !== capture) return;

      if (response.ok && response.translation && response.translation.trim()) {
        translationText = response.translation.trim();
        translationState = "ready";
        chip.dataset["translate"] = "ready";
        setResult(translationText, "translation");
      } else {
        translationState = "unavailable";
        chip.dataset["translate"] = "unavailable";
        setResult(
          response.ok ? "No translation available" : response.error || "Couldn't translate",
          "muted",
        );
      }
      syncActionButtons();
      positionChip(capture.rect);
    })();

    translationPromise = task;
    try {
      await task;
    } finally {
      if (translationPromise === task) translationPromise = null;
    }
  };

  const handleSave = async () => {
    if (!currentCapture || status === "saving") return;
    const capture = currentCapture;

    setStatus("saving");
    try {
      // If Translate is still in flight, wait for it so Save reuses its result
      // instead of issuing a second translation request.
      if (translationState === "loading" && translationPromise) {
        await translationPromise.catch(() => {});
        if (destroyed || currentCapture !== capture) return;
      }

      const payload = {
        word: capture.word,
        context: capture.context,
        ...(capture.sourceUrl ? { sourceUrl: capture.sourceUrl } : {}),
        priority: selectedPriority,
        ...(translationText ? { translation: translationText } : {}),
      };

      const response = await options.onSave(payload);
      if (destroyed || currentCapture !== capture) return;

      if (!response.ok) {
        setStatus("error", response.error || "Couldn't save");
        positionChip(capture.rect);
        hideTimer = setTimeout(hide, 2800);
        return;
      }

      setStatus(response.added ? "saved" : "duplicate");
      positionChip(capture.rect);
      hideTimer = setTimeout(hide, 1400);
    } catch {
      if (destroyed || currentCapture !== capture) return;
      setStatus("error", "Couldn't save");
      positionChip(capture.rect);
      hideTimer = setTimeout(hide, 2800);
    }
  };

  const handleCopy = async () => {
    if (!currentCapture || status === "saving") return;
    const capture = currentCapture;

    let copied = false;
    try {
      copied = await copyFn(capture.word);
    } catch {
      copied = false;
    }
    if (destroyed || currentCapture !== capture) return;

    if (copyTimer !== undefined) {
      clearTimeout(copyTimer);
      copyTimer = undefined;
    }
    chip.dataset["copied"] = copied ? "true" : "false";
    copyButton.textContent = copied ? "Copied" : "Copy failed";
    copyTimer = setTimeout(
      () => {
        copyTimer = undefined;
        if (destroyed || currentCapture !== capture) return;
        chip.dataset["copied"] = "false";
        copyButton.textContent = "Copy";
      },
      copied ? 1300 : 1800,
    );
  };

  // Keep the page selection intact until the click handler runs.
  chip.addEventListener("mousedown", (event) => {
    event.preventDefault();
    event.stopPropagation();
  });

  // Clicks inside the chip must not be treated as "selection finished" by the
  // document-level mouseup handler, which would re-sync and reset the picker.
  chip.addEventListener("mouseup", (event) => {
    event.stopPropagation();
  });

  translateButton.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    void handleTranslate();
  });

  saveButton.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    void handleSave();
  });

  copyButton.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    void handleCopy();
  });

  closeButton.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    hide();
  });

  const onMouseDown = (event: MouseEvent) => {
    if (event.target === host) return;
    hide();
  };

  const onMouseUp = (event: MouseEvent) => {
    // Shadow DOM events are retargeted to the host; ignore chip interactions.
    if (event.target === host) return;
    if (selectionTimer !== undefined) clearTimeout(selectionTimer);
    selectionTimer = setTimeout(syncFromSelection, 0);
  };

  const onKeyUp = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      hide();
      return;
    }
    if (event.shiftKey || event.key === "Shift") {
      if (selectionTimer !== undefined) clearTimeout(selectionTimer);
      selectionTimer = setTimeout(syncFromSelection, 0);
    }
  };

  const onSelectionChange = () => {
    if (chip.dataset["visible"] !== "true") return;
    const selection = doc.getSelection();
    if (!selection || selection.isCollapsed) {
      hide();
    }
  };

  const onViewportChange = () => {
    if (chip.dataset["visible"] === "true") {
      hide();
    }
  };

  doc.addEventListener("mousedown", onMouseDown);
  doc.addEventListener("mouseup", onMouseUp);
  doc.addEventListener("keyup", onKeyUp);
  doc.addEventListener("selectionchange", onSelectionChange);
  win.addEventListener("scroll", onViewportChange, { passive: true });
  win.addEventListener("resize", onViewportChange, { passive: true });

  const destroy = () => {
    destroyed = true;
    clearTimers();
    doc.removeEventListener("mousedown", onMouseDown);
    doc.removeEventListener("mouseup", onMouseUp);
    doc.removeEventListener("keyup", onKeyUp);
    doc.removeEventListener("selectionchange", onSelectionChange);
    win.removeEventListener("scroll", onViewportChange);
    win.removeEventListener("resize", onViewportChange);
    host.remove();
  };

  return {
    destroy,
    hide,
    syncFromSelection,
  };
}
