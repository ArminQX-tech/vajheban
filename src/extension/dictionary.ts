export const DICTIONARY_API_BASE = "https://api.dictionaryapi.dev/api/v2/entries/en";
export const DICTIONARY_TIMEOUT_MS = 2500;
const MAX_LOOKUP_WORD_LENGTH = 64;

export type DictionaryDetails = {
  partOfSpeech: string | null;
  pronunciation: string | null;
  audioUrl: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function normalizeText(value: unknown): string {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
}

function normalizeAudioUrl(value: unknown): string | null {
  const raw = normalizeText(value);
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") return parsed.href;
  } catch {
    return null;
  }
  return null;
}

/** Dictionary lookups are only useful for a single English word (no phrases). */
export function isSingleWordLookupCandidate(word: string): boolean {
  const normalized = normalizeText(word);
  if (!normalized || normalized.length > MAX_LOOKUP_WORD_LENGTH) return false;
  if (/\s/.test(normalized)) return false;
  return /^[\p{L}][\p{L}'’-]*$/u.test(normalized);
}

/**
 * Extract the first usable pronunciation, audio URL, and part of speech from
 * the free dictionaryapi.dev response shape. Missing pieces stay null.
 */
export function parseDictionaryEntry(payload: unknown): DictionaryDetails | null {
  if (!Array.isArray(payload)) return null;

  let partOfSpeech = "";
  let pronunciation = "";
  let audioUrl = "";

  for (const entry of payload) {
    if (!isRecord(entry)) continue;

    if (!pronunciation) {
      pronunciation = normalizeText(entry["phonetic"]);
    }

    const phonetics = entry["phonetics"];
    if (Array.isArray(phonetics)) {
      for (const phonetic of phonetics) {
        if (!isRecord(phonetic)) continue;
        if (!pronunciation) {
          pronunciation = normalizeText(phonetic["text"]);
        }
        if (!audioUrl) {
          audioUrl = normalizeAudioUrl(phonetic["audio"]) ?? "";
        }
      }
    }

    if (!partOfSpeech) {
      const meanings = entry["meanings"];
      if (Array.isArray(meanings)) {
        for (const meaning of meanings) {
          if (!isRecord(meaning)) continue;
          const candidate = normalizeText(meaning["partOfSpeech"]);
          if (candidate) {
            partOfSpeech = candidate;
            break;
          }
        }
      }
    }
  }

  if (!partOfSpeech && !pronunciation && !audioUrl) return null;
  return {
    partOfSpeech: partOfSpeech || null,
    pronunciation: pronunciation || null,
    audioUrl: audioUrl || null,
  };
}

export async function lookupDictionaryDetails(
  word: string,
  options: {
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
    onError?: (message: string, error: unknown) => void;
  } = {},
): Promise<DictionaryDetails | null> {
  const normalized = normalizeText(word);
  if (!isSingleWordLookupCandidate(normalized)) return null;

  const fetchImpl =
    options.fetchImpl ?? (typeof fetch === "function" ? fetch.bind(globalThis) : undefined);
  if (!fetchImpl) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? DICTIONARY_TIMEOUT_MS);
  try {
    const response = await fetchImpl(`${DICTIONARY_API_BASE}/${encodeURIComponent(normalized)}`, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as unknown;
    return parseDictionaryEntry(payload);
  } catch (error) {
    options.onError?.("dictionary lookup failed", error);
    return null;
  } finally {
    clearTimeout(timer);
  }
}
