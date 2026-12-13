import { afterEach, describe, expect, it } from "vitest";

import {
  extractSentenceContext,
  extractSentenceFromText,
  getSelectionCapture,
  isEditableTarget,
  isValidSelectionCandidate,
} from "./selection-context";

afterEach(() => {
  document.body.innerHTML = "";
  window.getSelection()?.removeAllRanges();
});

describe("selection candidate validation", () => {
  it("accepts single words and short phrases", () => {
    expect(isValidSelectionCandidate("ubiquitous")).toBe(true);
    expect(isValidSelectionCandidate("  take   for granted ")).toBe(true);
  });

  it("rejects empty, non-letter, or paragraph-length selections", () => {
    expect(isValidSelectionCandidate("   ")).toBe(false);
    expect(isValidSelectionCandidate("12345 —")).toBe(false);
    expect(isValidSelectionCandidate("one two three four five six seven eight nine")).toBe(false);
    expect(isValidSelectionCandidate("a".repeat(121))).toBe(false);
  });
});

describe("extractSentenceFromText", () => {
  it("extracts only the surrounding sentence containing the selection", () => {
    const text = "First sentence here. Technology has become ubiquitous today. Third sentence.";
    const start = text.indexOf("ubiquitous");
    const end = start + "ubiquitous".length;

    expect(extractSentenceFromText(text, start, end)).toBe(
      "Technology has become ubiquitous today.",
    );
  });

  it("resolves the right sentence when the same word appears twice", () => {
    const text = "The cat slept on the mat. Later, the cat chased a leaf.";
    const secondCat = text.lastIndexOf("cat");

    expect(extractSentenceFromText(text, secondCat, secondCat + 3)).toBe(
      "Later, the cat chased a leaf.",
    );
  });

  it("does not split on abbreviations or decimal numbers", () => {
    const text =
      "Intro line. Dr. Smith measured 3.14 units (e.g. for calibration) before leaving. Final line.";
    const start = text.indexOf("calibration");

    expect(extractSentenceFromText(text, start, start + "calibration".length)).toBe(
      "Dr. Smith measured 3.14 units (e.g. for calibration) before leaving.",
    );
  });

  it("clamps overly long run-on sentences around the selected word", () => {
    const lead = "alpha ".repeat(40);
    const tail = " omega".repeat(40);
    const text = `${lead}serendipity${tail}.`;
    const start = text.indexOf("serendipity");

    const extracted = extractSentenceFromText(text, start, start + "serendipity".length, 100);
    expect(extracted.length).toBeLessThanOrEqual(105);
    expect(extracted).toContain("serendipity");
    expect(extracted.startsWith("…")).toBe(true);
    expect(extracted.endsWith("…")).toBe(true);
  });
});

describe("DOM selection & sentence extraction", () => {
  it("extracts context across inline markup elements", () => {
    document.body.innerHTML = `<article><p>Reading carefully helps. A <em>moment of <strong>serendipity</strong></em> changes everything. Keep going.</p></article>`;
    const strong = document.querySelector("strong")!;
    const textNode = strong.firstChild!;
    const range = document.createRange();
    range.setStart(textNode, 0);
    range.setEnd(textNode, "serendipity".length);

    expect(extractSentenceContext(range)).toBe("A moment of serendipity changes everything.");
  });

  it("ignores selections inside input, textarea, and contenteditable elements", () => {
    document.body.innerHTML = `
      <input type="text" value="eloquent" />
      <div id="editor" contenteditable="true">Some editable text</div>
      <p id="plain">Plain text</p>
    `;
    const input = document.querySelector("input")!;
    const editor = document.querySelector("#editor")!;
    const plain = document.querySelector("#plain")!;

    expect(isEditableTarget(input)).toBe(true);
    expect(isEditableTarget(editor.firstChild)).toBe(true);
    expect(isEditableTarget(plain.firstChild)).toBe(false);
  });

  it("captures word, context sentence, and rect from window selection", () => {
    document.body.innerHTML = `<p id="p">First thought. This captures <span id="w">ephemeral</span> beauty cleanly. End.</p>`;
    const wordEl = document.querySelector("#w")!;
    const range = document.createRange();
    range.selectNodeContents(wordEl);
    range.getBoundingClientRect = () =>
      ({
        left: 120,
        top: 80,
        right: 190,
        bottom: 100,
        width: 70,
        height: 20,
        x: 120,
        y: 80,
        toJSON: () => ({}),
      }) as DOMRect;

    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);

    const capture = getSelectionCapture(document);
    expect(capture).not.toBeNull();
    expect(capture?.word).toBe("ephemeral");
    expect(capture?.context).toBe("This captures ephemeral beauty cleanly.");
    expect(capture?.rect.left).toBe(120);
  });
});
