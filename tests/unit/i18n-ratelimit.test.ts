import { beforeEach, describe, expect, it, vi } from "vitest";
import { dictionary, localeOf } from "@/lib/i18n";
import { english } from "@/lib/i18n/catalog";
import {
  checkRateLimit,
  createUpstashRateLimitStore,
  resetRateLimits,
  resolveUpstashEnv,
  type RateLimitStore,
} from "@/lib/rate-limit";

describe("i18n dictionary & catalog", () => {
  it("normalizes locales safely and defaults to Vietnamese", () => {
    expect(localeOf("en")).toBe("en");
    expect(localeOf("vi")).toBe("vi");
    expect(localeOf("fr")).toBe("vi");
    expect(localeOf(undefined)).toBe("vi");
  });

  it("provides non-empty English translations for every catalog key", () => {
    const entries = Object.entries(english);
    expect(entries.length).toBeGreaterThan(100);
    for (const [key, value] of entries) {
      expect(typeof value, key).toBe("string");
      expect(value.trim().length, `empty translation for: ${key}`).toBeGreaterThan(0);
    }
  });

  it("formats currency, units, numbers, and Asia/Ho_Chi_Minh dates by locale", () => {
    const vi = dictionary("vi");
    const en = dictionary("en");

    expect(vi.t("Đối soát & nhập kho")).toBe("Đối soát & nhập kho");
    expect(en.t("Đối soát & nhập kho")).toBe(english["Đối soát & nhập kho"]);
    expect(en.label("tấn")).toBe("tonne");
    expect(en.label("custom-untranslated-token")).toBe("custom-untranslated-token");

    expect(vi.money("150000")).toBe("150.000\u00a0₫");
    expect(en.money("150000")).toBe("150,000\u00a0₫");
    expect(vi.formatVND(50000.4)).toBe("50.000\u00a0₫");
    expect(en.formatVND(50000.4)).toBe("50,000\u00a0₫");
    expect(vi.formatKg(1234.56, 1)).toBe("1.234,6");
    expect(en.formatKg(1234.56, 1)).toBe("1,234.6");

    // 2026-12-25T17:30:00Z = 2026-12-26 00:30 in Asia/Ho_Chi_Minh (UTC+7)
    const dt = en.formatDateTime("2026-12-25T17:30:00Z");
    expect(dt).toContain("26");
    expect(dt).toContain("00:30");
  });
});

describe("distributed rate-limit adapter", () => {
  beforeEach(() => {
    resetRateLimits();
    vi.restoreAllMocks();
  });

  it("uses injected store in checkRateLimit", async () => {
    const store: RateLimitStore = {
      check: vi.fn(async () => ({ ok: false, remaining: 0, retryAfterSec: 42 })),
    };
    const res = await checkRateLimit("custom:key", 5, 60_000, store);
    expect(res).toEqual({ ok: false, remaining: 0, retryAfterSec: 42 });
    expect(store.check).toHaveBeenCalledWith("custom:key", 5, 60_000);
  });

  it("enforces limits and initializes TTL via Upstash pipeline", async () => {
    const calls: unknown[] = [];
    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(input), body: JSON.parse(String(init?.body)) });
      const cmd = JSON.parse(String(init?.body)) as (string | number)[][];
      if (cmd[0][0] === "INCR") {
        const count = calls.filter((c) => (c as { body: string[][] }).body[0][0] === "INCR").length;
        const pttl = count === 1 ? -1 : 4500;
        return new Response(JSON.stringify([{ result: count }, { result: pttl }]), { status: 200 });
      }
      return new Response(JSON.stringify([{ result: 1 }]), { status: 200 });
    });

    const store = createUpstashRateLimitStore("https://redis.example.test/", "secret-token", undefined, mockFetch);
    const first = await store.check("mw:127.0.0.1:/login", 1, 5000);
    expect(first).toEqual({ ok: true, remaining: 0, retryAfterSec: 0 });
    // First hit had pttl=-1 so PEXPIRE must have been called
    expect(calls.some((c) => (c as { body: (string | number)[][] }).body[0][0] === "PEXPIRE")).toBe(true);

    const second = await store.check("mw:127.0.0.1:/login", 1, 5000);
    expect(second).toEqual({ ok: false, remaining: 0, retryAfterSec: 5 });
  });

  it("falls back to memory store on Upstash errors without leaking token or URL", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const secretUrl = "https://super-secret-upstash-host.example.test";
    const secretToken = "top-secret-bearer-token-value";
    const mockFetch = vi.fn(async () => {
      throw new Error(`network down: ${secretUrl} ${secretToken}`);
    });

    const store = createUpstashRateLimitStore(secretUrl, secretToken, undefined, mockFetch);
    const r1 = await store.check("fallback:k", 1, 5000, 1000);
    const r2 = await store.check("fallback:k", 1, 5000, 1001);
    expect(r1.ok).toBe(true);
    expect(r2.ok).toBe(false);

    const logged = warnSpy.mock.calls.map((args) => args.join(" ")).join("\n");
    expect(logged).toContain("rate_limit.fallback");
    expect(logged).not.toContain(secretUrl);
    expect(logged).not.toContain(secretToken);
  });

  it("prefers UPSTASH_REDIS_REST_* and falls back to Vercel KV_REST_API_* without mixing pairs", () => {
    expect(
      resolveUpstashEnv({
        UPSTASH_REDIS_REST_URL: "https://upstash.example",
        UPSTASH_REDIS_REST_TOKEN: "u-tok",
        KV_REST_API_URL: "https://kv.example",
        KV_REST_API_TOKEN: "kv-tok",
      })
    ).toEqual({ url: "https://upstash.example", token: "u-tok" });

    expect(
      resolveUpstashEnv({
        KV_REST_API_URL: "https://kv.example",
        KV_REST_API_TOKEN: "kv-tok",
      })
    ).toEqual({ url: "https://kv.example", token: "kv-tok" });

    expect(
      resolveUpstashEnv({
        UPSTASH_REDIS_REST_URL: "https://upstash.example",
        KV_REST_API_TOKEN: "kv-tok",
      })
    ).toBeNull();
  });
});
