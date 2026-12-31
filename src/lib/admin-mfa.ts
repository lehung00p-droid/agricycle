export interface AdminMfaStatus {
  enforced: boolean;
  currentLevel: "aal1" | "aal2" | "unknown";
  nextLevel: "aal1" | "aal2" | "unknown";
  satisfied: boolean;
}

export function isAdminMfaEnforced(env: Record<string, string | undefined> = process.env): boolean {
  return (env.REQUIRE_ADMIN_MFA || "").trim().toLowerCase() === "true";
}

export function evaluateAdminMfa(
  currentLevel: string | null | undefined,
  nextLevel: string | null | undefined,
  enforced = isAdminMfaEnforced()
): AdminMfaStatus {
  const cur = currentLevel === "aal2" || currentLevel === "aal1" ? currentLevel : "unknown";
  const nxt = nextLevel === "aal2" || nextLevel === "aal1" ? nextLevel : "unknown";
  return {
    enforced,
    currentLevel: cur,
    nextLevel: nxt,
    satisfied: !enforced || cur === "aal2",
  };
}

export async function getAdminMfaStatus(supabase: {
  auth: {
    mfa?: {
      getAuthenticatorAssuranceLevel: () => Promise<{
        data?: { currentLevel?: string | null; nextLevel?: string | null } | null;
        error?: unknown;
      }>;
    };
  };
}): Promise<AdminMfaStatus> {
  const enforced = isAdminMfaEnforced();
  try {
    if (!supabase.auth.mfa?.getAuthenticatorAssuranceLevel) {
      return evaluateAdminMfa(null, null, enforced);
    }
    const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error || !data) return evaluateAdminMfa(null, null, enforced);
    return evaluateAdminMfa(data.currentLevel, data.nextLevel, enforced);
  } catch {
    return evaluateAdminMfa(null, null, enforced);
  }
}
