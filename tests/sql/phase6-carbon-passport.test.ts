import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { admin, asUser, createDb, createUser, expectError } from "./harness";

let db: PGlite;
let farmer: string;
let outsider: string;
let sysAdmin: string;
let catId: string;

beforeAll(async () => {
  db = await createDb();
  farmer = await createUser(db, "farmer", "P6 Farmer");
  outsider = await createUser(db, "buyer", "P6 Outsider");
  sysAdmin = await createUser(db, "buyer", "P6 Admin");
  await admin(db, "update public.users set role='admin' where id=$1", [sysAdmin]);
  catId = (
    await admin<{ id: string }>(
      db,
      "insert into public.categories (slug, name, co2e_factor_kg_per_kg, weight_per_unit_kg) values ('p6-straw', 'Rơm P6', 0.2, '{\"kg\":1}'::jsonb) returning id"
    )
  )[0].id;
});

afterAll(async () => {
  await db.close();
});

describe("Phase 6 SQL — Batch mass conservation, QR revocation & carbon evidence audit", () => {
  it("QA-06-01 & QA-06-06: enforces 1000kg -> split 600/400, blocks 1100 over-split, merges back to 1000, revokes QR cleanly", async () => {
    const parent = (
      await asUser<{ id: string; batch_code: string }>(
        db,
        farmer,
        "select * from public.create_material_batch('Khánh Hòa', '2027-01-06', 1000, $1, null, null, 12, 'A', 'Compost')",
        [catId]
      )
    )[0];

    // Block over-split (1100 > 1000)
    await expectError(
      asUser(
        db,
        farmer,
        "select public.split_material_batch($1, '[{\"quantity_kg\":600},{\"quantity_kg\":500}]'::jsonb)",
        [parent.id]
      ),
      /MASS_CONSERVATION_VIOLATION/
    );

    // Valid split 600 / 400
    const childrenRes = await asUser<{ children: { id: string; batch_code: string; quantity_kg: number }[] }>(
      db,
      farmer,
      "select public.split_material_batch($1, '[{\"quantity_kg\":600},{\"quantity_kg\":400}]'::jsonb) as children",
      [parent.id]
    );
    const children = childrenRes[0].children;
    expect(children.length).toBe(2);

    const parentAfter = await admin<{ remaining_kg: string }>(
      db,
      "select remaining_kg from public.material_batches where id=$1",
      [parent.id]
    );
    expect(Number(parentAfter[0].remaining_kg)).toBe(0);

    // Merge 600 + 400 back into 1000
    const merged = (
      await asUser<{ id: string; batch_code: string; total_kg: string }>(
        db,
        farmer,
        "select * from public.merge_material_batches(array[$1::uuid, $2::uuid], 'Khánh Hòa', '2027-01-07', 'Mushroom')",
        [children[0].id, children[1].id]
      )
    )[0];
    expect(Number(merged.total_kg)).toBe(1000);

    // Guest passport scan: zero PII, chain valid
    const guestScan = (
      await admin<{ p: { batch_code: string; remaining_kg: number; chain_valid: boolean; privileged: boolean; qr_revoked: boolean } }>(
        db,
        "select public.get_material_passport($1) as p",
        [merged.batch_code]
      )
    )[0].p;
    expect(guestScan.chain_valid).toBe(true);
    expect(guestScan.remaining_kg).toBe(1000);
    expect(guestScan.qr_revoked).toBe(false);
    expect(JSON.stringify(guestScan)).not.toContain("P6 Farmer");

    // Revoke QR -> flagged on passport, blocks future split, preserves history
    await asUser(db, farmer, "select public.revoke_material_batch_qr($1, 'Phát hiện lỗi nhãn in')", [merged.id]);
    const revokedScan = (
      await admin<{ p: { qr_revoked: boolean; qr_revoked_reason: string; events: unknown[] } }>(
        db,
        "select public.get_material_passport($1) as p",
        [merged.batch_code]
      )
    )[0].p;
    expect(revokedScan.qr_revoked).toBe(true);
    expect(revokedScan.qr_revoked_reason).toContain("lỗi nhãn");
    expect(revokedScan.events.length).toBeGreaterThanOrEqual(2);

    await expectError(
      asUser(db, farmer, "select public.split_material_batch($1, '[{\"quantity_kg\":100}]'::jsonb)", [merged.id]),
      /BATCH_REVOKED/
    );
  });

  it("QA-06-02: isolates carbon evidence, keeps self_declared until admin review, audits amendments immutably", async () => {
    const evId = (
      await asUser<{ id: string }>(
        db,
        farmer,
        "select public.submit_carbon_evidence('weighbridge', null, null, null, 1000, 25, 'truck_2_5t', 'diesel', 'doc://wb-001') as id"
      )
    )[0].id;

    // Starts self_declared
    const row1 = await admin<{ verification_status: string; version: number }>(
      db,
      "select verification_status, version from public.carbon_evidence_records where id=$1",
      [evId]
    );
    expect(row1[0].verification_status).toBe("self_declared");
    expect(row1[0].version).toBe(1);

    // Outsider cannot read evidence
    const outsiderRead = await asUser(db, outsider, "select id from public.carbon_evidence_records where id=$1", [evId]);
    expect(outsiderRead.length).toBe(0);

    // Non-admin cannot verify
    await expectError(
      asUser(db, farmer, "select public.review_carbon_evidence($1, 'verified', 'self')", [evId]),
      /FORBIDDEN/
    );

    // Admin verifies
    await asUser(db, sysAdmin, "select public.review_carbon_evidence($1, 'verified', 'Đã đối chiếu phiếu cân')", [evId]);

    // Amend verified evidence -> version bumps to 2, resets to pending, audit row preserved
    const nextVer = (
      await asUser<{ v: number }>(
        db,
        farmer,
        "select public.amend_carbon_evidence($1, 980, 26, 'doc://wb-002', 'Hiệu chỉnh cân') as v",
        [evId]
      )
    )[0].v;
    expect(nextVer).toBe(2);

    const row2 = await admin<{ verification_status: string; version: number }>(
      db,
      "select verification_status, version from public.carbon_evidence_records where id=$1",
      [evId]
    );
    expect(row2[0].verification_status).toBe("pending");
    expect(row2[0].version).toBe(2);

    const auditCount = await admin<{ c: string }>(
      db,
      "select count(*)::text as c from public.carbon_evidence_audit where evidence_id=$1",
      [evId]
    );
    expect(Number(auditCount[0].c)).toBe(3);

    await expectError(
      admin(db, "delete from public.carbon_evidence_audit where evidence_id=$1", [evId]),
      /AUDIT_LOG_IMMUTABLE/
    );
  });
});
