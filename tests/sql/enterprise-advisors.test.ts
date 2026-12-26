import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { admin, asUser, createDb, createUser, expectError } from "./harness";

let db: PGlite;
let buyer: string;
let sysAdmin: string;

beforeAll(async () => {
  db = await createDb();
  buyer = await createUser(db, "buyer", "Normal Buyer");
  sysAdmin = await createUser(db, "buyer", "Enterprise Admin");
  await admin(db, "update public.users set role='admin' where id=$1", [sysAdmin]);
});

afterAll(async () => {
  await db?.close();
});

describe("Supabase Advisors hardening & Enterprise Admin", () => {
  it("keeps public_profiles safe with security_invoker=true and blocks direct trigger RPC calls", async () => {
    const viewOpts = await admin<{ reloptions: string[] | null }>(
      db,
      "select reloptions from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname='public_profiles'"
    );
    expect(viewOpts[0].reloptions).toContain("security_invoker=true");

    const pubRows = await asUser<{ full_name: string }>(db, null, "select full_name from public.public_profiles");
    expect(pubRows.length).toBeGreaterThanOrEqual(2);

    await expectError(asUser(db, null, "select public.handle_new_user()"), /permission denied/i);
    await expectError(asUser(db, buyer, "select public.order_items_after_status()"), /permission denied/i);
  });

  it("enforces admin-only feature flags and immutable admin audit logs", async () => {
    await expectError(
      asUser(db, buyer, "select public.admin_set_feature_flag('payments.payos_live_enabled', true)"),
      /FORBIDDEN/
    );
    await asUser(db, sysAdmin, "select public.admin_set_feature_flag('ai.workspace_enabled', false)");

    const flags = await asUser<{ enabled: boolean }>(
      db,
      null,
      "select enabled from public.feature_flags where key='ai.workspace_enabled'"
    );
    expect(flags[0].enabled).toBe(false);

    expect(await asUser(db, buyer, "select id from public.admin_audit_logs")).toHaveLength(0);
    const logs = await asUser<{ id: string; action: string }>(db, sysAdmin, "select id, action from public.admin_audit_logs");
    expect(logs).toHaveLength(1);
    expect(logs[0].action).toBe("feature_flag.updated");

    await expectError(admin(db, "delete from public.admin_audit_logs where id=$1", [logs[0].id]), /AUDIT_LOG_IMMUTABLE/);
  });

  it("exposes only published knowledge articles publicly", async () => {
    await admin(
      db,
      "insert into public.knowledge_articles (slug, title_vi, title_en, summary_vi, summary_en, body_vi, body_en, source_citation, published) values ('draft-hidden','Nháp','Draft','Tóm tắt nháp','Draft summary','Nội dung bài viết nháp đủ dài trên 20 ký tự.','Draft body longer than twenty characters.','Internal draft', false)"
    );
    const pub = await asUser<{ slug: string }>(db, null, "select slug from public.knowledge_articles");
    expect(pub.map((a) => a.slug)).toContain("rom-ra-nam-sinh-khoi");
    expect(pub.map((a) => a.slug)).not.toContain("draft-hidden");
    expect(await asUser(db, sysAdmin, "select slug from public.knowledge_articles where slug='draft-hidden'")).toHaveLength(1);
  });
});
