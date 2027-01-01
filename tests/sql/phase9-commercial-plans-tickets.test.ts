import { describe, expect, it } from "vitest";
import { admin, asUser, createDb, createUser, expectError } from "./harness";

describe("Phase 9 SQL — Commercial plans, entitlements, API keys & support tickets SLA", () => {
  it("QA-09-02/03/04: enforces ticket RLS/SLA/audit, safe pilot fee defaults & org entitlement expiry", async () => {
    const db = await createDb();
    try {
      const ownerId = await createUser(db, "farmer", "HTX Owner");
      const memberId = await createUser(db, "farmer", "HTX Member");
      const outsiderId = await createUser(db, "buyer", "Outsider Buyer");
      const adminId = await createUser(db, "farmer", "Platform Admin");
      await admin(db, "update public.users set role='admin' where id=$1", [adminId]);

      const orgRows = await asUser<{ id: string }>(
        db,
        ownerId,
        "select public.create_organization('HTX Rom Cam Lam', 'htx-rom-cam-lam', 'cooperative', 'Khánh Hòa', 'Pilot org') as id"
      );
      const orgId = orgRows[0].id;
      await admin(
        db,
        "insert into public.organization_members (org_id, user_id, role, status) values ($1, $2, 'member', 'active')",
        [orgId, memberId]
      );

      // QA-09-03: safe non-charging seed defaults
      const fees = await admin<{
        version: string;
        rate_bps: number;
        waiver_pct: number;
        live_charging_enabled: boolean;
      }>(db, "select version, rate_bps, waiver_pct, live_charging_enabled from public.commercial_fee_configs where version='FEE-2027.1-PILOT'");
      expect(fees).toHaveLength(1);
      expect(fees[0]).toMatchObject({
        version: "FEE-2027.1-PILOT",
        rate_bps: 200,
        waiver_pct: 100,
        live_charging_enabled: false,
      });

      const plans = await admin<{ code: string; live_billing_enabled: boolean }>(
        db,
        "select code, live_billing_enabled from public.subscription_plans order by code"
      );
      expect(plans.map((p) => p.code)).toEqual(["coop_pro", "enterprise", "free"]);
      expect(plans.every((p) => p.live_billing_enabled === false)).toBe(true);

      // QA-09-02: support ticket creation, SLA, RLS isolation & escalation audit
      const ticketRows = await asUser<{ id: string }>(
        db,
        memberId,
        "select public.create_support_ticket('onboarding', 'Ho tro nhap CSV', 'Can huong dan nhap 20 dong rơm', 'high', $1) as id",
        [orgId]
      );
      const ticketId = ticketRows[0].id;
      const ticketMeta = await admin<{ sla_ok: boolean }>(
        db,
        "select (sla_due_at > created_at) as sla_ok from public.support_tickets where id=$1",
        [ticketId]
      );
      expect(ticketMeta[0].sla_ok).toBe(true);

      const outsiderRead = await asUser(
        db,
        outsiderId,
        "select id from public.support_tickets where id=$1",
        [ticketId]
      );
      expect(outsiderRead).toHaveLength(0);

      const updated = await asUser<{ res: { status: string; escalated_at: string | null } }>(
        db,
        adminId,
        "select public.update_support_ticket_status($1, 'in_progress', $2, 'Dang xu ly', true) as res",
        [ticketId, adminId]
      );
      expect(updated[0].res.status).toBe("in_progress");
      expect(updated[0].res.escalated_at).toBeTruthy();

      const auditRows = await admin<{ action: string }>(
        db,
        "select action from public.admin_audit_logs where target_type='support_ticket' and target_id=$1",
        [ticketId]
      );
      expect(auditRows[0]?.action).toBe("support_ticket.escalated");

      // QA-09-04: trial -> allow -> quota -> revoke -> expire -> fallback free without deleting history
      await asUser(
        db,
        adminId,
        "select public.set_organization_plan($1, 'coop_pro', 'trial', now() + interval '7 days', null)",
        [orgId]
      );
      const entActive = await asUser<{ res: { allowed: boolean; effective_plan: string; max_api_keys: number } }>(
        db,
        ownerId,
        "select public.check_org_entitlement($1, 'api_access') as res",
        [orgId]
      );
      expect(entActive[0].res.allowed).toBe(true);
      expect(entActive[0].res.effective_plan).toBe("coop_pro");
      expect(entActive[0].res.max_api_keys).toBe(2);

      const h1 = "a".repeat(64);
      const h2 = "b".repeat(64);
      const h3 = "c".repeat(64);
      const k1 = (
        await asUser<{ id: string }>(
          db,
          ownerId,
          "select public.issue_org_api_key($1, 'agc_live1', $2, array['read:listings'], 500) as id",
          [orgId, h1]
        )
      )[0].id;
      await asUser(
        db,
        ownerId,
        "select public.issue_org_api_key($1, 'agc_live2', $2, array['read:listings'], 500)",
        [orgId, h2]
      );

      // Plain member and outsider cannot issue API keys
      await expectError(
        asUser(db, memberId, "select public.issue_org_api_key($1, 'agc_mem', $2, array['read:listings'], 100)", [orgId, h3]),
        /FORBIDDEN_ORG_ROLE/
      );
      await expectError(
        asUser(db, outsiderId, "select public.issue_org_api_key($1, 'agc_out', $2, array['read:listings'], 100)", [orgId, h3]),
        /FORBIDDEN_ORG_ROLE/
      );

      // Quota cap (max_api_keys = 2)
      await expectError(
        asUser(db, ownerId, "select public.issue_org_api_key($1, 'agc_over', $2, array['read:listings'], 500)", [orgId, h3]),
        /API_KEY_LIMIT_REACHED/
      );

      // Revoke first key
      const revoked = await asUser<{ ok: boolean }>(
        db,
        ownerId,
        "select public.revoke_org_api_key($1) as ok",
        [k1]
      );
      expect(revoked[0].ok).toBe(true);

      // Expire trial -> falls back to free, blocks new API key, preserves historical rows
      await asUser(
        db,
        adminId,
        "select public.set_organization_plan($1, 'coop_pro', 'trial', now() - interval '1 day', null)",
        [orgId]
      );
      const entExpired = await asUser<{ res: { allowed: boolean; effective_plan: string; reason: string } }>(
        db,
        ownerId,
        "select public.check_org_entitlement($1, 'api_access') as res",
        [orgId]
      );
      expect(entExpired[0].res).toMatchObject({
        allowed: false,
        effective_plan: "free",
        reason: "trial_expired",
      });

      await expectError(
        asUser(db, ownerId, "select public.issue_org_api_key($1, 'agc_exp', $2, array['read:listings'], 100)", [orgId, h3]),
        /PLAN_ENTITLEMENT_DENIED/
      );

      // Historical data preserved (not deleted)
      const histKeys = await admin<{ c: string }>(
        db,
        "select count(*)::text as c from public.org_api_keys where org_id=$1",
        [orgId]
      );
      expect(Number(histKeys[0].c)).toBe(2);
    } finally {
      await db.close();
    }
  });
});
