/**
 * Giới hạn tần suất theo cửa sổ trượt, lưu trong bộ nhớ của từng instance.
 * Đủ để chặn lạm dụng cơ bản; khi chạy nhiều instance/serverless nên thay bằng kho dùng chung (Upstash/Redis).
 */
type Bucket = number[];
const buckets = new Map<string, Bucket>();
let lastSweep = 0;

export interface RateLimitResult {
  ok: boolean;
  remaining: number;
  retryAfterSec: number;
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

export function clientIp(headers: Headers): string {
  return (
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    headers.get("x-real-ip") ||
    "unknown"
  );
}

export function resetRateLimits() {
  buckets.clear();
}
