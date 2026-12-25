export const MAX_SELECTION_LENGTH = 120;
export const MAX_SELECTION_WORDS = 8;
export const MAX_CONTEXT_SENTENCE_LENGTH = 360;

export type SelectionRect = {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
};

export type SelectionCapture = {
  word: string;
  context: string;
  sourceUrl?: string;
  rect: SelectionRect;
};

const BLOCK_TAGS = new Set([
  "ADDRESS",
  "ARTICLE",
  "ASIDE",
  "BLOCKQUOTE",
  "DD",
  "DIV",
  "DL",
  "DT",
  "FIGCAPTION",
  "FIGURE",
  "FOOTER",
  "FORM",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "HEADER",
  "LI",
  "MAIN",
  "NAV",
  "OL",
  "P",
  "PRE",
  "SECTION",
  "TD",
  "TH",
  "UL",
]);

const SKIPPED_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "TEXTAREA", "INPUT"]);

const ABBREVIATIONS = new Set([
  "mr",
  "mrs",
  "ms",
  "dr",
  "prof",
  "sr",
  "jr",
  "st",
  "vs",
  "etc",
  "eg",
  "ie",
  "e.g",
  "i.e",
  "u.s",
  "u.k",
  "a.m",
  "p.m",
  "fig",
  "no",
  "vol",
  "inc",
  "ltd",
]);

const TRAILING_CLOSERS = new Set(['"', "'", "”", "’", ")", "]"]);

export function normalizeSelectionText(text: string): string {
  return text.trim().replace(/\s+/g, " ");
}

export function isValidSelectionCandidate(text: string): boolean {
  const normalized = normalizeSelectionText(text);
  if (!normalized) return false;
  if (normalized.length > MAX_SELECTION_LENGTH) return false;
  if (!/\p{L}/u.test(normalized)) return false;

  const words = normalized.split(" ");
  if (words.length > MAX_SELECTION_WORDS) return false;
  return true;
}

export function isEditableTarget(node: Node | null): boolean {
  let current: Node | null = node;
  while (current) {
    if (current.nodeType === Node.ELEMENT_NODE) {
      const el = current as Element;
      const tag = el.tagName.toUpperCase();
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
      const ce = el.getAttribute("contenteditable");
      if (ce !== null && ce.toLowerCase() !== "false") return true;
      if ((el as HTMLElement).isContentEditable) return true;
    }
    current = current.parentNode;
  }
  return false;
}

function isInsideNode(node: Node | null, container: Element | null | undefined): boolean {
  if (!node || !container) return false;
  return node === container || container.contains(node);
}

function findContextContainer(range: Range): Element | null {
  let current: Node | null = range.commonAncestorContainer;
  if (current.nodeType === Node.TEXT_NODE) {
    current = current.parentNode;
  }

  while (current && current.nodeType === Node.ELEMENT_NODE) {
    const el = current as Element;
    if (BLOCK_TAGS.has(el.tagName.toUpperCase())) {
      return el;
    }
    current = el.parentNode;
  }

  return range.commonAncestorContainer.ownerDocument?.body ?? null;
}

function collectContainerTextWithSelectionOffsets(
  container: Element,
  range: Range,
): { text: string; startOffset: number; endOffset: number } {
  const parts: string[] = [];
  let length = 0;
  let startOffset = -1;
  let endOffset = -1;

  const append = (chunk: string) => {
    if (!chunk) return;
    parts.push(chunk);
    length += chunk.length;
  };

  const resolveBoundaryInElement = (el: Element, childIndex: number) => {
    if (el === range.startContainer && range.startOffset === childIndex && startOffset === -1) {
      startOffset = length;
    }
    if (el === range.endContainer && range.endOffset === childIndex && endOffset === -1) {
      endOffset = length;
    }
  };

  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const value = node.nodeValue ?? "";
      if (node === range.startContainer && startOffset === -1) {
        startOffset = length + Math.min(Math.max(0, range.startOffset), value.length);
      }
      if (node === range.endContainer && endOffset === -1) {
        endOffset = length + Math.min(Math.max(0, range.endOffset), value.length);
      }
      append(value);
      return;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return;

    const el = node as Element;
    const tag = el.tagName.toUpperCase();
    if (SKIPPED_TAGS.has(tag)) return;
    if (tag === "BR") {
      resolveBoundaryInElement(el, 0);
      append("\n");
      return;
    }

    const isNestedBlock = el !== container && BLOCK_TAGS.has(tag);
    if (isNestedBlock && length > 0 && !parts[parts.length - 1]?.endsWith("\n")) {
      append("\n");
    }

    const children = el.childNodes;
    for (let i = 0; i < children.length; i += 1) {
      resolveBoundaryInElement(el, i);
      const child = children[i];
      if (child) walk(child);
    }
    resolveBoundaryInElement(el, children.length);

    if (isNestedBlock && length > 0 && !parts[parts.length - 1]?.endsWith("\n")) {
      append("\n");
    }
  };

  walk(container);

  const text = parts.join("");
  if (startOffset === -1) startOffset = 0;
  if (endOffset === -1) endOffset = startOffset;
  if (endOffset < startOffset) [startOffset, endOffset] = [endOffset, startOffset];

  return { text, startOffset, endOffset };
}

function isSentenceTerminator(text: string, index: number): boolean {
  const ch = text[index];
  if (ch === "\n") return true;
  if (ch === "!" || ch === "?" || ch === "؟" || ch === "…") return true;
  if (ch !== ".") return false;

  // Ignore ellipsis dots except the final dot, and ignore decimals like 3.14
  const prev = text[index - 1] ?? "";
  const next = text[index + 1] ?? "";
  if (next === ".") return false;
  if (/\d/.test(prev) && /\d/.test(next)) return false;

  // Sentence end usually precedes whitespace, closing quote/paren, or end of text.
  let lookahead = index + 1;
  while (lookahead < text.length && TRAILING_CLOSERS.has(text[lookahead] ?? "")) {
    lookahead += 1;
  }
  if (lookahead < text.length && !/\s/.test(text[lookahead] ?? "")) {
    return false;
  }

  // Check abbreviations immediately before the period.
  const before = text.slice(Math.max(0, index - 12), index);
  const abbrMatch = before.match(/(?:^|[\s(["'])([A-Za-z.]+)$/);
  if (abbrMatch?.[1]) {
    const token = abbrMatch[1].toLowerCase().replace(/^\.+/, "");
    if (ABBREVIATIONS.has(token)) return false;
    // Single uppercase initial like "J." followed by another word
    if (/^[A-Za-z]$/.test(token) && before.endsWith(abbrMatch[1])) {
      return false;
    }
  }

  return true;
}

function clampSentenceAroundSelection(
  sentence: string,
  selStartInSentence: number,
  selEndInSentence: number,
  maxLength: number,
): string {
  if (sentence.length <= maxLength) return sentence;

  const selCenter = Math.floor((selStartInSentence + selEndInSentence) / 2);
  let windowStart = Math.max(0, selCenter - Math.floor(maxLength / 2));
  let windowEnd = windowStart + maxLength;

  if (windowEnd > sentence.length) {
    windowEnd = sentence.length;
    windowStart = Math.max(0, windowEnd - maxLength);
  }

  if (windowStart > 0) {
    const nextSpace = sentence.indexOf(" ", windowStart);
    if (nextSpace !== -1 && nextSpace < selStartInSentence) {
      windowStart = nextSpace + 1;
    }
  }

  if (windowEnd < sentence.length) {
    const prevSpace = sentence.lastIndexOf(" ", windowEnd);
    if (prevSpace > selEndInSentence) {
      windowEnd = prevSpace;
    }
  }

  const slice = sentence.slice(windowStart, windowEnd).trim();
  const prefix = windowStart > 0 ? "…" : "";
  const suffix = windowEnd < sentence.length ? "…" : "";
  return `${prefix}${slice}${suffix}`;
}

export function extractSentenceFromText(
  text: string,
  startOffset: number,
  endOffset: number,
  maxLength = MAX_CONTEXT_SENTENCE_LENGTH,
): string {
  if (!text) return "";

  const clampedStart = Math.min(Math.max(0, startOffset), text.length);
  const clampedEnd = Math.min(Math.max(clampedStart, endOffset), text.length);

  let sentenceStart = 0;
  for (let i = clampedStart - 1; i >= 0; i -= 1) {
    if (isSentenceTerminator(text, i)) {
      let cursor = i + 1;
      if (text[i] !== "\n") {
        while (cursor < clampedStart && TRAILING_CLOSERS.has(text[cursor] ?? "")) {
          cursor += 1;
        }
      }
      sentenceStart = cursor;
      break;
    }
  }

  let sentenceEnd = text.length;
  for (let i = Math.max(clampedStart, clampedEnd - 1); i < text.length; i += 1) {
    if (isSentenceTerminator(text, i)) {
      if (text[i] === "\n") {
        sentenceEnd = i;
      } else {
        let cursor = i + 1;
        while (cursor < text.length && TRAILING_CLOSERS.has(text[cursor] ?? "")) {
          cursor += 1;
        }
        sentenceEnd = cursor;
      }
      break;
    }
  }

  const rawBeforeSelection = text.slice(sentenceStart, clampedStart);
  const rawSelection = text.slice(clampedStart, clampedEnd);
  const rawAfterSelection = text.slice(clampedEnd, sentenceEnd);

  const normalizedBefore = rawBeforeSelection.replace(/\s+/g, " ").trimStart();
  const normalizedSel = rawSelection.replace(/\s+/g, " ");
  const normalizedAfter = rawAfterSelection.replace(/\s+/g, " ").trimEnd();

  const combined = `${normalizedBefore}${normalizedSel}${normalizedAfter}`.trim();
  if (!combined) return "";

  const selStartInSentence = normalizedBefore.length;
  const selEndInSentence = selStartInSentence + normalizedSel.length;

  return clampSentenceAroundSelection(combined, selStartInSentence, selEndInSentence, maxLength);
}

export function extractSentenceContext(
  range: Range,
  maxLength = MAX_CONTEXT_SENTENCE_LENGTH,
): string {
  const container = findContextContainer(range);
  if (!container) return "";

  const { text, startOffset, endOffset } = collectContainerTextWithSelectionOffsets(
    container,
    range,
  );
  return extractSentenceFromText(text, startOffset, endOffset, maxLength);
}

function getSelectionRect(range: Range): SelectionRect | null {
  const rect = range.getBoundingClientRect();
  if (rect && (rect.width > 0 || rect.height > 0)) {
    return {
      left: rect.left,
      top: rect.top,
      right: rect.right,
      bottom: rect.bottom,
      width: rect.width,
      height: rect.height,
    };
  }

  const firstClientRect = range.getClientRects()[0];
  if (firstClientRect && (firstClientRect.width > 0 || firstClientRect.height > 0)) {
    return {
      left: firstClientRect.left,
      top: firstClientRect.top,
      right: firstClientRect.right,
      bottom: firstClientRect.bottom,
      width: firstClientRect.width,
      height: firstClientRect.height,
    };
  }

  return null;
}

function getSafePageUrl(doc: Document): string | undefined {
  const href = doc.defaultView?.location?.href;
  if (!href) return undefined;
  try {
    const parsed = new URL(href);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.href;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function getSelectionCapture(
  doc: Document = document,
  ignoreHost?: Element | null,
): SelectionCapture | null {
  const selection = doc.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;

  const range = selection.getRangeAt(0);
  if (
    isInsideNode(range.startContainer, ignoreHost) ||
    isInsideNode(range.endContainer, ignoreHost)
  ) {
    return null;
  }

  if (isEditableTarget(range.startContainer) || isEditableTarget(range.endContainer)) {
    return null;
  }

  const word = normalizeSelectionText(selection.toString());
  if (!isValidSelectionCandidate(word)) return null;

  const rect = getSelectionRect(range);
  if (!rect) return null;

  const context = extractSentenceContext(range);
  const sourceUrl = getSafePageUrl(doc);

  return {
    word,
    context,
    rect,
    ...(sourceUrl ? { sourceUrl } : {}),
  };
}
