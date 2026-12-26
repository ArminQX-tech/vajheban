import { useState, useCallback, useRef, useEffect } from "react";
import { ArrowRightLeft, Copy, Loader2, Volume2, Plus, X, Languages } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

import { DEFAULT_TRANSLATION_PROXY_URL } from "@/extension/translation";
import { getOrCreateInstallId, resolveStorageArea } from "@/features/vocabulary/storage";

import {
  containsPersianScript,
  getDirectionLabel,
  resolveLanguages,
  type TranslationDirection,
} from "./quick-translator-language";

type QuickTranslatorProps = {
  proxyUrl?: string | undefined;
  audioEnabled?: boolean;
  onSaveWord?: (word: string, translation: string) => void;
};

const MYMEMORY_ENDPOINT = "https://api.mymemory.translated.net/get";
// The proxy allows its upstream 15s; wait a little longer than that.
const PROXY_TIMEOUT_MS = 18_000;
const MYMEMORY_TIMEOUT_MS = 6_000;
/** The proxy rejects longer input; surface the limit instead of failing. */
const MAX_INPUT_LENGTH = 500;

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) =>
      String.fromCharCode(Number.parseInt(code, 16)),
    );
}

function normalizeTranslation(raw: unknown, sourceText: string): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = decodeHtmlEntities(raw)
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/^\s*<think>[\s\S]*$/i, "")
    .trim();
  if (!cleaned) return null;
  if (/MYMEMORY WARNING|QUERY LENGTH LIMIT|INVALID LANGUAGE|NO QUERY SPECIFIED/i.test(cleaned)) {
    return null;
  }
  // An echoed input is not a translation; let the next provider try.
  if (cleaned.toLowerCase() === sourceText.trim().toLowerCase()) return null;
  return cleaned;
}

function buildProxyEndpoint(proxyUrl: string | undefined): string {
  const endpoint = (proxyUrl || DEFAULT_TRANSLATION_PROXY_URL).trim().replace(/\/+$/, "");
  return endpoint.endsWith("/api/translate") ? endpoint : `${endpoint}/api/translate`;
}

/** Keyless fallback so FA→EN keeps working when the proxy/upstream fails. */
async function requestMyMemoryTranslation(
  text: string,
  sourceLang: string,
  targetLang: string,
  fetchImpl: typeof fetch,
): Promise<string | null> {
  const url =
    `${MYMEMORY_ENDPOINT}?q=${encodeURIComponent(text)}` +
    `&langpair=${encodeURIComponent(sourceLang)}|${encodeURIComponent(targetLang)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), MYMEMORY_TIMEOUT_MS);
  try {
    const response = await fetchImpl(url, { signal: controller.signal });
    if (!response.ok) return null;
    const payload = (await response.json()) as {
      responseData?: { translatedText?: unknown };
    };
    return normalizeTranslation(payload.responseData?.translatedText, text);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function requestProxyTranslation(options: {
  endpoint: string;
  text: string;
  sourceLang: string;
  targetLang: string;
  clientId: string | null;
  fetchImpl: typeof fetch;
}): Promise<{ translation: string | null; error?: string }> {
  const { endpoint, text, sourceLang, targetLang, clientId, fetchImpl } = options;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (clientId) {
    // Anonymous install ID only — no personal data.
    headers["X-Client-Id"] = clientId;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROXY_TIMEOUT_MS);
  try {
    const response = await fetchImpl(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({ text, sourceLang, targetLang }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errorData = (await response.json().catch(() => ({}))) as { error?: string };
      return { translation: null, error: errorData.error || `HTTP ${response.status}` };
    }

    const data = (await response.json()) as { translation?: unknown };
    return { translation: normalizeTranslation(data.translation, text) };
  } catch (error) {
    return {
      translation: null,
      error: error instanceof Error ? error.message : "Translation failed",
    };
  } finally {
    clearTimeout(timer);
  }
}

export function QuickTranslator({
  proxyUrl,
  audioEnabled = true,
  onSaveWord,
}: QuickTranslatorProps) {
  const [input, setInput] = useState("");
  const [output, setOutput] = useState("");
  const [direction, setDirection] = useState<TranslationDirection>("auto");
  const [isLoading, setIsLoading] = useState(false);
  const [lastSourceLang, setLastSourceLang] = useState<string | null>(null);
  // Exact pair that produced the visible output; Save/pronounce use this
  // snapshot so editing the input afterwards cannot save a mismatched pair.
  const [lastTranslation, setLastTranslation] = useState<{
    input: string;
    output: string;
    sourceLang: string;
  } | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const installIdRef = useRef<string | null>(null);

  // Warm the anonymous install ID on mount; translate() also awaits it lazily.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const { area } = resolveStorageArea();
        const id = await getOrCreateInstallId(area);
        if (!cancelled) installIdRef.current = id;
      } catch {
        // Ignore storage errors — analytics ID is optional.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const ensureInstallId = useCallback(async (): Promise<string | null> => {
    if (installIdRef.current) return installIdRef.current;
    try {
      const { area } = resolveStorageArea();
      const id = await getOrCreateInstallId(area);
      installIdRef.current = id;
      return id;
    } catch {
      return null;
    }
  }, []);

  const translate = useCallback(async () => {
    const text = input.trim();
    if (!text) {
      toast.error("Enter some text to translate");
      return;
    }
    if (text.length > MAX_INPUT_LENGTH) {
      toast.error(`Text is too long (max ${MAX_INPUT_LENGTH} characters)`);
      return;
    }

    setIsLoading(true);
    setOutput("");

    const { sourceLang, targetLang } = resolveLanguages(text, direction);
    setLastSourceLang(sourceLang);

    try {
      const fetchImpl: typeof fetch | undefined =
        typeof fetch === "function" ? fetch.bind(globalThis) : undefined;
      if (!fetchImpl) {
        toast.error("Translation is unavailable in this browser");
        return;
      }

      const endpoint = buildProxyEndpoint(proxyUrl);
      const clientId = await ensureInstallId();

      const proxyResult = await requestProxyTranslation({
        endpoint,
        text,
        sourceLang,
        targetLang,
        clientId,
        fetchImpl,
      });

      if (proxyResult.translation) {
        setOutput(proxyResult.translation);
        setLastTranslation({ input: text, output: proxyResult.translation, sourceLang });
        return;
      }

      // The proxy/upstream failed, timed out, or echoed the input. Fall back to
      // keyless MyMemory in the same direction (never skipping FA→EN).
      const fallback = await requestMyMemoryTranslation(text, sourceLang, targetLang, fetchImpl);
      if (fallback) {
        setOutput(fallback);
        setLastTranslation({ input: text, output: fallback, sourceLang });
        return;
      }

      toast.error(proxyResult.error || "Translation failed");
    } finally {
      setIsLoading(false);
    }
  }, [input, direction, proxyUrl, ensureInstallId]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        void translate();
      }
    },
    [translate],
  );

  const swapDirection = useCallback(() => {
    setDirection((d) => {
      if (d === "en-fa") return "fa-en";
      if (d === "fa-en") return "en-fa";
      // If auto, detect current and swap.
      const { sourceLang } = resolveLanguages(input, d);
      return sourceLang === "en" ? "fa-en" : "en-fa";
    });
    // Also swap input/output if we have both.
    if (output) {
      setInput(output);
      setOutput(input);
      setLastSourceLang((lang) => (lang === "en" ? "fa" : lang === "fa" ? "en" : lang));
      setLastTranslation((prev) =>
        prev
          ? {
              input: prev.output,
              output: prev.input,
              sourceLang: prev.sourceLang === "en" ? "fa" : "en",
            }
          : prev,
      );
    }
  }, [input, output]);

  const clearInput = useCallback(() => {
    setInput("");
    setOutput("");
    setLastTranslation(null);
    setLastSourceLang(null);
    textareaRef.current?.focus();
  }, []);

  const copyOutput = useCallback(() => {
    if (!output) return;
    navigator.clipboard
      .writeText(output)
      .then(() => toast.success("Copied to clipboard"))
      .catch(() => toast.error("Failed to copy"));
  }, [output]);

  // English text for pronunciation: input when EN→FA, output when FA→EN.
  const englishText = lastTranslation
    ? lastTranslation.sourceLang === "en"
      ? lastTranslation.input
      : lastTranslation.output
    : "";
  const canPronounce = englishText.length > 0;

  const pronounce = useCallback(() => {
    if (!englishText) {
      toast.error("No English text to pronounce");
      return;
    }

    if (!audioEnabled) {
      toast("Pronunciation is turned off in settings.");
      return;
    }

    if (!("speechSynthesis" in window)) {
      toast.error("Pronunciation unavailable in this browser");
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(englishText);
    utterance.lang = "en-US";
    utterance.rate = 0.85;
    window.speechSynthesis.speak(utterance);
  }, [englishText, audioEnabled]);

  const saveWord = useCallback(() => {
    if (!lastTranslation || !onSaveWord) return;
    // VocaVault stores the English word alongside its Persian meaning.
    if (lastTranslation.sourceLang === "en") {
      onSaveWord(lastTranslation.input, lastTranslation.output);
    } else {
      onSaveWord(lastTranslation.output, lastTranslation.input);
    }
  }, [lastTranslation, onSaveWord]);

  return (
    <div className="quick-translator" onKeyDown={handleKeyDown}>
      <div className="qt-header">
        <Languages size={14} />
        <span>Quick Translator</span>
        <Select value={direction} onValueChange={(v) => setDirection(v as TranslationDirection)}>
          <SelectTrigger className="qt-direction-select" aria-label="Translation direction">
            <SelectValue>{getDirectionLabel(direction)}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="auto">Auto-detect</SelectItem>
            <SelectItem value="en-fa">English → Persian</SelectItem>
            <SelectItem value="fa-en">Persian → English</SelectItem>
          </SelectContent>
        </Select>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="qt-swap"
              onClick={swapDirection}
              aria-label="Swap translation direction"
            >
              <ArrowRightLeft size={14} />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Swap direction</TooltipContent>
        </Tooltip>
      </div>

      <div className="qt-input-container">
        <Textarea
          ref={textareaRef}
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            // The visible output belongs to the previous input; drop it so
            // it can never be copied/saved against edited text.
            setOutput("");
            setLastTranslation(null);
            setLastSourceLang(null);
          }}
          placeholder="Enter text to translate..."
          className="qt-input"
          dir={containsPersianScript(input) ? "rtl" : "ltr"}
          aria-label="Text to translate"
        />
        {input && (
          <Button
            variant="ghost"
            size="icon"
            className="qt-clear"
            onClick={clearInput}
            aria-label="Clear text"
          >
            <X size={14} />
          </Button>
        )}
      </div>
      <div className="qt-char-count" aria-live="polite">
        {input.trim().length}/{MAX_INPUT_LENGTH}
        {input.trim().length > MAX_INPUT_LENGTH ? " — too long to translate" : ""}
      </div>

      <Button
        size="sm"
        className="qt-translate-btn"
        onClick={() => void translate()}
        disabled={isLoading || !input.trim() || input.trim().length > MAX_INPUT_LENGTH}
        aria-label="Translate"
      >
        {isLoading ? (
          <>
            <Loader2 size={14} className="animate-spin" />
            Translating...
          </>
        ) : (
          <>
            Translate
            <span className="qt-shortcut">Ctrl/⌘+Enter</span>
          </>
        )}
      </Button>

      {output && (
        <div className="qt-output">
          <div
            className="qt-output-text"
            dir={lastSourceLang === "en" ? "rtl" : "ltr"}
            lang={lastSourceLang === "en" ? "fa" : "en"}
          >
            {output}
          </div>
          <div className="qt-output-actions">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={copyOutput}
                  aria-label="Copy translation"
                >
                  <Copy size={14} />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Copy</TooltipContent>
            </Tooltip>
            {canPronounce && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={pronounce}
                    aria-label="Pronounce English"
                  >
                    <Volume2 size={14} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Pronounce English</TooltipContent>
              </Tooltip>
            )}
            {onSaveWord && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={saveWord}
                    aria-label="Save to VocaVault"
                  >
                    <Plus size={14} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Save to VocaVault</TooltipContent>
              </Tooltip>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
