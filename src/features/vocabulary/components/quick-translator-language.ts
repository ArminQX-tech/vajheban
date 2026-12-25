export type TranslationDirection = "auto" | "en-fa" | "fa-en";

/** Persian/Arabic Unicode ranges (Arabic, Supplement, Extended-A, Presentation Forms). */
const PERSIAN_SCRIPT_PATTERN =
  /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const PERSIAN_SCRIPT_GLOBAL = new RegExp(PERSIAN_SCRIPT_PATTERN.source, "g");
const LATIN_SCRIPT_GLOBAL = /[A-Za-z]/g;

/** Detect if text contains Persian/Arabic script. */
export function containsPersianScript(text: string): boolean {
  return PERSIAN_SCRIPT_PATTERN.test(text);
}

/** Detect if text contains Latin/English letters. */
export function containsLatinScript(text: string): boolean {
  return /[a-zA-Z]/.test(text);
}

function countMatches(text: string, pattern: RegExp): number {
  return (text.match(pattern) ?? []).length;
}

/**
 * Determine source and target languages based on direction and text.
 * Explicit directions (en-fa / fa-en) are always honored — auto-detection only
 * runs in "auto" mode, where it compares Persian/Arabic vs Latin character
 * counts so a Persian sentence containing an English word still goes FA→EN.
 */
export function resolveLanguages(
  text: string,
  direction: TranslationDirection,
): { sourceLang: "en" | "fa"; targetLang: "en" | "fa" } {
  if (direction === "en-fa") {
    return { sourceLang: "en", targetLang: "fa" };
  }
  if (direction === "fa-en") {
    return { sourceLang: "fa", targetLang: "en" };
  }

  const persianCount = countMatches(text, PERSIAN_SCRIPT_GLOBAL);
  const latinCount = countMatches(text, LATIN_SCRIPT_GLOBAL);

  if (persianCount > 0 && persianCount > latinCount) {
    return { sourceLang: "fa", targetLang: "en" };
  }
  // Default to EN→FA for Latin, mixed-with-Latin-majority, or letterless text.
  return { sourceLang: "en", targetLang: "fa" };
}

/** Get display label for direction. */
export function getDirectionLabel(direction: TranslationDirection): string {
  switch (direction) {
    case "en-fa":
      return "EN → FA";
    case "fa-en":
      return "FA → EN";
    default:
      return "Auto";
  }
}
