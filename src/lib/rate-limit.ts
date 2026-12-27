import { logger } from "@/lib/logger";

/**
 * Giới hạn tần suất theo cửa sổ trượt (hỗ trợ Upstash Redis REST cho môi trường đa instance
 * và fallback an toàn sang bộ nhớ cục bộ khi phát triển hoặc khi mất kết nối Redis).
 */
type Bucket = number[];
const buckets = new Map<string, Bucket>();
let lastSweep = 0;

export interface RateLimitResult {
  ok: boolean;
  remaining: number;
  retryAfterSec: number;
}

export interface RateLimitStore {
  check(key: string, limit: number, windowMs: number, now?: number): Promise<RateLimitResult>;
}

export function rateLimit(key: string, limit: number, windowMs: number, now = Date.now()): RateLimitResult {
  if (now - lastSweep > 60_000) {
    lastSweep = now;
    buckets.forEach((b, k) => {
      if (b.length === 0 || now - b[b.length - 1] > windowMs * 2) buckets.delete(k);
    });
  }
  const arr = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (arr.length >= limit) {
    buckets.set(key, arr);
    return { ok: false, remaining: 0, retryAfterSec: Math.max(1, Math.ceil((windowMs - (now - arr[0])) / 1000)) };
  }
  arr.push(now);
  buckets.set(key, arr);
  return { ok: true, remaining: limit - arr.length, retryAfterSec: 0 };
}

export function createMemoryRateLimitStore(): RateLimitStore {
  return {
    async check(key, limit, windowMs, now = Date.now()) {
      return rateLimit(key, limit, windowMs, now);
    },
  };
}

const memoryStore = createMemoryRateLimitStore();

export function createUpstashRateLimitStore(
  url: string,
  token: string,
  fallback: RateLimitStore = memoryStore,
  fetchImpl: typeof fetch = fetch
): RateLimitStore {
  const baseUrl = url.replace(/\/$/, "");

  async function pipeline(commands: (string | number)[][]): Promise<{ result?: unknown; error?: string }[]> {
    const res = await fetchImpl(`${baseUrl}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(commands),
      cache: "no-store",
      signal: AbortSignal.timeout(1500),
    });
    if (!res.ok) throw new Error(`HTTP_${res.status}`);
    const data = (await res.json()) as unknown;
    if (!Array.isArray(data)) throw new Error("INVALID_PIPELINE_RESPONSE");
    return data as { result?: unknown; error?: string }[];
  }

  return {
    async check(key, limit, windowMs, now = Date.now()) {
      const redisKey = `rl:${key}`;
      const safeWindowMs = Math.max(1, Math.floor(windowMs));
      try {
        const res = await pipeline([
          ["INCR", redisKey],
          ["PTTL", redisKey],
        ]);
        const countRaw = res[0]?.result;
        const pttlRaw = res[1]?.result;
        if (res[0]?.error || res[1]?.error || typeof countRaw !== "number" || typeof pttlRaw !== "number") {
          throw new Error("PIPELINE_ERROR");
        }
        let ttlMs = pttlRaw;
        if (ttlMs < 0) {
          const expireRes = await pipeline([["PEXPIRE", redisKey, safeWindowMs]]);
          if (expireRes[0]?.error) throw new Error("EXPIRE_ERROR");
          ttlMs = safeWindowMs;
        }
        const ok = countRaw <= limit;
        return {
          ok,
          remaining: Math.max(0, limit - countRaw),
          retryAfterSec: ok ? 0 : Math.max(1, Math.ceil(ttlMs / 1000)),
        };
      } catch {
        logger.warn("rate_limit.fallback", { backend: "upstash" });
        return fallback.check(key, limit, safeWindowMs, now);
      }
    },
  };
}

let cachedUpstashKey = "";
let cachedUpstashStore: RateLimitStore | null = null;

export function resolveUpstashEnv(
  env: Record<string, string | undefined> = process.env
): { url: string; token: string } | null {
  const upstashUrl = (env.UPSTASH_REDIS_REST_URL || "").trim();
  const upstashToken = (env.UPSTASH_REDIS_REST_TOKEN || "").trim();
  if (upstashUrl && upstashToken) return { url: upstashUrl, token: upstashToken };

  const kvUrl = (env.KV_REST_API_URL || "").trim();
  const kvToken = (env.KV_REST_API_TOKEN || "").trim();
  if (kvUrl && kvToken) return { url: kvUrl, token: kvToken };

  return null;
}

function getDefaultStore(): RateLimitStore {
  const cfg = resolveUpstashEnv();
  if (!cfg) return memoryStore;
  const cacheKey = `${cfg.url}|${cfg.token.length}`;
  if (!cachedUpstashStore || cachedUpstashKey !== cacheKey) {
    cachedUpstashKey = cacheKey;
    cachedUpstashStore = createUpstashRateLimitStore(cfg.url, cfg.token, memoryStore);
  }
  return cachedUpstashStore;
}

export async function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  store?: RateLimitStore
): Promise<RateLimitResult> {
  return (store ?? getDefaultStore()).check(key, limit, windowMs);
}

export function clientIp(headers: Headers): string {
  return (
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    headers.get("x-real-ip") ||
    "unknown"
  );
}

export function resetRateLimits() {
  buckets.clear();
  cachedUpstashKey = "";
  cachedUpstashStore = null;
}
