/**
 * @vitest-environment node
 *
 * Tests for the translation proxy worker handler itself (imported, not
 * copied): origin policy, validation, upstream shaping, rate limiting.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import worker, { type Env } from "./worker";

const EXT_ORIGIN = "chrome-extension://abcdefghijklmnopabcdefghijklmnop";

function makeEnv(overrides: Partial<Env> = {}): Env {
  return {
    NARA_ROUTER_API_KEY: "test-key",
    ALLOWED_ORIGINS: "http://localhost:5173",
    ...overrides,
  };
}

function translateRequest(body: unknown, origin: string | null = EXT_ORIGIN): Request {
  return new Request("https://proxy.example/api/translate", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(origin ? { Origin: origin } : {}),
      "CF-Connecting-IP": "203.0.113.7",
    },
    body: JSON.stringify(body),
  });
}

function upstreamReply(content: string): Response {
  return new Response(JSON.stringify({ choices: [{ message: { content } }] }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

const ctx = { waitUntil: () => {} };

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("translate proxy worker", () => {
  it("accepts any well-formed extension origin (unpacked IDs vary per machine)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => upstreamReply("تاب‌آوری")),
    );
    const res = await worker.fetch(
      translateRequest({ text: "resilience", sourceLang: "en", targetLang: "fa" }),
      makeEnv(),
      ctx,
    );
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ translation: "تاب‌آوری" });
  });

  it("rejects non-extension origins that are not allowlisted", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => upstreamReply("x")),
    );
    const res = await worker.fetch(
      translateRequest({ text: "hello" }, "https://evil.example"),
      makeEnv(),
      ctx,
    );
    expect(res.status).toBe(403);
  });

  it("rejects requests without an Origin header", async () => {
    const res = await worker.fetch(translateRequest({ text: "hello" }, null), makeEnv(), ctx);
    expect(res.status).toBe(403);
  });

  it("validates text presence and length", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => upstreamReply("x")),
    );
    const missing = await worker.fetch(translateRequest({}), makeEnv(), ctx);
    expect(missing.status).toBe(400);
    const tooLong = await worker.fetch(translateRequest({ text: "a".repeat(501) }), makeEnv(), ctx);
    expect(tooLong.status).toBe(400);
  });

  it("strips think blocks and keeps only the meaning line for a single word", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => upstreamReply("<think>reasoning</think>\nتاب‌آوری\nextra explanation")),
    );
    const res = await worker.fetch(translateRequest({ text: "resilience" }), makeEnv(), ctx);
    await expect(res.json()).resolves.toEqual({ translation: "تاب‌آوری" });
  });

  it("keeps multiline output and scales max_tokens for sentences", async () => {
    let sentBody: { max_tokens?: number } = {};
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: RequestInit) => {
        sentBody = JSON.parse(String(init.body)) as { max_tokens?: number };
        return upstreamReply("خط اول\nخط دوم");
      }),
    );
    const sentence = "This is a longer sentence that needs a full translation please.";
    const res = await worker.fetch(translateRequest({ text: sentence }), makeEnv(), ctx);
    await expect(res.json()).resolves.toEqual({ translation: "خط اول\nخط دوم" });
    expect(sentBody.max_tokens).toBeGreaterThan(80);
  });

  it("rate limits a single client after 30 requests in a window", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => upstreamReply("سلام")),
    );
    const env = makeEnv();
    let lastStatus = 0;
    for (let i = 0; i < 31; i++) {
      const req = translateRequest({ text: "hello" });
      req.headers.set("X-Client-Id", "123e4567-e89b-42d3-a456-426614174000");
      const res = await worker.fetch(req, env, ctx);
      lastStatus = res.status;
    }
    expect(lastStatus).toBe(429);
  });
});
