import { describe, expect, it, vi } from "vitest";

import {
  DICTIONARY_API_BASE,
  isSingleWordLookupCandidate,
  lookupDictionaryDetails,
  parseDictionaryEntry,
} from "./dictionary";

function jsonResponse(payload: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
  } as unknown as Response;
}

describe("dictionary lookup", () => {
  it("parses phonetic, audio, and part of speech from a dictionary entry", () => {
    expect(
      parseDictionaryEntry([
        {
          word: "resilience",
          phonetic: "/rɪˈzɪliəns/",
          phonetics: [
            { text: "/rɪˈzɪliəns/", audio: "" },
            { text: "", audio: "https://api.dictionaryapi.dev/media/resilience.mp3" },
          ],
          meanings: [{ partOfSpeech: "noun" }],
        },
      ]),
    ).toEqual({
      partOfSpeech: "noun",
      pronunciation: "/rɪˈzɪliəns/",
      audioUrl: "https://api.dictionaryapi.dev/media/resilience.mp3",
    });
  });

  it("fills missing pieces from later entries and ignores malformed values", () => {
    expect(
      parseDictionaryEntry([
        { phonetic: "", phonetics: [{ text: "", audio: "javascript:alert(1)" }] },
        {
          phonetics: [{ text: "/ˈkændər/", audio: "not a url" }],
          meanings: [{ partOfSpeech: "" }, { partOfSpeech: "adjective" }],
        },
      ]),
    ).toEqual({
      partOfSpeech: "adjective",
      pronunciation: "/ˈkændər/",
      audioUrl: null,
    });

    expect(parseDictionaryEntry({})).toBeNull();
    expect(parseDictionaryEntry([])).toBeNull();
  });

  it("only looks up single words", () => {
    expect(isSingleWordLookupCandidate("resilience")).toBe(true);
    expect(isSingleWordLookupCandidate("well-being")).toBe(true);
    expect(isSingleWordLookupCandidate("serendipity,")).toBe(false);
    expect(isSingleWordLookupCandidate("two words")).toBe(false);
    expect(isSingleWordLookupCandidate("")).toBe(false);
  });

  it("requests the free dictionary API and returns parsed details", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse([
        {
          phonetic: "/kændər/",
          phonetics: [{ text: "/kændər/", audio: "https://example.com/candor.mp3" }],
          meanings: [{ partOfSpeech: "noun" }],
        },
      ]),
    );

    await expect(
      lookupDictionaryDetails(" Candor ", { fetchImpl: fetchImpl as unknown as typeof fetch }),
    ).resolves.toEqual({
      partOfSpeech: "noun",
      pronunciation: "/kændər/",
      audioUrl: "https://example.com/candor.mp3",
    });
    expect(fetchImpl).toHaveBeenCalledWith(
      `${DICTIONARY_API_BASE}/Candor`,
      expect.objectContaining({ method: "GET" }),
    );
  });

  it("skips multi-word lookups and tolerates HTTP or network failures", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({}, 404));
    await expect(
      lookupDictionaryDetails("two words", { fetchImpl: fetchImpl as unknown as typeof fetch }),
    ).resolves.toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();

    await expect(
      lookupDictionaryDetails("Candor", { fetchImpl: fetchImpl as unknown as typeof fetch }),
    ).resolves.toBeNull();

    const failingFetch = vi.fn(async () => {
      throw new Error("offline");
    });
    const onError = vi.fn();
    await expect(
      lookupDictionaryDetails("Candor", {
        fetchImpl: failingFetch as unknown as typeof fetch,
        onError,
      }),
    ).resolves.toBeNull();
    expect(onError).toHaveBeenCalled();
  });
});
