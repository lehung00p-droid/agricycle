import { createHash } from "node:crypto";
import { logger } from "@/lib/logger";

export const BREACHED_PASSWORD_ERROR =
  "Mật khẩu này từng bị rò rỉ trong các vụ lộ dữ liệu công khai. Vui lòng chọn mật khẩu mạnh và duy nhất.";

export interface BreachCheckResult {
  compromised: boolean;
  count: number;
  skipped?: boolean;
}

/**
 * Checks a candidate password against HaveIBeenPwned Pwned Passwords using k-anonymity:
 * only the first 5 uppercase hex characters of the SHA-1 digest ever leave the server.
 * Fails open on network errors/timeouts so registration is never blocked by an outage.
 */
export async function checkPasswordBreach(
  password: string,
  options: { fetchImpl?: typeof fetch; timeoutMs?: number } = {}
): Promise<BreachCheckResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 2500;
  const digest = createHash("sha1").update(password, "utf8").digest("hex").toUpperCase();
  const prefix = digest.slice(0, 5);
  const suffix = digest.slice(5);

  try {
    const res = await fetchImpl(`https://api.pwnedpasswords.com/range/${prefix}`, {
      method: "GET",
      headers: {
        "Add-Padding": "true",
        "User-Agent": "AgriCycle-PasswordCheck/1.0",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!res.ok) {
      logger.warn("auth.hibp.unavailable", { reason: `http_${res.status}` });
      return { compromised: false, count: 0, skipped: true };
    }

    const body = await res.text();
    for (const rawLine of body.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line) continue;
      const sep = line.indexOf(":");
      if (sep <= 0) continue;
      const lineSuffix = line.slice(0, sep).trim().toUpperCase();
      if (lineSuffix !== suffix) continue;
      const count = Number.parseInt(line.slice(sep + 1).trim(), 10);
      if (Number.isFinite(count) && count > 0) {
        return { compromised: true, count };
      }
      return { compromised: false, count: 0 };
    }
    return { compromised: false, count: 0 };
  } catch (err) {
    const reason =
      err instanceof Error && (err.name === "AbortError" || err.name === "TimeoutError")
        ? "timeout"
        : "network";
    logger.warn("auth.hibp.unavailable", { reason });
    return { compromised: false, count: 0, skipped: true };
  }
}

export async function assertPasswordNotBreached(
  password: string,
  options?: { fetchImpl?: typeof fetch; timeoutMs?: number }
): Promise<{ ok: true } | { ok: false; error: string }> {
  const result = await checkPasswordBreach(password, options);
  if (result.compromised) {
    return { ok: false, error: BREACHED_PASSWORD_ERROR };
  }
  return { ok: true };
}
