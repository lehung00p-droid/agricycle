import { describe, expect, it } from "vitest";
import { redactSensitiveFields } from "@/lib/logger";
import { isAdminMfaEnforced } from "@/lib/admin-mfa";

describe("Phase 8 Unit — Log redaction, correlation ID & release guards", () => {
  it("QA-08-05: redacts secrets and PII recursively from structured log fields", () => {
    const out = redactSensitiveFields({
      event: "test",
      status: 200,
      apiKey: "secret-123",
      userEmail: "user@example.com",
      phone: "0900000000",
      nested: { accessToken: "tok-xyz", safeCount: 3 },
    });
    expect(out.status).toBe(200);
    expect(out.apiKey).toBe("[redacted]");
    expect(out.userEmail).toBe("[redacted]");
    expect(out.phone).toBe("[redacted]");
    expect((out.nested as Record<string, unknown>).accessToken).toBe("[redacted]");
    expect((out.nested as Record<string, unknown>).safeCount).toBe(3);
  });

  it("QA-08-03: reads REQUIRE_ADMIN_MFA flag safely without throwing", () => {
    expect(isAdminMfaEnforced({ REQUIRE_ADMIN_MFA: "true" })).toBe(true);
    expect(isAdminMfaEnforced({ REQUIRE_ADMIN_MFA: "false" })).toBe(false);
    expect(isAdminMfaEnforced({})).toBe(false);
  });
});
