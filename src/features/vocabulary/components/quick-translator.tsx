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

type TranslationDirection = "auto" | "en-fa" | "fa-en";

type QuickTranslatorProps = {
  proxyUrl?: string | undefined;
  audioEnabled?: boolean;
  onSaveWord?: (word: string, translation: string) => void;
};

/** Detect if text contains Persian/Arabic script. */
function containsPersianScript(text: string): boolean {
  // Persian/Arabic Unicode range: \u0600-\u06FF, \u0750-\u077F, \uFB50-\uFDFF, \uFE70-\uFEFF
  return /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text);
}

/** Detect if text is primarily Latin/English. */
function containsLatinScript(text: string): boolean {
  return /[a-zA-Z]/.test(text);
}

/** Determine source and target languages based on direction and text. */
function resolveLanguages(
  text: string,
  direction: TranslationDirection,
): { sourceLang: string; targetLang: string } {
  if (direction === "en-fa") {
    return { sourceLang: "en", targetLang: "fa" };
  }
  if (direction === "fa-en") {
    return { sourceLang: "fa", targetLang: "en" };
  }
  // Auto-detect
  const hasPersian = containsPersianScript(text);
  const hasLatin = containsLatinScript(text);

  if (hasPersian && !hasLatin) {
    return { sourceLang: "fa", targetLang: "en" };
  }
  // Default to EN→FA for Latin or mixed text
  return { sourceLang: "en", targetLang: "fa" };
}

/** Get display label for direction. */
function getDirectionLabel(direction: TranslationDirection): string {
  switch (direction) {
    case "en-fa":
      return "EN → FA";
    case "fa-en":
      return "FA → EN";
    default:
      return "Auto";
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
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const installIdRef = useRef<string | null>(null);

  // Get install ID on mount
  useEffect(() => {
    const { area } = resolveStorageArea();
    getOrCreateInstallId(area)
      .then((id) => {
        installIdRef.current = id;
      })
      .catch(() => {
        // Ignore errors
      });
  }, []);

  const translate = useCallback(async () => {
    const text = input.trim();
    if (!text) {
      toast.error("Enter some text to translate");
      return;
    }

    setIsLoading(true);
    setOutput("");

    try {
      const { sourceLang, targetLang } = resolveLanguages(text, direction);
      setLastSourceLang(sourceLang);

      const endpoint = (proxyUrl || DEFAULT_TRANSLATION_PROXY_URL).replace(/\/+$/, "");
      const url = endpoint.endsWith("/api/translate") ? endpoint : `${endpoint}/api/translate`;

      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (installIdRef.current) {
        headers["X-Client-Id"] = installIdRef.current;
      }

      const response = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify({
          text,
          sourceLang,
          targetLang,
        }),
      });

      if (!response.ok) {
        const errorData = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(errorData.error || `HTTP ${response.status}`);
      }

      const data = (await response.json()) as { translation?: string };
      if (data.translation) {
        setOutput(data.translation);
      } else {
        toast.error("No translation received");
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Translation failed";
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  }, [input, direction, proxyUrl]);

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
      // If auto, detect current and swap
      const { sourceLang } = resolveLanguages(input, d);
      return sourceLang === "en" ? "fa-en" : "en-fa";
    });
    // Also swap input/output if we have both
    if (output) {
      setInput(output);
      setOutput(input);
    }
  }, [input, output]);

  const clearInput = useCallback(() => {
    setInput("");
    setOutput("");
    textareaRef.current?.focus();
  }, []);

  const copyOutput = useCallback(() => {
    if (!output) return;
    navigator.clipboard
      .writeText(output)
      .then(() => toast.success("Copied to clipboard"))
      .catch(() => toast.error("Failed to copy"));
  }, [output]);

  const pronounce = useCallback(() => {
    // Pronounce the English text (input if EN→FA, output if FA→EN)
    const { sourceLang } = resolveLanguages(input, direction);
    const textToSpeak = sourceLang === "en" ? input : output;

    if (!textToSpeak.trim()) {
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
    const utterance = new SpeechSynthesisUtterance(textToSpeak.trim());
    utterance.lang = "en-US";
    utterance.rate = 0.85;
    window.speechSynthesis.speak(utterance);
  }, [input, output, direction, audioEnabled]);

  const saveWord = useCallback(() => {
    if (!input.trim() || !output.trim() || !onSaveWord) return;
    onSaveWord(input.trim(), output.trim());
  }, [input, output, onSaveWord]);

  // Check if we can pronounce (have English text)
  const canPronounce = lastSourceLang === "en" ? !!input.trim() : !!output.trim();

  return (
    <div className="quick-translator">
      <div className="qt-header">
        <Languages size={14} />
        <span>Quick Translator</span>
        <Select value={direction} onValueChange={(v) => setDirection(v as TranslationDirection)}>
          <SelectTrigger className="qt-direction-select">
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
            <Button variant="ghost" size="icon" className="qt-swap" onClick={swapDirection}>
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
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Enter text to translate..."
          className="qt-input"
          dir={containsPersianScript(input) ? "rtl" : "ltr"}
        />
        {input && (
          <Button variant="ghost" size="icon" className="qt-clear" onClick={clearInput}>
            <X size={14} />
          </Button>
        )}
      </div>

      <Button
        size="sm"
        className="qt-translate-btn"
        onClick={() => void translate()}
        disabled={isLoading || !input.trim()}
      >
        {isLoading ? (
          <>
            <Loader2 size={14} className="animate-spin" />
            Translating...
          </>
        ) : (
          <>
            Translate
            <span className="qt-shortcut">Ctrl+Enter</span>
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
                <Button variant="ghost" size="icon" onClick={copyOutput}>
                  <Copy size={14} />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Copy</TooltipContent>
            </Tooltip>
            {canPronounce && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon" onClick={pronounce}>
                    <Volume2 size={14} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Pronounce English</TooltipContent>
              </Tooltip>
            )}
            {onSaveWord && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon" onClick={saveWord}>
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
