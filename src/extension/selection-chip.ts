import { priorities, type Priority } from "@/features/vocabulary/vocabulary";

import type { SaveSelectionResponse, TranslateSelectionResponse } from "./messages";
import {
  getSelectionCapture,
  type SelectionCapture,
  type SelectionRect,
} from "./selection-context";

export type ChipStatus = "idle" | "saving" | "saved" | "duplicate" | "error";

type TranslationState = "idle" | "loading" | "ready" | "unavailable";
type ChipMode = "chip" | "dictionary";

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
.vv-highlight-layer {
  position: fixed;
  top: 0;
  left: 0;
  width: 0;
  height: 0;
  pointer-events: none;
}
.vv-highlight-layer[data-visible="false"] {
  display: none;
}
.vv-highlight {
  position: fixed;
  border-radius: 3px;
  background: rgba(47, 111, 92, 0.16);
  box-shadow: 0 0 0 1px rgba(47, 111, 92, 0.08);
  pointer-events: none;
  transition: opacity 120ms ease;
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
.vv-chip[data-mode="dictionary"] {
  width: min(360px, calc(100vw - 16px));
  max-width: min(360px, calc(100vw - 16px));
  padding: 13px 13px 12px;
  gap: 10px;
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
.vv-chip[data-mode="dictionary"] .vv-word {
  max-width: none;
  font-size: 18px;
  line-height: 1.25;
  white-space: normal;
  overflow-wrap: anywhere;
}
.vv-main {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.vv-chip[data-mode="dictionary"] .vv-main {
  align-items: flex-start;
}
.vv-pos {
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
  max-width: 120px;
  padding: 2px 7px;
  border-radius: 999px;
  background: #e9f3ee;
  color: #26644f;
  font-size: 10px;
  font-weight: 600;
  line-height: 1.3;
  letter-spacing: 0.02em;
  text-transform: lowercase;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.vv-pos[data-visible="false"] {
  display: none;
}
.vv-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}
.vv-footer {
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.vv-chip[data-mode="dictionary"] .vv-footer {
  gap: 10px;
}
.vv-chip[data-mode="dictionary"] .vv-actions {
  order: 2;
}
.vv-chip[data-mode="dictionary"] .vv-priorities {
  order: 1;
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
.vv-chip[data-mode="dictionary"] .vv-translate,
.vv-chip[data-mode="dictionary"] .vv-copy {
  display: none;
}
.vv-chip[data-mode="dictionary"] .vv-save {
  flex: 1;
  padding: 7px 12px;
  border-radius: 10px;
  font-size: 12.5px;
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
.vv-chip[data-mode="dictionary"] .vv-priorities {
  align-self: stretch;
  justify-content: space-between;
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
.vv-chip[data-mode="dictionary"] .vv-priority {
  flex: 1;
  justify-content: center;
  padding: 5px 7px;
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
.vv-priority:focus-visible,
.vv-audio:focus-visible {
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
.vv-detail {
  display: none;
}
.vv-chip[data-mode="dictionary"] .vv-detail {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.vv-pronunciation-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 20px;
}
.vv-pronunciation-row[data-visible="false"] {
  display: none;
}
.vv-pronunciation {
  color: #5a6d66;
  font-size: 12px;
  line-height: 1.35;
  overflow-wrap: anywhere;
}
.vv-pronunciation[data-visible="false"] {
  display: none;
}
.vv-audio {
  appearance: none;
  border: 1px solid rgba(22, 36, 31, 0.14);
  margin: 0;
  padding: 0;
  width: 24px;
  height: 24px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: #f1f5f2;
  color: #2b6e57;
  cursor: pointer;
  flex-shrink: 0;
}
.vv-audio:hover {
  background: #e3eee8;
}
.vv-translation-section {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.vv-section-label {
  display: block;
  color: #5a6d66;
  font-size: 9px;
  font-weight: 700;
  line-height: 1.2;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.vv-result {
  display: none;
  padding: 9px 11px;
  border-radius: 10px;
  background: #f1f5f2;
  color: #16241f;
  font-size: 14px;
  line-height: 1.55;
  user-select: text;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  max-height: 150px;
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
.vv-context-block {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 9px 10px;
  border-radius: 10px;
  background: #f7f9f8;
  border: 1px solid rgba(22, 36, 31, 0.1);
  border-left: 3px solid #2b6e57;
}
.vv-context-block[data-visible="false"] {
  display: none;
}
.vv-context {
  margin: 0;
  color: #3f554d;
  font-size: 12px;
  line-height: 1.5;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  text-align: start;
  user-select: text;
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

function normalizeMetaText(value: unknown): string {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
}

type PronunciationWindow = Window & {
  Audio?: typeof Audio;
  speechSynthesis?: SpeechSynthesis;
  SpeechSynthesisUtterance?: new (text: string) => SpeechSynthesisUtterance;
};

function getSpeechSupport(win: Window): {
  synth: SpeechSynthesis;
  Utterance: new (text: string) => SpeechSynthesisUtterance;
} | null {
  const candidate = win as PronunciationWindow;
  const synth = candidate.speechSynthesis;
  const Utterance =
    candidate.SpeechSynthesisUtterance ??
    (globalThis as { SpeechSynthesisUtterance?: new (text: string) => SpeechSynthesisUtterance })
      .SpeechSynthesisUtterance;
  if (!synth || typeof synth.speak !== "function" || typeof Utterance !== "function") return null;
  return { synth, Utterance };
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

  const highlightLayer = doc.createElement("div");
  highlightLayer.className = "vv-highlight-layer";
  highlightLayer.setAttribute("aria-hidden", "true");
  highlightLayer.dataset["visible"] = "false";

  const chip = doc.createElement("div");
  chip.className = "vv-chip";
  chip.setAttribute("role", "dialog");
  chip.setAttribute("aria-label", "VocaVault selection actions");
  chip.dataset["visible"] = "false";
  chip.dataset["status"] = "idle";
  chip.dataset["translate"] = "idle";
  chip.dataset["copied"] = "false";
  chip.dataset["mode"] = "chip";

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

  const posEl = doc.createElement("span");
  posEl.className = "vv-pos";
  posEl.lang = "en";
  posEl.dataset["visible"] = "false";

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
  closeButton.setAttribute("aria-label", "Close");
  closeButton.title = "Close (Esc)";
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

  const main = doc.createElement("div");
  main.className = "vv-main";
  main.append(brand, wordLabel, posEl, closeButton);

  const pronunciationRow = doc.createElement("div");
  pronunciationRow.className = "vv-pronunciation-row";
  pronunciationRow.dataset["visible"] = "false";

  const pronunciationEl = doc.createElement("span");
  pronunciationEl.className = "vv-pronunciation";
  pronunciationEl.lang = "en";
  pronunciationEl.dataset["visible"] = "false";
  pronunciationRow.append(pronunciationEl);

  const resultEl = doc.createElement("div");
  resultEl.className = "vv-result vv-translation";
  resultEl.setAttribute("role", "status");
  resultEl.setAttribute("aria-live", "polite");
  resultEl.dir = "auto";
  resultEl.lang = "fa";
  resultEl.dataset["visible"] = "false";
  resultEl.dataset["tone"] = "translation";

  const translationSection = doc.createElement("div");
  translationSection.className = "vv-translation-section";
  const translationLabel = doc.createElement("span");
  translationLabel.className = "vv-section-label";
  translationLabel.textContent = "Translation";
  translationSection.append(translationLabel, resultEl);

  const contextBlock = doc.createElement("div");
  contextBlock.className = "vv-context-block";
  contextBlock.dataset["visible"] = "false";
  const contextLabel = doc.createElement("span");
  contextLabel.className = "vv-section-label";
  contextLabel.textContent = "Context";
  const contextEl = doc.createElement("p");
  contextEl.className = "vv-context";
  contextEl.dir = "auto";
  contextBlock.append(contextLabel, contextEl);

  const detail = doc.createElement("div");
  detail.className = "vv-detail";
  detail.append(pronunciationRow, translationSection, contextBlock);

  const actions = doc.createElement("div");
  actions.className = "vv-actions";
  actions.append(translateButton, saveButton, copyButton);

  const footer = doc.createElement("div");
  footer.className = "vv-footer";
  footer.append(actions, priorityGroup);

  chip.append(main, detail, footer);
  shadow.append(style, highlightLayer, chip);

  const mountTarget = doc.body ?? doc.documentElement;
  if (mountTarget) mountTarget.appendChild(host);

  let currentCapture: SelectionCapture | null = null;
  let status: ChipStatus = "idle";
  let translationState: TranslationState = "idle";
  let translationText: string | null = null;
  let translationPromise: Promise<void> | null = null;
  let partOfSpeech = "";
  let pronunciation = "";
  let audioUrl = "";
  let audioButton: HTMLButtonElement | null = null;
  let audioElement: HTMLAudioElement | null = null;
  let speechActive = false;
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

  const clearAudio = () => {
    if (speechActive) {
      speechActive = false;
      try {
        (win as PronunciationWindow).speechSynthesis?.cancel?.();
      } catch {
        // Speech synthesis cleanup is best-effort.
      }
    }
    if (audioElement) {
      try {
        audioElement.pause();
      } catch {
        // Ignore audio cleanup failures from a closed page.
      }
      audioElement = null;
    }
    if (audioButton) {
      audioButton.remove();
      audioButton = null;
    }
  };

  const speakWord = (word: string): boolean => {
    const support = getSpeechSupport(win);
    if (!support || !word.trim()) return false;
    try {
      support.synth.cancel?.();
      const utterance = new support.Utterance(word.trim());
      utterance.lang = "en-US";
      utterance.onend = () => {
        speechActive = false;
      };
      utterance.onerror = () => {
        speechActive = false;
      };
      support.synth.speak(utterance);
      speechActive = true;
      return true;
    } catch {
      speechActive = false;
      return false;
    }
  };

  const playPronunciation = async (url: string | null, word: string): Promise<void> => {
    if (audioElement) {
      try {
        audioElement.pause();
      } catch {
        // Ignore pause failures before retrying playback.
      }
      audioElement = null;
    }

    const AudioCtor = (win as PronunciationWindow).Audio;
    if (url && typeof AudioCtor === "function") {
      try {
        const nextAudio = new AudioCtor(url);
        audioElement = nextAudio;
        await Promise.resolve(nextAudio.play());
        return;
      } catch {
        audioElement = null;
      }
    }

    // Dictionary audio can be unavailable or blocked; fall back to the
    // browser's built-in speech synthesis for the selected word.
    speakWord(word);
  };

  const clearActiveHighlight = () => {
    highlightLayer.replaceChildren();
    highlightLayer.dataset["visible"] = "false";
  };

  const showActiveHighlight = (capture: SelectionCapture) => {
    highlightLayer.replaceChildren();
    const rects: SelectionRect[] = [];

    const selection = doc.getSelection();
    if (selection && !selection.isCollapsed && selection.rangeCount > 0) {
      try {
        const range = selection.getRangeAt(0);
        const clientRects =
          typeof range.getClientRects === "function" ? range.getClientRects() : [];
        for (let index = 0; index < clientRects.length; index += 1) {
          const rect = clientRects[index];
          if (!rect || rect.width <= 0 || rect.height <= 0) continue;
          rects.push({
            left: rect.left,
            top: rect.top,
            right: rect.right,
            bottom: rect.bottom,
            width: rect.width,
            height: rect.height,
          });
        }
      } catch {
        // Fall back to the captured selection rect below.
      }
    }

    if (!rects.length && capture.rect.width > 0 && capture.rect.height > 0) {
      rects.push(capture.rect);
    }

    for (const rect of rects) {
      const marker = doc.createElement("span");
      marker.className = "vv-highlight";
      marker.style.left = `${rect.left}px`;
      marker.style.top = `${rect.top}px`;
      marker.style.width = `${rect.width}px`;
      marker.style.height = `${rect.height}px`;
      highlightLayer.appendChild(marker);
    }
    highlightLayer.dataset["visible"] = String(rects.length > 0);
  };

  const setMode = (mode: ChipMode) => {
    chip.dataset["mode"] = mode;
    chip.setAttribute(
      "aria-label",
      mode === "dictionary" ? "VocaVault word details" : "VocaVault selection actions",
    );
    if (mode === "chip") clearActiveHighlight();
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

  const sanitizeAudioUrl = (value: string): string | null => {
    if (!value) return null;
    try {
      const base = win.location?.href || undefined;
      const parsed = base ? new URL(value, base) : new URL(value);
      if (
        parsed.protocol === "http:" ||
        parsed.protocol === "https:" ||
        parsed.protocol === "chrome-extension:"
      ) {
        return parsed.href;
      }
    } catch {
      return null;
    }
    return null;
  };

  const renderDictionaryMeta = () => {
    const pos = normalizeMetaText(partOfSpeech);
    posEl.textContent = pos;
    posEl.dataset["visible"] = String(Boolean(pos));

    const ipa = normalizeMetaText(pronunciation);
    pronunciationEl.textContent = ipa;
    pronunciationEl.dataset["visible"] = String(Boolean(ipa));

    clearAudio();
    const url = sanitizeAudioUrl(normalizeMetaText(audioUrl));
    const AudioCtor = (win as PronunciationWindow).Audio;
    const speechSupport = getSpeechSupport(win);
    const canPlay = Boolean(url && typeof AudioCtor === "function") || speechSupport !== null;
    if (canPlay) {
      const button = doc.createElement("button");
      button.type = "button";
      button.className = "vv-audio";
      button.setAttribute("aria-label", "Play pronunciation");
      button.title = "Play pronunciation";
      button.appendChild(
        createSvgIcon(
          "M11 5 6 9H2v6h4l5 4V5z M15.54 8.46a5 5 0 0 1 0 7.07 M18.3 5.7a8.5 8.5 0 0 1 0 12.6",
          13,
        ),
      );
      button.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        void playPronunciation(url, wordLabel.textContent ?? "");
      });
      audioButton = button;
      pronunciationRow.appendChild(button);
    }
    pronunciationRow.dataset["visible"] = String(Boolean(ipa) || audioButton !== null);
  };

  const applyDictionaryMetadata = (response: TranslateSelectionResponse | null) => {
    if (response && response.ok) {
      partOfSpeech = normalizeMetaText(response.partOfSpeech);
      pronunciation = normalizeMetaText(response.pronunciation);
      audioUrl = normalizeMetaText(response.audioUrl);
    } else {
      partOfSpeech = "";
      pronunciation = "";
      audioUrl = "";
    }
    renderDictionaryMeta();
  };

  const resetTransientState = () => {
    translationState = "idle";
    translationText = null;
    translationPromise = null;
    partOfSpeech = "";
    pronunciation = "";
    audioUrl = "";
    chip.dataset["translate"] = "idle";
    chip.dataset["copied"] = "false";
    copyButton.textContent = "Copy";
    contextEl.textContent = "";
    contextBlock.dataset["visible"] = "false";
    setResult("", "translation");
    renderDictionaryMeta();
    setMode("chip");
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
    setMode("dictionary");
    contextEl.textContent = capture.context;
    contextBlock.dataset["visible"] = String(Boolean(capture.context.trim()));
    applyDictionaryMetadata(null);
    showActiveHighlight(capture);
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

      applyDictionaryMetadata(response);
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

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      hide();
    }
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
  doc.addEventListener("keydown", onKeyDown);
  doc.addEventListener("keyup", onKeyUp);
  doc.addEventListener("selectionchange", onSelectionChange);
  win.addEventListener("scroll", onViewportChange, { passive: true });
  win.addEventListener("resize", onViewportChange, { passive: true });

  const destroy = () => {
    destroyed = true;
    clearTimers();
    clearAudio();
    clearActiveHighlight();
    doc.removeEventListener("mousedown", onMouseDown);
    doc.removeEventListener("mouseup", onMouseUp);
    doc.removeEventListener("keydown", onKeyDown);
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
