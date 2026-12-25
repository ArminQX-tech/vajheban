import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TooltipProvider } from "@/components/ui/tooltip";

import { QuickTranslator } from "./quick-translator";
import { resolveLanguages, type TranslationDirection } from "./quick-translator-language";

function jsonResponse(payload: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
  } as unknown as Response;
}

function renderTranslator(
  props: {
    onSaveWord?: (word: string, translation: string) => void;
    proxyUrl?: string;
    audioEnabled?: boolean;
  } = {},
) {
  return render(
    <TooltipProvider>
      <QuickTranslator {...props} />
    </TooltipProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

describe("quick translator language detection", () => {
  it("auto-detects Persian/Arabic script as FA→EN and Latin as EN→FA", () => {
    expect(resolveLanguages("سلام دنیا", "auto")).toEqual({ sourceLang: "fa", targetLang: "en" });
    expect(resolveLanguages("مرحبا", "auto")).toEqual({ sourceLang: "fa", targetLang: "en" });
    expect(resolveLanguages("Hello world", "auto")).toEqual({
      sourceLang: "en",
      targetLang: "fa",
    });
  });

  it("picks the dominant script in mixed Persian/English text", () => {
    // Mostly Persian with one English word → Persian source.
    expect(resolveLanguages("این یک واژه English است", "auto")).toEqual({
      sourceLang: "fa",
      targetLang: "en",
    });
    // Mostly English with one Persian word → English source.
    expect(resolveLanguages("The Persian word سلام means hello", "auto")).toEqual({
      sourceLang: "en",
      targetLang: "fa",
    });
  });

  it("always honors explicit directions, even when the script disagrees", () => {
    for (const direction of ["en-fa", "fa-en"] as TranslationDirection[]) {
      const expected =
        direction === "en-fa"
          ? { sourceLang: "en", targetLang: "fa" }
          : { sourceLang: "fa", targetLang: "en" };
      expect(resolveLanguages("Hello", direction)).toEqual(expected);
      expect(resolveLanguages("سلام", direction)).toEqual(expected);
      expect(resolveLanguages("", direction)).toEqual(expected);
    }
  });
});

describe("QuickTranslator", () => {
  it("sends FA→EN requests with sourceLang fa and shows copy/pronounce/save actions", async () => {
    const spoken: string[] = [];
    vi.stubGlobal(
      "SpeechSynthesisUtterance",
      class {
        text: string;
        lang = "";
        rate = 1;
        constructor(text: string) {
          this.text = text;
        }
      },
    );
    const speak = vi.fn((utterance: { text: string }) => spoken.push(utterance.text));
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      writable: true,
      value: { cancel: vi.fn(), speak },
    });

    const onSaveWord = vi.fn();
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      jsonResponse({ translation: "Hello" }),
    );
    vi.stubGlobal("fetch", fetchMock);

    renderTranslator({ onSaveWord });
    const textarea = screen.getByLabelText("Text to translate");
    fireEvent.change(textarea, { target: { value: "سلام" } });
    fireEvent.click(screen.getByRole("button", { name: "Translate" }));

    expect(await screen.findByText("Hello")).toBeInTheDocument();
    const [, init] = fetchMock.mock.calls[0]!;
    const body = JSON.parse(String((init as RequestInit | undefined)?.body)) as {
      text: string;
      sourceLang: string;
      targetLang: string;
    };
    expect(body).toMatchObject({ text: "سلام", sourceLang: "fa", targetLang: "en" });

    // Anonymous install ID is sent for proxy analytics, never personal data.
    const headers = (init as RequestInit).headers as Record<string, string>;
    expect(headers["X-Client-Id"]).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );

    expect(screen.getByRole("button", { name: "Copy translation" })).toBeInTheDocument();
    const pronounce = screen.getByRole("button", { name: "Pronounce English" });
    fireEvent.click(pronounce);
    expect(spoken).toEqual(["Hello"]);

    fireEvent.click(screen.getByRole("button", { name: "Save to VocaVault" }));
    expect(onSaveWord).toHaveBeenCalledWith("Hello", "سلام");
  });

  it("does not skip FA→EN when the proxy fails; falls back to MyMemory", async () => {
    const calls: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      calls.push(url);
      if (url.includes("mymemory")) {
        return jsonResponse({ responseData: { translatedText: "Peace" } });
      }
      return jsonResponse({ error: "Upstream service unavailable" }, 502);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderTranslator();
    fireEvent.change(screen.getByLabelText("Text to translate"), { target: { value: "صلح" } });
    fireEvent.click(screen.getByRole("button", { name: "Translate" }));

    expect(await screen.findByText("Peace")).toBeInTheDocument();
    expect(calls).toHaveLength(2);
    expect(calls[0]).toContain("/api/translate");
    expect(calls[1]).toContain("api.mymemory.translated.net");
    expect(calls[1]).toContain("langpair=fa|en");
  });

  it("swaps from auto into explicit FA→EN and honors it for Persian input", async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      jsonResponse({ translation: "Good morning" }),
    );
    vi.stubGlobal("fetch", fetchMock);

    renderTranslator();
    fireEvent.click(screen.getByRole("button", { name: "Swap translation direction" }));
    fireEvent.change(screen.getByLabelText("Text to translate"), { target: { value: "صبح بخیر" } });
    fireEvent.click(screen.getByRole("button", { name: "Translate" }));

    expect(await screen.findByText("Good morning")).toBeInTheDocument();
    const body = JSON.parse(
      String((fetchMock.mock.calls[0]?.[1] as RequestInit | undefined)?.body),
    ) as { sourceLang: string; targetLang: string };
    expect(body.sourceLang).toBe("fa");
    expect(body.targetLang).toBe("en");
  });

  it("supports Ctrl+Enter and the Clear button", async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      jsonResponse({ translation: "سلام" }),
    );
    vi.stubGlobal("fetch", fetchMock);

    renderTranslator();
    const textarea = screen.getByLabelText("Text to translate");
    fireEvent.change(textarea, { target: { value: "Hello" } });
    fireEvent.keyDown(textarea, { key: "Enter", ctrlKey: true });

    expect(await screen.findByText("سلام")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Clear text" }));
    await waitFor(() => {
      expect((textarea as HTMLTextAreaElement).value).toBe("");
    });
    expect(screen.queryByText("سلام")).not.toBeInTheDocument();
  });
});
