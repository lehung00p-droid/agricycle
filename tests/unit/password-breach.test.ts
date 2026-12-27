import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  assertPasswordNotBreached,
  BREACHED_PASSWORD_ERROR,
  checkPasswordBreach,
} from "@/lib/password-breach";

function sha1Upper(value: string) {
  return createHash("sha1").update(value, "utf8").digest("hex").toUpperCase();
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("HIBP k-anonymity password breach check (offline)", () => {
  it("detects a breached password while sending only the 5-char SHA-1 prefix", async () => {
    const candidate = "Password123!";
    const digest = sha1Upper(candidate);
    const prefix = digest.slice(0, 5);
    const suffix = digest.slice(5);

    const fetchImpl = vi.fn().mockImplementation(async () =>
      new Response(
        `00000000000000000000000000000000000:0\r\n${suffix}:4219\r\n`,
        { status: 200 }
      )
    );

    const res = await checkPasswordBreach(candidate, { fetchImpl });
    expect(res).toEqual({ compromised: true, count: 4219 });

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`https://api.pwnedpasswords.com/range/${prefix}`);
    expect(url).not.toContain(candidate);
    expect(url).not.toContain(suffix);
    expect((init.headers as Record<string, string>)["Add-Padding"]).toBe("true");

    const assertion = await assertPasswordNotBreached(candidate, { fetchImpl });
    expect(assertion).toEqual({ ok: false, error: BREACHED_PASSWORD_ERROR });
  });

  it("ignores padded :0 entries and accepts unbreached passwords", async () => {
    const candidate = "AgriCyc!e_2026_Unique#918273";
    const suffix = sha1Upper(candidate).slice(5);

    const fetchImpl = vi.fn().mockImplementation(async () =>
      new Response(`${suffix}:0\r\nFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF:12\r\n`, { status: 200 })
    );

    const res = await checkPasswordBreach(candidate, { fetchImpl });
    expect(res).toEqual({ compromised: false, count: 0 });
    expect(await assertPasswordNotBreached(candidate, { fetchImpl })).toEqual({ ok: true });
  });

  it("fails open on timeout, network errors, and HTTP 503 without logging secrets", async () => {
    const candidate = "SecretPassphrase!987654";
    const digest = sha1Upper(candidate);
    const warnSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const warnConsoleSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    const timeoutErr = new Error("timed out");
    timeoutErr.name = "AbortError";

    const cases = [
      vi.fn().mockRejectedValue(timeoutErr),
      vi.fn().mockRejectedValue(new Error("ECONNRESET")),
      vi.fn().mockResolvedValue(new Response("Service Unavailable", { status: 503 })),
    ];

    for (const fetchImpl of cases) {
      const res = await checkPasswordBreach(candidate, { fetchImpl });
      expect(res).toEqual({ compromised: false, count: 0, skipped: true });
    }

    const logged = [...warnSpy.mock.calls, ...warnConsoleSpy.mock.calls]
      .flat()
      .map(String)
      .join(" ");
    expect(logged).not.toContain(candidate);
    expect(logged).not.toContain(digest);
    expect(logged).not.toContain(digest.slice(0, 5));
  });
});
