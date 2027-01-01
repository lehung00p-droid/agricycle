import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { admin, asUser, createDb, createUser, expectError } from "./harness";

let db: PGlite;
let userA: string;
let userB: string;
let sysAdmin: string;

beforeAll(async () => {
  db = await createDb();
  userA = await createUser(db, "buyer", "P5 User A");
  userB = await createUser(db, "farmer", "P5 User B");
  sysAdmin = await createUser(db, "buyer", "P5 Admin");
  await admin(db, "update public.users set role='admin' where id=$1", [sysAdmin]);
});

afterAll(async () => {
  await db.close();
});

describe("Phase 5 SQL — Market alert opt-out preferences & AI eval logs", () => {
  it("QA-05-06: isolates alert preferences per user and respects opt-out flags", async () => {
    // Default before saving = true
    const defA = await asUser<{ ok: boolean }>(
      db,
      userA,
      "select public.should_notify_market_alert($1, 'price_volatility') as ok",
      [userA]
    );
    expect(defA[0].ok).toBe(true);

    // User A disables price_volatility alerts only
    await asUser(
      db,
      userA,
      "select public.upsert_market_alert_preferences(true, true, false, false)"
    );
    const pv = await asUser<{ ok: boolean }>(
      db,
      userA,
      "select public.should_notify_market_alert($1, 'price_volatility') as ok",
      [userA]
    );
    expect(pv[0].ok).toBe(false);
    const sm = await asUser<{ ok: boolean }>(
      db,
      userA,
      "select public.should_notify_market_alert($1, 'supply_match') as ok",
      [userA]
    );
    expect(sm[0].ok).toBe(true);

    // User A opts out of all
    await asUser(
      db,
      userA,
      "select public.upsert_market_alert_preferences(true, true, true, true)"
    );
    const allOff = await asUser<{ ok: boolean }>(
      db,
      userA,
      "select public.should_notify_market_alert($1, 'supply_match') as ok",
      [userA]
    );
    expect(allOff[0].ok).toBe(false);

    // User B cannot read or query User A preferences
    await expectError(
      asUser(db, userB, "select public.should_notify_market_alert($1, 'supply_match')", [userA]),
      /FORBIDDEN/
    );
    const bRows = await asUser(db, userB, "select * from public.market_alert_preferences where user_id=$1", [userA]);
    expect(bRows.length).toBe(0);
  });

  it("QA-05-07: restricts ai_eval_runs strictly to admins", async () => {
    await expectError(
      asUser(db, userA, "select public.record_ai_eval_run('v1', 10, 10, 100, 120, 'nope')"),
      /FORBIDDEN/
    );

    const id = (
      await asUser<{ id: string }>(
        db,
        sysAdmin,
        "select public.record_ai_eval_run('p5-vi-eval-v1', 12, 12, 100, 95, 'All offline eval cases passed') as id"
      )
    )[0].id;
    expect(id).toBeTruthy();

    const userRead = await asUser(db, userA, "select * from public.ai_eval_runs");
    expect(userRead.length).toBe(0);
    const adminRead = await asUser(db, sysAdmin, "select suite_version, passed_cases from public.ai_eval_runs where id=$1", [id]);
    expect(adminRead.length).toBe(1);
  });
});
