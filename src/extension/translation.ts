import type { StorageArea } from "@/features/vocabulary/storage";
import { normalizeWord } from "@/features/vocabulary/storage";

import {
  createTranslationCache,
  createTranslationCacheKey,
  type TranslationCache,
} from "./translation-cache";

/**
 * VocaVault collects English words and translates them to Persian. The target
 * is a constant for now; the cache key already includes it so a future language
 * setting can be threaded through without invalidating entries.
 */
export const TRANSLATION_SOURCE_LANGUAGE = "en";
export const TRANSLATION_TARGET_LANGUAGE = "fa";

const DEFAULT_PROVIDER_TIMEOUT_MS = 6000;
const MAX_PROMPT_CONTEXT_LENGTH = 300;

export type TranslationProviderRequest = {
  url: string;
  init: RequestInit;
};

export type TranslationRequestInput = {
  /** Normalized word being translated. */
  text: string;
  /** Short sentence the word appeared in, when available. */
  context?: string;
  sourceLanguage: string;
  targetLanguage: string;
  apiKey: string;
};

export type TranslationProvider = {
  id: string;
  label: string;
  /** Providers that need a key are skipped while their key is blank. */
  requiresKey?: boolean;
  apiKey?: string;
  timeoutMs?: number;
  buildRequest(input: TranslationRequestInput): TranslationProviderRequest;
  parseResponse(payload: unknown): string | null;
};

export type TranslationResult = {
  translation: string | null;
  provider: string | null;
};

export type Translator = {
  translate(input: { word: string; context?: string; target?: string }): Promise<TranslationResult>;
};

/**
 * One free OpenAI-compatible `/chat/completions` endpoint. Different routers
 * only differ by base URL, model id, and key, so a single shape covers them.
 */
export type ChatCompletionsProviderConfig = {
  /** Free-form name used in logs and returned as `provider`. */
  id: string;
  /** Base URL (`https://router.example/v1`) or the full `/chat/completions` URL. */
  endpoint: string;
  /** Free model id served by that endpoint, e.g. `meta-llama/llama-3.3-70b-instruct:free`. */
  model: string;
  /** Paste the free API key here. No settings UI reads this value. */
  apiKey: string;
  /** Optional extra headers (HTTP-Referer, X-Title, api-key, ...). */
  headers?: Record<string, string>;
  timeoutMs?: number;
};

/**
 * ORDERED chat-completions fallback chain — highest priority first.
 *
 * Add as many entries as you like: paste a free router's base URL, free model
 * id, and key. Entries with a blank `endpoint`, `model`, or `apiKey` are
 * skipped automatically, so unfilled slots are harmless. The keyless MyMemory
 * entry always runs last.
 */
export const CHAT_COMPLETIONS_PROVIDERS: ChatCompletionsProviderConfig[] = [
  {
    id: "nara-glm-flash",
    endpoint: "",
    model: "",
    apiKey: "",
  },
  // Add more endpoints here, highest priority first. Blank entries are skipped:
  // {
  //   id: "openrouter-free",
  //   endpoint: "https://openrouter.ai/api/v1",
  //   model: "meta-llama/llama-3.3-70b-instruct:free",
  //   apiKey: "",
  // },
];

export type CreateTranslatorOptions = {
  area?: StorageArea;
  providers?: TranslationProvider[];
  /** Read settings from storage on each translate call to pick up proxy URL changes. */
  settingsReader?: () => Promise<{ apiKey?: string; proxyUrl?: string }>;
  fetchImpl?: typeof fetch;
  now?: () => number;
  isOnline?: () => boolean;
  onError?: (message: string, error: unknown) => void;
  maxCacheEntries?: number;
};

/** Default proxy URL for the deployed Cloudflare Worker. */
export const DEFAULT_TRANSLATION_PROXY_URL =
  "https://vocavault-translate-proxy.vocavault-proxy.workers.dev";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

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

/** Turn a router base URL (or full path) into the chat-completions URL. */
export function buildChatCompletionsUrl(endpoint: string): string {
  const base = endpoint.trim().replace(/\/+$/, "");
  if (!base) return "";
  if (/\/chat\/completions$/i.test(base)) return base;
  return `${base}/chat/completions`;
}

/**
 * Keep the prompt short so free models answer with the meaning only. Context is
 * optional but helps pick the right sense of the word.
 */
export function buildTranslationPrompt(
  word: string,
  context?: string,
): { system: string; user: string } {
  const trimmedContext = (context ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, MAX_PROMPT_CONTEXT_LENGTH);
  const system =
    "You translate English vocabulary into natural Persian (فارسی). " +
    "Reply with only the Persian meaning of the word as used in the supplied context. " +
    "No quotes, no transliteration, no explanation, no extra lines.";
  const user = trimmedContext
    ? `Word: ${word}\nContext: ${trimmedContext}\nPersian meaning:`
    : `Word: ${word}\nPersian meaning:`;
  return { system, user };
}

/** Models add quotes, labels, or code fences; strip those before caching. */
export function cleanTranslationText(raw: string): string {
  let text = raw
    .replace(/\r\n?/g, "\n")
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/^\s*<think>[\s\S]*$/i, "")
    .trim();

  const fenced = text.match(/^```[a-z]*\s*([\s\S]*?)\s*```$/i);
  if (fenced?.[1]) text = fenced[1].trim();

  const firstLine = text
    .split("\n")
    .map((line) => line.trim())
    .find((line) => line.length > 0);
  if (!firstLine) return "";
  text = firstLine;

  text = text.replace(
    /^(?:persian|farsi|meaning|translation|ترجمه|معنی|فارسی)\s*[:：\-–—]\s*/i,
    "",
  );
  text = text.replace(/^["'“”«»‘’]+|["'“”«»‘’]+$/g, "").trim();
  return text;
}

function chatCompletionText(payload: unknown): string | null {
  if (!isRecord(payload)) return null;
  const choices = payload["choices"];
  if (!Array.isArray(choices) || !choices.length) return null;

  const first = choices[0];
  if (!isRecord(first)) return null;

  const message = first["message"];
  if (!isRecord(message)) return null;

  const content = message["content"];
  if (typeof content === "string") return asString(content);

  if (Array.isArray(content)) {
    const parts = content
      .map((part) => (isRecord(part) ? part["text"] : null))
      .filter((part): part is string => typeof part === "string" && part.trim().length > 0);
    return parts.length ? parts.join(" ") : null;
  }

  return null;
}

function describeEndpoint(endpoint: string): string {
  try {
    return new URL(endpoint).host;
  } catch {
    return endpoint;
  }
}

/**
 * Build a chat-completions provider, or `null` when the entry is incomplete.
 * Blank endpoint/model/apiKey entries are skipped rather than sent as requests.
 */
export function createChatCompletionsProvider(
  config: ChatCompletionsProviderConfig,
): TranslationProvider | null {
  const endpoint = config.endpoint.trim();
  const model = config.model.trim();
  const apiKey = config.apiKey.trim();
  if (!endpoint || !model || !apiKey) return null;

  const url = buildChatCompletionsUrl(endpoint);
  if (!url) return null;

  const id = config.id.trim() || describeEndpoint(endpoint);

  return {
    id,
    label: `Chat completions (${id})`,
    requiresKey: true,
    apiKey,
    timeoutMs: config.timeoutMs ?? DEFAULT_PROVIDER_TIMEOUT_MS,
    buildRequest: ({ text, context, apiKey: key }) => {
      const { system, user } = buildTranslationPrompt(text, context);
      return {
        url,
        init: {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${key}`,
            ...config.headers,
          },
          body: JSON.stringify({
            model,
            temperature: 0,
            max_tokens: 80,
            messages: [
              { role: "system", content: system },
              { role: "user", content: user },
            ],
          }),
        },
      };
    },
    parseResponse: (payload) => {
      const content = chatCompletionText(payload);
      if (!content) return null;
      return cleanTranslationText(content) || null;
    },
  };
}

/** Keyless final fallback: https://mymemory.translated.net/doc/spec.php */
const myMemoryProvider: TranslationProvider = {
  id: "mymemory",
  label: "MyMemory",
  requiresKey: false,
  timeoutMs: DEFAULT_PROVIDER_TIMEOUT_MS,
  buildRequest: ({ text, sourceLanguage, targetLanguage }) => ({
    url:
      `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}` +
      `&langpair=${encodeURIComponent(sourceLanguage)}|${encodeURIComponent(targetLanguage)}`,
    init: { method: "GET" },
  }),
  parseResponse: (payload) => {
    if (!isRecord(payload)) return null;
    const responseData = payload["responseData"];
    if (!isRecord(responseData)) return null;
    const translated = asString(responseData["translatedText"]);
    if (!translated) return null;
    if (
      /MYMEMORY WARNING|QUERY LENGTH LIMIT|INVALID LANGUAGE|NO QUERY SPECIFIED/i.test(translated)
    ) {
      return null;
    }
    return translated;
  },
};

/**
 * Translation proxy provider. Sends requests to a server-side proxy that holds
 * the real API key. The proxy endpoint is configured via settings; this avoids
 * embedding sensitive keys in the extension bundle.
 *
 * @param proxyUrl - Base URL of the proxy (e.g., https://vocavault-translate-proxy.workers.dev)
 * @param clientId - Optional anonymous install ID sent as X-Client-Id for privacy-friendly analytics
 */
export function createProxyProvider(
  proxyUrl: string,
  clientId?: string,
): TranslationProvider | null {
  const url = proxyUrl.trim();
  if (!url) return null;

  // Normalize URL — ensure it ends with /api/translate
  const normalized = url.replace(/\/+$/, "");
  const endpoint = normalized.endsWith("/api/translate")
    ? normalized
    : `${normalized}/api/translate`;

  return {
    id: "proxy",
    label: `Proxy (${new URL(endpoint).host})`,
    requiresKey: false, // key is on server side
    // The proxy allows its upstream 15s; wait a little longer than that so a
    // slow-but-successful proxy reply is not abandoned for the fallback.
    timeoutMs: 18_000,
    buildRequest: ({ text, context, sourceLanguage, targetLanguage }) => {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      // Add anonymous client ID for usage analytics (no personal data)
      if (clientId) {
        headers["X-Client-Id"] = clientId;
      }
      return {
        url: endpoint,
        init: {
          method: "POST",
          headers,
          body: JSON.stringify({
            text,
            context: context ?? undefined,
            sourceLang: sourceLanguage,
            targetLang: targetLanguage,
          }),
        },
      };
    },
    parseResponse: (payload) => {
      if (!isRecord(payload)) return null;
      const translation = asString(payload["translation"]);
      if (!translation) return null;
      return cleanTranslationText(translation) || null;
    },
  };
}

/**
 * Settings-based translation provider options.
 */
export type TranslationProviderSettings = {
  /** User-provided BYOK API key for direct calls (highest priority). */
  apiKey?: string;
  /** Proxy endpoint URL (second priority after BYOK). */
  proxyUrl?: string;
  /** Anonymous install ID for privacy-friendly analytics (sent as X-Client-Id). */
  clientId?: string;
};

/**
 * Resolve the configured entries into the ordered provider chain:
 * 1. User BYOK key (if set) — creates a direct chat-completions provider
 * 2. Proxy endpoint (if set) — server-side API key
 * 3. Configured CHAT_COMPLETIONS_PROVIDERS entries
 * 4. Keyless MyMemory fallback (always last)
 */
export function createTranslationProviders(
  entries: readonly ChatCompletionsProviderConfig[] = CHAT_COMPLETIONS_PROVIDERS,
  settings?: TranslationProviderSettings,
): TranslationProvider[] {
  const providers: TranslationProvider[] = [];

  // 1. BYOK direct provider (highest priority)
  if (settings?.apiKey?.trim()) {
    const byokProvider = createChatCompletionsProvider({
      id: "byok-direct",
      // Same upstream/model the deployed proxy uses; the old api.nfrp.io
      // endpoint no longer resolves.
      endpoint: "https://router.bynara.id/v1",
      model: "glm-5.3-flash-free",
      apiKey: settings.apiKey.trim(),
    });
    if (byokProvider) providers.push(byokProvider);
  }

  // 2. Proxy endpoint (second priority)
  if (settings?.proxyUrl?.trim()) {
    const proxyProvider = createProxyProvider(settings.proxyUrl, settings.clientId);
    if (proxyProvider) providers.push(proxyProvider);
  }

  // 3. Configured entries from code
  for (const entry of entries) {
    const provider = createChatCompletionsProvider(entry);
    if (provider) providers.push(provider);
  }

  // 4. Keyless fallback
  providers.push(myMemoryProvider);
  return providers;
}

/** Default chain used by the service worker: configured routers, then MyMemory. */
export const TRANSLATION_PROVIDERS: TranslationProvider[] = createTranslationProviders();

function defaultIsOnline(): boolean {
  const nav = (globalThis as { navigator?: { onLine?: boolean } }).navigator;
  return nav?.onLine !== false;
}

async function requestTranslation(
  provider: TranslationProvider,
  input: TranslationRequestInput,
  fetchImpl: typeof fetch,
): Promise<string | null> {
  const request = provider.buildRequest(input);
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(),
    provider.timeoutMs ?? DEFAULT_PROVIDER_TIMEOUT_MS,
  );

  try {
    const response = await fetchImpl(request.url, { ...request.init, signal: controller.signal });
    if (!response.ok) {
      throw new Error(`${provider.label} responded with HTTP ${response.status}`);
    }

    const payload = (await response.json()) as unknown;
    const parsed = provider.parseResponse(payload);
    if (!parsed) return null;

    const cleaned = decodeHtmlEntities(parsed).trim();
    if (!cleaned) return null;
    // An echoed word is not a translation; let the next provider try.
    if (cleaned.toLowerCase() === input.text.toLowerCase()) return null;
    return cleaned;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * User-transparent translator: cache first, then the ordered provider chain.
 * Returns `null` instead of throwing so a word can still be saved with the
 * existing `Needs translation` state.
 *
 * When `settingsReader` is provided, reads proxy URL and BYOK key from storage
 * on each call, allowing dynamic configuration without restarting the worker.
 */
export function createTranslator(options: CreateTranslatorOptions = {}): Translator {
  const staticProviders = options.providers ?? TRANSLATION_PROVIDERS;
  const settingsReader = options.settingsReader;
  const fetchImpl =
    options.fetchImpl ?? (typeof fetch === "function" ? fetch.bind(globalThis) : undefined);
  const now = options.now ?? (() => Date.now());
  const isOnline = options.isOnline ?? defaultIsOnline;
  const logError =
    options.onError ??
    ((message: string, error: unknown) => {
      console.warn(`[vocavault] ${message}`, error);
    });

  const cache: TranslationCache | null = options.area
    ? createTranslationCache({
        area: options.area,
        now,
        ...(options.maxCacheEntries !== undefined ? { maxEntries: options.maxCacheEntries } : {}),
      })
    : null;

  return {
    async translate(input) {
      const word = normalizeWord(input.word);
      if (!word) return { translation: null, provider: null };

      const requestedTarget = (input.target ?? TRANSLATION_TARGET_LANGUAGE).trim().toLowerCase();
      const targetLanguage = requestedTarget || TRANSLATION_TARGET_LANGUAGE;
      const cacheKey = createTranslationCacheKey(word, input.context, targetLanguage);
      // Context-specific entries win, but a context-free entry for the same
      // word is still a good answer and avoids burning provider quota when
      // the same word shows up in a different sentence.
      const plainCacheKey = createTranslationCacheKey(word, undefined, targetLanguage);

      if (cache) {
        const cached = await cache.get(cacheKey).catch(() => null);
        if (cached) return { translation: cached, provider: "cache" };
        if (plainCacheKey !== cacheKey) {
          const plain = await cache.get(plainCacheKey).catch(() => null);
          if (plain) return { translation: plain, provider: "cache" };
        }
      }

      if (!isOnline()) return { translation: null, provider: null };
      if (!fetchImpl) return { translation: null, provider: null };

      // Read settings dynamically to pick up proxy URL changes
      let providers = staticProviders;
      if (settingsReader) {
        try {
          const settings = await settingsReader();
          providers = createTranslationProviders(CHAT_COMPLETIONS_PROVIDERS, settings);
        } catch {
          // Fall back to static providers on settings read failure
        }
      }

      for (const provider of providers) {
        const apiKey = provider.apiKey?.trim() ?? "";
        if (provider.requiresKey && !apiKey) continue;

        try {
          const translation = await requestTranslation(
            provider,
            {
              text: word,
              ...(input.context?.trim() ? { context: input.context } : {}),
              sourceLanguage: TRANSLATION_SOURCE_LANGUAGE,
              targetLanguage,
              apiKey,
            },
            fetchImpl,
          );
          if (translation) {
            if (cache) await cache.set(cacheKey, translation).catch(() => {});
            return { translation, provider: provider.id };
          }
        } catch (error) {
          logError(`translation provider ${provider.id} failed`, error);
        }
      }

      return { translation: null, provider: null };
    },
  };
}
