import { describe, expect, it } from "vitest";
import { exportVocabulary, filterWords, priorities, sampleWords, selectedWord } from "./vocabulary";
describe("Vocabulary rules", () => {
  it("maps Anki front to word and sentence", () => {
    expect(exportVocabulary([selectedWord], "tsv").split("\n")[2]?.split("\t")[0]).toBe(
      "Ubiquitous<br>Technology has become ubiquitous in our everyday lives.",
    );
  });
  it("maps Anki back to Persian translation and POS", () => {
    expect(exportVocabulary([selectedWord], "tsv").split("\n")[2]?.split("\t")[1]).toBe(
      "همه‌جا حاضر، فراگیر<br>(adj.)",
    );
  });
  it("supports three priority labels", () => {
    expect(priorities.map((p) => [p.value, p.label])).toEqual([
      ["urgent", "حیاتی"],
      ["medium", "متوسط"],
      ["normal", "عادی"],
    ]);
  });
  it("combines multiple priority filters", () => {
    expect(filterWords(sampleWords, "", ["urgent", "medium"]).map((w) => w.word)).toEqual([
      "Serendipity",
      "Resilience",
      "Eloquent",
      "Pragmatic",
    ]);
  });
  it("searches Persian translations", () => {
    expect(filterWords(sampleWords, "تاب‌آوری", []).map((w) => w.word)).toEqual(["Resilience"]);
  });
  it("exports all vocabulary as JSON", () => {
    expect(JSON.parse(exportVocabulary(sampleWords, "json"))).toEqual(sampleWords);
  });
  it("exports valid quoted CSV fields", () => {
    expect(
      exportVocabulary([{ ...selectedWord, context: 'A "word", in context.' }], "csv"),
    ).toContain('"A ""word"", in context."');
  });
});
