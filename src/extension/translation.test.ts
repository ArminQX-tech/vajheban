import { describe, expect, it, vi } from "vitest";

import { createMemoryArea } from "@/features/vocabulary/storage";

import {
  buildChatCompletionsUrl,
  cleanTranslationText,
  createProxyProvider,
  createTranslationProviders,
  createTranslator,
  type ChatCompletionsProviderConfig,
} from "./translation";

function jsonResponse(payload: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
  } as unknown as Response;
}

function chatEntry(
  overrides: Partial<ChatCompletionsProviderConfig> = {},
): ChatCompletionsProviderConfig {
  return {
    id: "router-a",
    endpoint: "https://a.example/v1",
    model: "free-model",
    apiKey: "test-key",
    ...overrides,
  };
}

function chatResponse(content: string): Response {
  return jsonResponse({ choices: [{ message: { role: "assistant", content } }] });
}

const myMemoryResponse = () =>
  jsonResponse({ responseData: { translatedText: "تاب‌آوری" }, responseStatus: 200 });

describe("chat-completions helpers", () => {
  it("appends /chat/completions to a base URL exactly once", () => {
    expect(buildChatCompletionsUrl("https://router.example/v1/")).toBe(
      "https://router.example/v1/chat/completions",
    );
    expect(buildChatCompletionsUrl("https://router.example/v1/chat/completions")).toBe(
      "https://router.example/v1/chat/completions",
    );
    expect(buildChatCompletionsUrl("   ")).toBe("");
  });

  it("cleans quotes, labels, and fenced blocks from a model reply", () => {
    expect(cleanTranslationText('  "تاب‌آوری"  ')).toBe("تاب‌آوری");
    expect(cleanTranslationText("Persian: تاب‌آوری")).toBe("تاب‌آوری");
    expect(cleanTranslationText("```\n«تاب‌آوری»\n```")).toBe("تاب‌آوری");
    expect(cleanTranslationText("تاب‌آوری\n\n(meaning: resilience)")).toBe("تاب‌آوری");
    expect(cleanTranslationText("   ")).toBe("");
  });
});

describe("translation fallback chain", () => {
  it("tries configured entries in order and stops at the first success", async () => {
    const calls: string[] = [];
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      calls.push(url);
      if (url.includes("a.example")) return jsonResponse({ error: "rate limited" }, 429);
      return chatResponse("تاب‌آوری");
    });

    const translator = createTranslator({
      providers: createTranslationProviders([
        chatEntry({ id: "router-a", endpoint: "https://a.example/v1" }),
        chatEntry({ id: "router-b", endpoint: "https://b.example/v1" }),
      ]),
      fetchImpl: fetchImpl as unknown as typeof fetch,
      onError: () => {},
    });

    await expect(
      translator.translate({ word: "Resilience", context: "Her resilience helped." }),
    ).resolves.toEqual({ translation: "تاب‌آوری", provider: "router-b" });

    expect(calls).toHaveLength(2);
    expect(calls[0]).toContain("a.example");
    expect(calls[1]).toContain("b.example");
  });

  it("skips entries with a blank apiKey, endpoint, or model", async () => {
    const fetchImpl = vi.fn(async (_input: RequestInfo | URL) => myMemoryResponse());

    const chain = createTranslationProviders([
      chatEntry({ id: "no-key", apiKey: "   " }),
      chatEntry({ id: "no-endpoint", endpoint: "" }),
      chatEntry({ id: "no-model", model: "" }),
    ]);
    expect(chain.map((provider) => provider.id)).toEqual(["mymemory"]);

    const translator = createTranslator({
      providers: chain,
      fetchImpl: fetchImpl as unknown as typeof fetch,
      onError: () => {},
    });

    await expect(translator.translate({ word: "Resilience" })).resolves.toEqual({
      translation: "تاب‌آوری",
      provider: "mymemory",
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(String(fetchImpl.mock.calls[0]?.[0])).toContain("mymemory");
  });

  it("resolves an unconfigured list to the keyless MyMemory fallback", () => {
    // The shipped list may already hold manually configured entries, so assert
    // the empty/unfilled case instead of reading the live configuration.
    expect(createTranslationProviders([]).map((provider) => provider.id)).toEqual(["mymemory"]);
    expect(
      createTranslationProviders([
        chatEntry({ id: "no-key", apiKey: "" }),
        chatEntry({ id: "no-endpoint", endpoint: "" }),
        chatEntry({ id: "no-model", model: "" }),
      ]).map((provider) => provider.id),
    ).toEqual(["mymemory"]);
  });

  it("advances to MyMemory when a configured entry returns an HTTP error", async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).includes("router.example")) {
        return jsonResponse({ error: "server error" }, 500);
      }
      return myMemoryResponse();
    });

    const translator = createTranslator({
      providers: createTranslationProviders([chatEntry({ endpoint: "https://router.example/v1" })]),
      fetchImpl: fetchImpl as unknown as typeof fetch,
      onError: () => {},
    });

    await expect(translator.translate({ word: "Resilience" })).resolves.toEqual({
      translation: "تاب‌آوری",
      provider: "mymemory",
    });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("aborts a slow entry and continues with the next one", async () => {
    const fetchImpl = vi.fn((input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      if (String(input).includes("slow.example")) {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () =>
            reject(new DOMException("Aborted", "AbortError")),
          );
        });
      }
      return Promise.resolve(myMemoryResponse());
    });

    const translator = createTranslator({
      providers: createTranslationProviders([
        chatEntry({ endpoint: "https://slow.example/v1", timeoutMs: 5 }),
      ]),
      fetchImpl: fetchImpl as unknown as typeof fetch,
      onError: () => {},
    });

    await expect(translator.translate({ word: "Calm" })).resolves.toEqual({
      translation: "تاب‌آوری",
      provider: "mymemory",
    });
  });

  it("skips an entry that only echoes the word", async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).includes("echo.example")) return chatResponse("Resilience");
      return chatResponse("تاب‌آوری");
    });

    const translator = createTranslator({
      providers: createTranslationProviders([
        chatEntry({ id: "echo", endpoint: "https://echo.example/v1" }),
        chatEntry({ id: "real", endpoint: "https://real.example/v1" }),
      ]),
      fetchImpl: fetchImpl as unknown as typeof fetch,
      onError: () => {},
    });

    await expect(translator.translate({ word: "Resilience" })).resolves.toEqual({
      translation: "تاب‌آوری",
      provider: "real",
    });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("returns no translation when every provider fails", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error("network down");
    });

    const translator = createTranslator({
      providers: createTranslationProviders([
        chatEntry({ endpoint: "https://a.example/v1" }),
        chatEntry({ id: "router-b", endpoint: "https://b.example/v1" }),
      ]),
      fetchImpl: fetchImpl as unknown as typeof fetch,
      onError: () => {},
    });

    await expect(translator.translate({ word: "Calm" })).resolves.toEqual({
      translation: null,
      provider: null,
    });
    // Two custom entries plus MyMemory.
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it("does not hit the network while offline", async () => {
    const fetchImpl = vi.fn();

    const translator = createTranslator({
      providers: createTranslationProviders([chatEntry()]),
      fetchImpl: fetchImpl as unknown as typeof fetch,
      isOnline: () => false,
    });

    await expect(translator.translate({ word: "Calm" })).resolves.toEqual({
      translation: null,
      provider: null,
    });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("sends the word and context as a concise chat-completions prompt", async () => {
    const fetchImpl = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      chatResponse('  "تاب‌آوری"  '),
    );

    const translator = createTranslator({
      providers: createTranslationProviders([
        chatEntry({
          id: "my-router",
          endpoint: "https://router.example/v1/",
          model: "free/model:free",
          apiKey: "secret-key",
          headers: { "HTTP-Referer": "https://vocavault.example" },
        }),
      ]),
      fetchImpl: fetchImpl as unknown as typeof fetch,
      onError: () => {},
    });

    await expect(
      translator.translate({ word: "Resilience", context: "Her resilience helped her." }),
    ).resolves.toEqual({ translation: "تاب‌آوری", provider: "my-router" });

    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(String(url)).toBe("https://router.example/v1/chat/completions");

    const headers = init?.headers as Record<string, string>;
    expect(headers["Authorization"]).toBe("Bearer secret-key");
    expect(headers["Content-Type"]).toBe("application/json");
    expect(headers["HTTP-Referer"]).toBe("https://vocavault.example");

    const body = JSON.parse(String(init?.body)) as {
      model: string;
      messages: Array<{ role: string; content: string }>;
    };
    expect(body.model).toBe("free/model:free");
    expect(body.messages).toHaveLength(2);
    expect(body.messages[0]?.role).toBe("system");
    expect(body.messages[0]?.content).toContain("Persian");
    expect(body.messages[1]?.content).toContain("Resilience");
    expect(body.messages[1]?.content).toContain("Her resilience helped her.");
  });
});

describe("translation cache integration", () => {
  it("reuses cached translations for the same word, context, and target", async () => {
    const area = createMemoryArea();
    const fetchImpl = vi.fn(async () => myMemoryResponse());

    const translator = createTranslator({
      area,
      providers: createTranslationProviders([]),
      fetchImpl: fetchImpl as unknown as typeof fetch,
      onError: () => {},
    });

    expect(
      await translator.translate({ word: "Resilience", context: "Her resilience helped." }),
    ).toEqual({ translation: "تاب‌آوری", provider: "mymemory" });

    expect(
      await translator.translate({ word: "  resilience ", context: " her   RESILIENCE helped. " }),
    ).toEqual({ translation: "تاب‌آوری", provider: "cache" });

    expect(fetchImpl).toHaveBeenCalledTimes(1);

    // A different context is a cache miss and reaches the provider again.
    expect(
      await translator.translate({ word: "Resilience", context: "A different sentence." }),
    ).toEqual({ translation: "تاب‌آوری", provider: "mymemory" });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
});

describe("proxy provider", () => {
  it("returns null for empty URL", () => {
    expect(createProxyProvider("")).toBeNull();
    expect(createProxyProvider("   ")).toBeNull();
  });

  it("normalizes endpoint URL", () => {
    const p1 = createProxyProvider("https://proxy.example.com");
    expect(p1).not.toBeNull();
    const req1 = p1!.buildRequest({
      text: "word",
      sourceLanguage: "en",
      targetLanguage: "fa",
      apiKey: "",
    });
    expect(req1.url).toBe("https://proxy.example.com/api/translate");

    const p2 = createProxyProvider("https://proxy.example.com/api/translate");
    expect(p2).not.toBeNull();
    const req2 = p2!.buildRequest({
      text: "word",
      sourceLanguage: "en",
      targetLanguage: "fa",
      apiKey: "",
    });
    expect(req2.url).toBe("https://proxy.example.com/api/translate");
  });

  it("builds correct request body", () => {
    const provider = createProxyProvider("https://proxy.example.com");
    expect(provider).not.toBeNull();

    const request = provider!.buildRequest({
      text: "resilience",
      context: "Her resilience helped.",
      sourceLanguage: "en",
      targetLanguage: "fa",
      apiKey: "",
    });

    expect(request.init.method).toBe("POST");
    const body = JSON.parse(request.init.body as string);
    expect(body.text).toBe("resilience");
    expect(body.context).toBe("Her resilience helped.");
    expect(body.sourceLang).toBe("en");
    expect(body.targetLang).toBe("fa");
  });

  it("parses proxy response", () => {
    const provider = createProxyProvider("https://proxy.example.com");
    expect(provider).not.toBeNull();

    expect(provider!.parseResponse({ translation: "تاب‌آوری" })).toBe("تاب‌آوری");
    expect(provider!.parseResponse({ error: "failed" })).toBeNull();
    expect(provider!.parseResponse(null)).toBeNull();
  });
});

describe("fallback order with settings", () => {
  it("prioritizes BYOK > proxy > configured > MyMemory", () => {
    // With both BYOK and proxy
    const full = createTranslationProviders(
      [chatEntry({ id: "configured" })],
      { apiKey: "user-key", proxyUrl: "https://proxy.example.com" },
    );
    expect(full.map((p) => p.id)).toEqual([
      "byok-direct",
      "proxy",
      "configured",
      "mymemory",
    ]);

    // With only proxy
    const proxyOnly = createTranslationProviders(
      [chatEntry({ id: "configured" })],
      { proxyUrl: "https://proxy.example.com" },
    );
    expect(proxyOnly.map((p) => p.id)).toEqual(["proxy", "configured", "mymemory"]);

    // With only BYOK
    const byokOnly = createTranslationProviders(
      [chatEntry({ id: "configured" })],
      { apiKey: "user-key" },
    );
    expect(byokOnly.map((p) => p.id)).toEqual(["byok-direct", "configured", "mymemory"]);

    // With neither
    const none = createTranslationProviders([chatEntry({ id: "configured" })]);
    expect(none.map((p) => p.id)).toEqual(["configured", "mymemory"]);
  });

  it("proxy provider is used when BYOK fails", async () => {
    const calls: string[] = [];
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      calls.push(url);
      if (url.includes("nfrp.io")) return jsonResponse({ error: "unauthorized" }, 401);
      if (url.includes("proxy.example")) return jsonResponse({ translation: "تاب‌آوری" });
      return myMemoryResponse();
    });

    const translator = createTranslator({
      providers: createTranslationProviders(
        [],
        { apiKey: "bad-key", proxyUrl: "https://proxy.example.com" },
      ),
      fetchImpl: fetchImpl as unknown as typeof fetch,
      onError: () => {},
    });

    const result = await translator.translate({ word: "resilience" });
    expect(result).toEqual({ translation: "تاب‌آوری", provider: "proxy" });
    expect(calls[0]).toContain("nfrp.io");
    expect(calls[1]).toContain("proxy.example");
  });
});
