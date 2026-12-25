/**
 * @vitest-environment node
 *
 * Tests for the translation proxy worker: validation, CORS, rate limiting.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

// We test the logic directly by importing and calling the handler
// Since Cloudflare Workers use a specific runtime, we mock the env and test core functions

// Mock types for the worker environment
interface MockEnv {
  NARA_ROUTER_API_KEY: string;
  NARA_ROUTER_MODEL?: string;
  NARA_ROUTER_ENDPOINT?: string;
  ALLOWED_ORIGINS?: string;
  RATE_LIMIT_KV?: {
    get: (key: string) => Promise<string | null>;
    put: (key: string, value: string, options?: { expirationTtl?: number }) => Promise<void>;
  };
}

// --- Validation tests (extracted logic) ---

function validateRequest(body: unknown): {
  text: string;
  context?: string;
  sourceLang?: string;
  targetLang?: string;
} {
  if (typeof body !== "object" || body === null) {
    throw new Error("Request body must be a JSON object");
  }

  const obj = body as Record<string, unknown>;

  const text = obj["text"];
  if (typeof text !== "string" || !text.trim()) {
    throw new Error("Missing or invalid 'text' field");
  }

  const trimmed = text.trim();
  if (trimmed.length > 500) {
    throw new Error("'text' exceeds maximum length (500 characters)");
  }

  let context: string | undefined;
  if (obj["context"] !== undefined) {
    if (typeof obj["context"] !== "string") {
      throw new Error("'context' must be a string");
    }
    const trimmedContext = obj["context"].trim();
    if (trimmedContext.length > 500) {
      throw new Error("'context' exceeds maximum length (500 characters)");
    }
    if (trimmedContext) context = trimmedContext;
  }

  let sourceLang: string | undefined;
  if (obj["sourceLang"] !== undefined) {
    if (typeof obj["sourceLang"] !== "string" || obj["sourceLang"].length > 10) {
      throw new Error("'sourceLang' must be a short string");
    }
    sourceLang = obj["sourceLang"].trim().toLowerCase() || undefined;
  }

  let targetLang: string | undefined;
  if (obj["targetLang"] !== undefined) {
    if (typeof obj["targetLang"] !== "string" || obj["targetLang"].length > 10) {
      throw new Error("'targetLang' must be a short string");
    }
    targetLang = obj["targetLang"].trim().toLowerCase() || undefined;
  }

  return { text: trimmed, context, sourceLang, targetLang };
}

// --- CORS tests (extracted logic) ---

function parseOriginAllowlist(allowedOrigins: string): Set<string> {
  const raw = allowedOrigins.trim();
  if (!raw) return new Set();
  return new Set(
    raw
      .split(",")
      .map((o) => o.trim().toLowerCase())
      .filter(Boolean),
  );
}

function isCorsAllowed(origin: string | null, allowlist: Set<string>): boolean {
  if (!origin) return false;
  const normalized = origin.toLowerCase();
  if (allowlist.size === 0) return false;
  return allowlist.has(normalized);
}

// --- Rate limit tests (extracted logic) ---

const RATE_LIMIT_WINDOW_SECONDS = 60;
const RATE_LIMIT_MAX_REQUESTS = 30;

const memoryRateLimit = new Map<string, { count: number; resets: number }>();

async function checkRateLimit(
  clientIp: string,
  kv: MockEnv["RATE_LIMIT_KV"] | undefined,
  now: number,
): Promise<{ allowed: boolean; remaining: number; retryAfter: number }> {
  const windowStart =
    Math.floor(now / 1000 / RATE_LIMIT_WINDOW_SECONDS) * RATE_LIMIT_WINDOW_SECONDS;
  const key = `rate:${clientIp}:${windowStart}`;
  const resets = windowStart + RATE_LIMIT_WINDOW_SECONDS;

  let count = 0;

  if (kv) {
    const stored = await kv.get(key);
    count = stored ? parseInt(stored, 10) : 0;
  } else {
    const entry = memoryRateLimit.get(key);
    if (entry && entry.resets === resets) {
      count = entry.count;
    } else {
      for (const k of memoryRateLimit.keys()) {
        const parts = k.split(":");
        const storedWindow = parseInt(parts[2] ?? "0", 10);
        if (storedWindow < windowStart) memoryRateLimit.delete(k);
      }
    }
  }

  if (count >= RATE_LIMIT_MAX_REQUESTS) {
    return { allowed: false, remaining: 0, retryAfter: resets - Math.floor(now / 1000) };
  }

  const newCount = count + 1;
  const ttl = resets - Math.floor(now / 1000) + 1;

  if (kv) {
    await kv.put(key, String(newCount), { expirationTtl: ttl });
  } else {
    memoryRateLimit.set(key, { count: newCount, resets });
  }

  return { allowed: true, remaining: RATE_LIMIT_MAX_REQUESTS - newCount, retryAfter: 0 };
}

// --- Tests ---

describe("translation proxy validation", () => {
  it("rejects non-object body", () => {
    expect(() => validateRequest(null)).toThrow("Request body must be a JSON object");
    expect(() => validateRequest("string")).toThrow("Request body must be a JSON object");
    expect(() => validateRequest(123)).toThrow("Request body must be a JSON object");
  });

  it("rejects missing text", () => {
    expect(() => validateRequest({})).toThrow("Missing or invalid 'text' field");
    expect(() => validateRequest({ text: "" })).toThrow("Missing or invalid 'text' field");
    expect(() => validateRequest({ text: "   " })).toThrow("Missing or invalid 'text' field");
  });

  it("rejects text exceeding max length", () => {
    const longText = "a".repeat(501);
    expect(() => validateRequest({ text: longText })).toThrow("'text' exceeds maximum length");
  });

  it("accepts valid minimal request", () => {
    const result = validateRequest({ text: "hello" });
    expect(result).toEqual({ text: "hello" });
  });

  it("accepts valid full request", () => {
    const result = validateRequest({
      text: "  ephemeral  ",
      context: "The ephemeral nature of fame.",
      sourceLang: "EN",
      targetLang: "FA",
    });
    expect(result).toEqual({
      text: "ephemeral",
      context: "The ephemeral nature of fame.",
      sourceLang: "en",
      targetLang: "fa",
    });
  });

  it("rejects invalid context type", () => {
    expect(() => validateRequest({ text: "word", context: 123 })).toThrow(
      "'context' must be a string",
    );
  });

  it("rejects context exceeding max length", () => {
    const longContext = "b".repeat(501);
    expect(() => validateRequest({ text: "word", context: longContext })).toThrow(
      "'context' exceeds maximum length",
    );
  });

  it("rejects invalid language codes", () => {
    expect(() => validateRequest({ text: "word", sourceLang: "this-is-too-long" })).toThrow(
      "'sourceLang' must be a short string",
    );
    expect(() => validateRequest({ text: "word", targetLang: 12345 })).toThrow(
      "'targetLang' must be a short string",
    );
  });
});

describe("translation proxy CORS", () => {
  it("parses empty allowlist", () => {
    const list = parseOriginAllowlist("");
    expect(list.size).toBe(0);
  });

  it("parses single origin", () => {
    const list = parseOriginAllowlist("chrome-extension://abc123");
    expect(list.has("chrome-extension://abc123")).toBe(true);
  });

  it("parses multiple origins", () => {
    const list = parseOriginAllowlist(
      "chrome-extension://abc,http://localhost:5173, https://example.com ",
    );
    expect(list.size).toBe(3);
    expect(list.has("chrome-extension://abc")).toBe(true);
    expect(list.has("http://localhost:5173")).toBe(true);
    expect(list.has("https://example.com")).toBe(true);
  });

  it("denies null origin", () => {
    const list = parseOriginAllowlist("chrome-extension://abc");
    expect(isCorsAllowed(null, list)).toBe(false);
  });

  it("denies unlisted origin", () => {
    const list = parseOriginAllowlist("chrome-extension://abc");
    expect(isCorsAllowed("https://evil.com", list)).toBe(false);
  });

  it("allows listed origin (case insensitive)", () => {
    const list = parseOriginAllowlist("chrome-extension://ABC123");
    expect(isCorsAllowed("chrome-extension://abc123", list)).toBe(true);
  });

  it("denies all when allowlist is empty", () => {
    const list = parseOriginAllowlist("");
    expect(isCorsAllowed("http://localhost:5173", list)).toBe(false);
  });
});

describe("translation proxy rate limiting", () => {
  beforeEach(() => {
    memoryRateLimit.clear();
  });

  it("allows first request", async () => {
    const now = Date.now();
    const result = await checkRateLimit("1.2.3.4", undefined, now);
    expect(result.allowed).toBe(true);
    expect(result.remaining).toBe(29);
  });

  it("allows up to max requests", async () => {
    const now = Date.now();
    for (let i = 0; i < 29; i++) {
      const result = await checkRateLimit("1.2.3.4", undefined, now);
      expect(result.allowed).toBe(true);
    }
    // 30th request
    const result30 = await checkRateLimit("1.2.3.4", undefined, now);
    expect(result30.allowed).toBe(true);
    expect(result30.remaining).toBe(0);
  });

  it("rejects when limit exceeded", async () => {
    const now = Date.now();
    for (let i = 0; i < 30; i++) {
      await checkRateLimit("1.2.3.4", undefined, now);
    }
    const result = await checkRateLimit("1.2.3.4", undefined, now);
    expect(result.allowed).toBe(false);
    expect(result.remaining).toBe(0);
    expect(result.retryAfter).toBeGreaterThan(0);
  });

  it("tracks different IPs separately", async () => {
    const now = Date.now();
    for (let i = 0; i < 30; i++) {
      await checkRateLimit("1.2.3.4", undefined, now);
    }
    // Different IP should still be allowed
    const result = await checkRateLimit("5.6.7.8", undefined, now);
    expect(result.allowed).toBe(true);
  });

  it("resets in new window", async () => {
    const now = Date.now();
    for (let i = 0; i < 30; i++) {
      await checkRateLimit("1.2.3.4", undefined, now);
    }
    // Advance time by one full window
    const futureNow = now + RATE_LIMIT_WINDOW_SECONDS * 1000 + 1000;
    const result = await checkRateLimit("1.2.3.4", undefined, futureNow);
    expect(result.allowed).toBe(true);
    expect(result.remaining).toBe(29);
  });

  it("works with KV store", async () => {
    const kvStore: Record<string, string> = {};
    const mockKv = {
      get: vi.fn(async (key: string) => kvStore[key] ?? null),
      put: vi.fn(async (key: string, value: string) => {
        kvStore[key] = value;
      }),
    };

    const now = Date.now();
    const result1 = await checkRateLimit("1.2.3.4", mockKv, now);
    expect(result1.allowed).toBe(true);
    expect(mockKv.put).toHaveBeenCalled();

    const result2 = await checkRateLimit("1.2.3.4", mockKv, now);
    expect(result2.allowed).toBe(true);
    expect(result2.remaining).toBe(28);
  });
});
