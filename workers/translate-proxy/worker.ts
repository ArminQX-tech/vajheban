/**
 * VocaVault Translation Proxy — Cloudflare Worker
 *
 * Secure proxy for Nara Router (or any OpenAI-compatible endpoint).
 * Never exposes API keys to the client; enforces CORS origin allowlist
 * and per-IP rate limiting.
 */

// Cloudflare Worker types (provided by @cloudflare/workers-types at runtime)
declare global {
  interface KVNamespace {
    get(key: string): Promise<string | null>;
    put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  }
  interface ExecutionContext {
    waitUntil(promise: Promise<unknown>): void;
  }
}

export interface Env {
  /** Nara Router / OpenAI-compatible API key (never exposed to clients). */
  NARA_ROUTER_API_KEY: string;
  /** Model id served by the upstream (e.g. "glm-4-flash"). */
  NARA_ROUTER_MODEL?: string;
  /** Base URL for the upstream (default: https://router.bynara.id/v1). */
  NARA_ROUTER_ENDPOINT?: string;
  /** Comma-separated allowed origins, e.g. "chrome-extension://abc123,http://localhost:5173". */
  ALLOWED_ORIGINS?: string;
  /** KV namespace for rate-limit counters (optional; in-memory fallback when unavailable). */
  RATE_LIMIT_KV?: KVNamespace;
  /** KV namespace for anonymous usage analytics (optional; analytics disabled when unavailable). */
  ANALYTICS_KV?: KVNamespace;
  /** Bearer token required for GET /admin/stats (Cloudflare Secret). */
  ADMIN_STATS_TOKEN?: string;
}

/** Allowed HTTP methods. */
const ALLOWED_METHODS = new Set(["POST", "OPTIONS"]);

/** Default rate-limit window (seconds). */
const RATE_LIMIT_WINDOW_SECONDS = 60;

/** Max requests per window per client (install ID when present, else IP). */
const RATE_LIMIT_MAX_REQUESTS = 30;

/**
 * Max requests per window per IP across all clients. Higher than the
 * per-client cap so shared networks (university NAT, VPN exits) do not
 * starve every user behind one address.
 */
const RATE_LIMIT_MAX_REQUESTS_PER_IP = 120;

/** Upstream request timeout (ms). */
const UPSTREAM_TIMEOUT_MS = 15_000;

/** Default upstream endpoint. */
const DEFAULT_UPSTREAM_ENDPOINT = "https://router.bynara.id/v1";

/** Default model. */
const DEFAULT_MODEL = "glm-5.3-flash-free";

/** In-memory rate-limit store (per isolate; KV preferred for multi-instance). */
const memoryRateLimit = new Map<string, { count: number; resets: number }>();

// ----------------------------------------------------------------------------
// CORS helpers
// ----------------------------------------------------------------------------

function parseOriginAllowlist(env: Env): Set<string> {
  const raw = (env.ALLOWED_ORIGINS ?? "").trim();
  if (!raw) return new Set();
  return new Set(
    raw
      .split(",")
      .map((o) => o.trim().toLowerCase())
      .filter(Boolean),
  );
}

/**
 * Browser-extension origins. Unpacked installs get a per-machine extension
 * ID (the manifest carries no pinned "key"), so an exact allowlist can never
 * cover every user — any well-formed extension origin is accepted and abuse
 * is bounded by the rate limits below instead.
 */
const EXTENSION_ORIGIN_PATTERN =
  /^(?:chrome-extension|moz-extension|safari-web-extension):\/\/[a-z0-9-]{16,64}$/;

function isCorsAllowed(origin: string | null, allowlist: Set<string>): boolean {
  if (!origin) return false;
  const normalized = origin.toLowerCase();
  if (EXTENSION_ORIGIN_PATTERN.test(normalized)) return true;
  if (allowlist.size === 0) return false; // deny non-extension origins if no allowlist
  return allowlist.has(normalized);
}

function corsHeaders(origin: string): HeadersInit {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Client-Id",
    "Access-Control-Max-Age": "86400",
  };
}

// ----------------------------------------------------------------------------
// Analytics helpers (privacy-friendly, no personal data)
// ----------------------------------------------------------------------------

/** TTL for analytics entries (35 days). */
const ANALYTICS_TTL_SECONDS = 35 * 24 * 60 * 60;

/** UUID v4 pattern for validating X-Client-Id. */
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Get today's date string in UTC (YYYY-MM-DD). */
function getTodayUTC(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Check if a string is a valid UUID v4. */
function isValidUUID(id: string | null): id is string {
  return id !== null && UUID_PATTERN.test(id);
}

/**
 * Record a translation request for analytics (async, never blocks).
 * Stores:
 * - daily:requests:YYYY-MM-DD = total request count
 * - daily:users:YYYY-MM-DD = comma-separated unique client IDs
 */
async function recordAnalytics(kv: KVNamespace, clientId: string, today: string): Promise<void> {
  // Increment daily request count
  const reqKey = `daily:requests:${today}`;
  const currentCount = parseInt((await kv.get(reqKey)) ?? "0", 10);
  await kv.put(reqKey, String(currentCount + 1), { expirationTtl: ANALYTICS_TTL_SECONDS });

  // Track unique users (append to set if not present)
  const usersKey = `daily:users:${today}`;
  const existing = (await kv.get(usersKey)) ?? "";
  const userSet = new Set(existing ? existing.split(",") : []);
  if (!userSet.has(clientId)) {
    userSet.add(clientId);
    await kv.put(usersKey, Array.from(userSet).join(","), {
      expirationTtl: ANALYTICS_TTL_SECONDS,
    });
  }
}

/** Get analytics stats for the admin endpoint. */
async function getAnalyticsStats(kv: KVNamespace): Promise<{
  todayRequests: number;
  todayActiveUsers: number;
  last7DaysActiveUsers: number;
  dailyBreakdown: Array<{ date: string; requests: number; activeUsers: number }>;
}> {
  const today = getTodayUTC();
  const dates: string[] = [];

  // Generate last 7 days
  for (let i = 0; i < 7; i++) {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - i);
    dates.push(d.toISOString().slice(0, 10));
  }

  // Fetch all data in parallel
  const [requestCounts, userSets] = await Promise.all([
    Promise.all(dates.map((d) => kv.get(`daily:requests:${d}`))),
    Promise.all(dates.map((d) => kv.get(`daily:users:${d}`))),
  ]);

  const dailyBreakdown = dates.map((date, i) => ({
    date,
    requests: parseInt(requestCounts[i] ?? "0", 10),
    activeUsers: userSets[i] ? userSets[i]!.split(",").filter(Boolean).length : 0,
  }));

  // Compute unique users across last 7 days
  const allUsers = new Set<string>();
  for (const usersStr of userSets) {
    if (usersStr) {
      for (const id of usersStr.split(",")) {
        if (id) allUsers.add(id);
      }
    }
  }

  return {
    todayRequests: dailyBreakdown[0]?.requests ?? 0,
    todayActiveUsers: dailyBreakdown[0]?.activeUsers ?? 0,
    last7DaysActiveUsers: allUsers.size,
    dailyBreakdown,
  };
}

// ----------------------------------------------------------------------------
// Rate limiting
// ----------------------------------------------------------------------------

async function checkRateLimit(
  identity: string,
  kv: KVNamespace | undefined,
  now: number,
  maxRequests: number = RATE_LIMIT_MAX_REQUESTS,
): Promise<{ allowed: boolean; remaining: number; retryAfter: number }> {
  const windowStart =
    Math.floor(now / 1000 / RATE_LIMIT_WINDOW_SECONDS) * RATE_LIMIT_WINDOW_SECONDS;
  const key = `rate:${identity}:${windowStart}`;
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
      // purge stale entries
      for (const k of memoryRateLimit.keys()) {
        const parts = k.split(":");
        const storedWindow = parseInt(parts[parts.length - 1] ?? "0", 10);
        if (storedWindow < windowStart) memoryRateLimit.delete(k);
      }
    }
  }

  if (count >= maxRequests) {
    return { allowed: false, remaining: 0, retryAfter: resets - Math.floor(now / 1000) };
  }

  const newCount = count + 1;
  const ttl = resets - Math.floor(now / 1000) + 1;

  if (kv) {
    await kv.put(key, String(newCount), { expirationTtl: ttl });
  } else {
    memoryRateLimit.set(key, { count: newCount, resets });
  }

  return { allowed: true, remaining: maxRequests - newCount, retryAfter: 0 };
}

// ----------------------------------------------------------------------------
// Request validation
// ----------------------------------------------------------------------------

interface TranslationRequest {
  text: string;
  context?: string;
  sourceLang?: string;
  targetLang?: string;
}

function validateRequest(body: unknown): TranslationRequest {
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

// ----------------------------------------------------------------------------
// Upstream call
// ----------------------------------------------------------------------------

function buildPrompt(
  text: string,
  context: string | undefined,
  sourceLang: string,
  targetLang: string,
): { system: string; user: string } {
  // Determine language labels
  const sourceLabel =
    sourceLang === "fa" ? "Persian (فارسی)" : sourceLang === "en" ? "English" : sourceLang;
  const targetLabel =
    targetLang === "fa" ? "Persian (فارسی)" : targetLang === "en" ? "English" : targetLang;

  const isSingleWord = !/\s/.test(text.trim());
  const system = isSingleWord
    ? `You translate ${sourceLabel} vocabulary into natural ${targetLabel}. ` +
      "Reply with only the translation/meaning as used in the supplied context. " +
      "No quotes, no transliteration, no explanation, no extra lines."
    : `You translate ${sourceLabel} text into natural ${targetLabel}. ` +
      "Reply with only the full translation, preserving the original line breaks. " +
      "No quotes, no transliteration, no explanation.";
  const label = isSingleWord ? "Word" : "Text";
  const user = context
    ? `${label}: ${text}\nContext: ${context}\nMeaning:`
    : `${label}: ${text}\nMeaning:`;
  return { system, user };
}

async function callUpstream(
  env: Env,
  req: TranslationRequest,
): Promise<{ translation: string | null; error: string | null; status?: number }> {
  const apiKey = env.NARA_ROUTER_API_KEY;
  if (!apiKey) {
    return { translation: null, error: "Upstream API key not configured" };
  }

  const baseUrl = (env.NARA_ROUTER_ENDPOINT ?? DEFAULT_UPSTREAM_ENDPOINT).replace(/\/+$/, "");
  const url = `${baseUrl}/chat/completions`;
  const model = env.NARA_ROUTER_MODEL ?? DEFAULT_MODEL;
  const sourceLang = req.sourceLang ?? "en";
  const targetLang = req.targetLang ?? "fa";
  const { system, user } = buildPrompt(req.text, req.context, sourceLang, targetLang);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        // Scale with input length so sentence translations are not truncated;
        // a single word still gets a small, fast budget.
        max_tokens: Math.min(1024, Math.max(80, req.text.length * 2)),
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      // Provide more specific error messages for common status codes
      let errorMsg: string;
      switch (response.status) {
        case 401:
          errorMsg = "Upstream authentication failed";
          break;
        case 403:
          errorMsg = "Upstream access forbidden";
          break;
        case 429:
          errorMsg = "Upstream rate limit exceeded";
          break;
        case 500:
        case 502:
        case 503:
        case 504:
          errorMsg = "Upstream service unavailable";
          break;
        case 530:
          errorMsg = "Upstream DNS error (endpoint unreachable)";
          break;
        default:
          errorMsg = `Upstream responded with status ${response.status}`;
      }
      return { translation: null, error: errorMsg, status: response.status };
    }

    const payload = (await response.json()) as unknown;
    const translation = extractTranslation(payload, /\s/.test(req.text.trim()));
    return { translation, error: translation ? null : "No translation in upstream response" };
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return { translation: null, error: "Upstream request timed out" };
    }
    return { translation: null, error: "Upstream request failed" };
  } finally {
    clearTimeout(timer);
  }
}

function extractTranslation(payload: unknown, keepMultiline = false): string | null {
  if (typeof payload !== "object" || payload === null) return null;
  const obj = payload as Record<string, unknown>;
  const choices = obj["choices"];
  if (!Array.isArray(choices) || choices.length === 0) return null;

  const first = choices[0] as Record<string, unknown> | undefined;
  if (!first) return null;
  const message = first["message"];
  if (typeof message !== "object" || message === null) return null;

  const content = (message as Record<string, unknown>)["content"];
  if (typeof content !== "string") return null;

  // Clean common model artifacts
  let cleaned = content.trim();
  // Strip reasoning blocks some models emit inline
  cleaned = cleaned.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  cleaned = cleaned.replace(/^<think>[\s\S]*$/i, "").trim();
  // Strip markdown fences
  const fenced = cleaned.match(/^```[a-z]*\s*([\s\S]*?)\s*```$/i);
  if (fenced?.[1]) cleaned = fenced[1].trim();
  if (!keepMultiline) {
    // A single word's meaning is one line; drop any extra explanation lines.
    const firstLine = cleaned
      .split("\n")
      .map((l) => l.trim())
      .find((l) => l.length > 0);
    if (!firstLine) return null;
    cleaned = firstLine;
  }
  // Strip common prefixes
  cleaned = cleaned.replace(
    /^(?:persian|farsi|meaning|translation|ترجمه|معنی|فارسی)\s*[:：\-–—]\s*/i,
    "",
  );
  // Strip quotes
  cleaned = cleaned.replace(/^["'""«»'']+|["'""«»'']+$/g, "").trim();
  return cleaned || null;
}

// ----------------------------------------------------------------------------
// Handler
// ----------------------------------------------------------------------------

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const origin = request.headers.get("Origin");
    const allowlist = parseOriginAllowlist(env);
    const url = new URL(request.url);

    // Admin stats endpoint (no CORS, bearer auth required)
    if (url.pathname === "/admin/stats" && request.method === "GET") {
      const authHeader = request.headers.get("Authorization");
      const expectedToken = env.ADMIN_STATS_TOKEN;

      if (!expectedToken) {
        return new Response(JSON.stringify({ error: "Stats endpoint not configured" }), {
          status: 503,
          headers: { "Content-Type": "application/json" },
        });
      }

      if (!authHeader || authHeader !== `Bearer ${expectedToken}`) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        });
      }

      if (!env.ANALYTICS_KV) {
        return new Response(JSON.stringify({ error: "Analytics KV not configured" }), {
          status: 503,
          headers: { "Content-Type": "application/json" },
        });
      }

      const stats = await getAnalyticsStats(env.ANALYTICS_KV);
      return new Response(JSON.stringify(stats), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    // CORS preflight
    if (request.method === "OPTIONS") {
      if (origin && isCorsAllowed(origin, allowlist)) {
        return new Response(null, { status: 204, headers: corsHeaders(origin) });
      }
      return new Response("Forbidden", { status: 403 });
    }

    // Only POST to /api/translate
    if (url.pathname !== "/api/translate") {
      return new Response("Not Found", { status: 404 });
    }

    if (!ALLOWED_METHODS.has(request.method)) {
      return new Response("Method Not Allowed", { status: 405 });
    }

    // Origin check for non-preflight
    if (!isCorsAllowed(origin, allowlist)) {
      return new Response(JSON.stringify({ error: "Forbidden origin" }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    }

    const clientIp = request.headers.get("CF-Connecting-IP") ?? "unknown";
    const clientId = request.headers.get("X-Client-Id");
    const now = Date.now();

    // Rate limit per client first (install ID when valid), then a looser
    // per-IP cap so shared networks are not starved by one address.
    const clientIdentity = isValidUUID(clientId) ? `client:${clientId}` : `ip:${clientIp}`;
    let rateResult = await checkRateLimit(clientIdentity, env.RATE_LIMIT_KV, now);
    if (rateResult.allowed && clientIdentity.startsWith("client:")) {
      rateResult = await checkRateLimit(
        `ip:${clientIp}`,
        env.RATE_LIMIT_KV,
        now,
        RATE_LIMIT_MAX_REQUESTS_PER_IP,
      );
    }
    const rateLimitHeaders: HeadersInit = {
      "X-RateLimit-Limit": String(RATE_LIMIT_MAX_REQUESTS),
      "X-RateLimit-Remaining": String(rateResult.remaining),
    };

    if (!rateResult.allowed) {
      return new Response(JSON.stringify({ error: "Too many requests" }), {
        status: 429,
        headers: {
          "Content-Type": "application/json",
          "Retry-After": String(rateResult.retryAfter),
          ...rateLimitHeaders,
          ...corsHeaders(origin!),
        },
      });
    }

    // Parse and validate body
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
        status: 400,
        headers: { "Content-Type": "application/json", ...corsHeaders(origin!) },
      });
    }

    let validatedRequest: TranslationRequest;
    try {
      validatedRequest = validateRequest(body);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Invalid request";
      return new Response(JSON.stringify({ error: message }), {
        status: 400,
        headers: { "Content-Type": "application/json", ...corsHeaders(origin!) },
      });
    }

    // Record analytics asynchronously (never blocks or fails the request)
    if (env.ANALYTICS_KV && isValidUUID(clientId)) {
      ctx.waitUntil(
        recordAnalytics(env.ANALYTICS_KV, clientId, getTodayUTC()).catch(() => {
          // Silently ignore analytics errors
        }),
      );
    }

    // Call upstream
    const { translation, error } = await callUpstream(env, validatedRequest);

    if (translation) {
      return new Response(JSON.stringify({ translation }), {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          ...rateLimitHeaders,
          ...corsHeaders(origin!),
        },
      });
    }

    return new Response(JSON.stringify({ error: error ?? "Translation failed" }), {
      status: 502,
      headers: {
        "Content-Type": "application/json",
        ...rateLimitHeaders,
        ...corsHeaders(origin!),
      },
    });
  },
};
