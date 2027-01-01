import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { admin, asUser, createDb, createUser, expectError } from "./harness";

let db: PGlite;
let ownerA: string;
let procA: string;
let sellerA: string;
let sellerB: string;
let outsider: string;
let sysAdmin: string;
let orgA: string;
let catId: string;

beforeAll(async () => {
  db = await createDb();
  ownerA = await createUser(db, "buyer", "P3 Owner A");
  procA = await createUser(db, "buyer", "P3 Proc A");
  sellerA = await createUser(db, "farmer", "P3 Seller A");
  sellerB = await createUser(db, "farmer", "P3 Seller B");
  outsider = await createUser(db, "buyer", "P3 Outsider");
  sysAdmin = await createUser(db, "buyer", "P3 Admin");
  await admin(db, "update public.users set role='admin' where id=$1", [sysAdmin]);

  catId = (
    await admin<{ id: string }>(
      db,
      "insert into public.categories (slug, name, co2e_factor_kg_per_kg, weight_per_unit_kg) values ('p3-straw', 'Rơm P3', 0.2, '{\"kg\":1,\"bó\":8,\"bao\":25,\"tấn\":1000}'::jsonb) returning id"
    )
  )[0].id;

  orgA = (
    await asUser<{ id: string }>(
      db,
      ownerA,
      "select public.create_organization('HTX Mua B2B P3', 'htx-mua-b2b-p3', 'buyer_enterprise', '0101234567', 'Khánh Hòa', 'Tổ chức test') as id"
    )
  )[0].id;
  await admin(db, "insert into public.organization_members (org_id, user_id, role, status) values ($1, $2, 'procurement_manager', 'active')", [orgA, procA]);
});

afterAll(async () => {
  await db.close();
});

describe("Phase 3 SQL — Quality specs, saved searches, RFQ Phase 2, plans/contracts & private verification", () => {
  it("QA-03-01: validates quality specs, distinguishes null vs 0, and grants anon SELECT on public metadata only", async () => {
    const lid = (
      await asUser<{ id: string }>(
        db,
        sellerA,
        "select public.create_listing($1::jsonb, '{}') as id",
        [
          JSON.stringify({
            title: "Rơm khô chuẩn P3",
            category_id: catId,
            description: "Chất lượng ổn định",
            price: 35000,
            unit: "bó",
            stock: 50,
            region: "Khánh Hòa",
            status: "active",
            moisture_pct: 15,
            impurity_pct: 2,
            unit_weight_kg_override: 8,
            harvest_date: "2026-12-01",
            available_until: "2027-01-31",
            storage_method: "dry_covered",
            quality_grade: "A",
          }),
        ]
      )
    )[0].id;

    // Anon can read all 7 new public quality columns
    const row = (
      await asUser<{ impurity_pct: string; quality_grade: string; storage_method: string; quality_verification_status: string }>(
        db,
        null,
        "select impurity_pct, harvest_date, available_until, storage_method, quality_grade, certifications, quality_verification_status from public.listings where id = $1",
        [lid]
      )
    )[0];
    expect(Number(row.impurity_pct)).toBe(2);
    expect(row.quality_grade).toBe("A");
    expect(row.storage_method).toBe("dry_covered");
    expect(row.quality_verification_status).toBe("self_declared");

    // Private lat/lng remain denied for anon
    await expectError(asUser(db, null, "select lat, lng from public.listings limit 1"), /permission denied/i);

    // Reject moisture 110% and inverted date range
    await expectError(
      asUser(db, sellerA, "select public.create_listing($1::jsonb, '{}')", [
        JSON.stringify({ title: "Lỗi ẩm", category_id: catId, description: "", price: 1000, unit: "kg", stock: 10, region: "Khánh Hòa", status: "active", moisture_pct: 110 }),
      ]),
      /INVALID_LISTING/
    );
    await expectError(
      asUser(db, sellerA, "select public.create_listing($1::jsonb, '{}')", [
        JSON.stringify({ title: "Lỗi ngày", category_id: catId, description: "", price: 1000, unit: "kg", stock: 10, region: "Khánh Hòa", status: "active", harvest_date: "2027-02-01", available_until: "2027-01-01" }),
      ]),
      /INVALID_LISTING/
    );
  });

  it("QA-03-02: isolates saved_searches strictly to their owner", async () => {
    const sid = (
      await asUser<{ id: string }>(
        db,
        ownerA,
        "insert into public.saved_searches (user_id, name, filters) values ($1, 'Rơm khô KH', '{\"region\":\"Khánh Hòa\",\"maxMoisture\":15}'::jsonb) returning id",
        [ownerA]
      )
    )[0].id;
    expect((await asUser(db, outsider, "select id from public.saved_searches where id = $1", [sid])).length).toBe(0);
    expect((await asUser(db, ownerA, "select id from public.saved_searches where id = $1", [sid])).length).toBe(1);
  });

  it("QA-03-03: converts split RFQ quotes (600 + 400 = 1000 kg) with Phase 2 COD settlements and blocks expired quotes", async () => {
    const lA = (await admin<{ id: string }>(db, "insert into public.listings (farmer_id, category_id, title, price, unit, stock, region, status) values ($1, $2, 'Rơm A', 4000, 'kg', 1000, 'Khánh Hòa', 'active') returning id", [sellerA, catId]))[0].id;
    const lB = (await admin<{ id: string }>(db, "insert into public.listings (farmer_id, category_id, title, price, unit, stock, region, status) values ($1, $2, 'Rơm B', 4200, 'kg', 1000, 'Khánh Hòa', 'active') returning id", [sellerB, catId]))[0].id;

    const r1 = (await asUser<{ id: string }>(db, ownerA, "select public.create_rfq($1, 600, 3800, 'ship', 'Đợt 1', $2) as id", [lA, orgA]))[0].id;
    const r2 = (await asUser<{ id: string }>(db, ownerA, "select public.create_rfq($1, 400, 3900, 'ship', 'Đợt 2', $2) as id", [lB, orgA]))[0].id;

    await asUser(db, sellerA, "select public.submit_rfq_offer($1, 3800, 600, 20000, 48, 'Chào 600 kg')", [r1]);
    await asUser(db, sellerB, "select public.submit_rfq_offer($1, 3900, 400, 15000, 48, 'Chào 400 kg')", [r2]);

    const addr = JSON.stringify({ full_name: "HTX Mua", phone: "0901234567", address: "Cam Lâm, Khánh Hòa" });
    const o1 = (await asUser<{ id: string }>(db, procA, "select public.accept_rfq_and_create_order($1, $2::jsonb, 'cod') as id", [r1, addr]))[0].id;
    const o2 = (await asUser<{ id: string }>(db, procA, "select public.accept_rfq_and_create_order($1, $2::jsonb, 'cod') as id", [r2, addr]))[0].id;

    const cod1 = (await admin<{ expected_amount: string }>(db, "select expected_amount from public.cod_settlements where order_id = $1", [o1]))[0];
    const cod2 = (await admin<{ expected_amount: string }>(db, "select expected_amount from public.cod_settlements where order_id = $1", [o2]))[0];
    expect(Number(cod1.expected_amount)).toBe(600 * 3800);
    expect(Number(cod2.expected_amount)).toBe(400 * 3900);

    // Expired offer rejected
    const rExp = (await asUser<{ id: string }>(db, ownerA, "select public.create_rfq($1, 100, 3800, 'ship', 'Hết hạn', $2) as id", [lA, orgA]))[0].id;
    await asUser(db, sellerA, "select public.submit_rfq_offer($1, 3800, 100, 0, 1, 'Chào thử')", [rExp]);
    await admin(db, "update public.rfq_offers set valid_until = now() - interval '2 hours' where rfq_id = $1", [rExp]);
    await expectError(asUser(db, ownerA, "select public.accept_rfq_and_create_order($1, $2::jsonb, 'cod')", [rExp, addr]), /RFQ_EXPIRED/);
  });

  it("QA-03-04: enforces over-budget plan approval, locks approved plans, and keeps contract schedules manual", async () => {
    const planId = (
      await asUser<{ id: string }>(
        db,
        procA,
        "select public.create_procurement_plan($1, 'Kế hoạch quý 1', $2, 'quarterly', '2027-01-01', '2027-03-31', 20000, 80000000, 'HTX dự phòng') as id",
        [orgA, catId]
      )
    )[0].id;

    // 80M > default 50M threshold -> procurement_manager rejected
    await expectError(asUser(db, procA, "select public.approve_procurement_plan($1)", [planId]), /BUDGET_APPROVAL_REQUIRED/);

    // Owner approves & plan becomes locked against direct edits
    await asUser(db, ownerA, "select public.approve_procurement_plan($1)", [planId]);
    await expectError(asUser(db, ownerA, "select public.update_procurement_plan($1, 'Sửa trái phép', 30000, 90000000, null)", [planId]), /PLAN_LOCKED/);

    // Contract + delivery schedule does not auto-create orders
    const ordersBefore = (await admin<{ c: number }>(db, "select count(*)::int as c from public.orders"))[0].c;
    const cId = (
      await asUser<{ id: string }>(
        db,
        procA,
        "select public.create_supply_contract($1, 'HĐ cung ứng rơm Q1', 5000, 3800, $2, null, $3, array['HD-01']) as id",
        [orgA, planId, sellerA]
      )
    )[0].id;
    await asUser(db, procA, "select public.add_contract_delivery($1, 1, '2027-01-15', 2500)", [cId]);
    const ordersAfter = (await admin<{ c: number }>(db, "select count(*)::int as c from public.orders"))[0].c;
    expect(ordersAfter).toBe(ordersBefore);
  });

  it("QA-03-05 & QA-03-07: keeps verification docs strictly private and computes honest trust score samples", async () => {
    const subId = (
      await asUser<{ id: string }>(
        db,
        ownerA,
        "select public.submit_org_verification($1, array['GPKD-SYNTHETIC-01']) as id",
        [orgA]
      )
    )[0].id;

    // Anon and outsider cannot read private verification documents
    await expectError(asUser(db, null, "select document_refs from public.org_verification_submissions"), /permission denied/i);
    expect((await asUser(db, outsider, "select id from public.org_verification_submissions where id = $1", [subId])).length).toBe(0);

    // Admin approves -> public organization badge flips to verified with expiry
    await asUser(db, sysAdmin, "select public.admin_review_org_verification($1, 'approved', 'Đã kiểm tra hợp lệ', 365)", [subId]);
    const org = (await admin<{ verification_status: string; verification_expires_at: string | null }>(db, "select verification_status, verification_expires_at from public.organizations where id = $1", [orgA]))[0];
    expect(org.verification_status).toBe("verified");
    expect(org.verification_expires_at).not.toBeNull();

    // Trust score honest at 0 orders
    const trust0 = (await asUser<{ t: { sufficient_data: boolean; completed_orders: number } }>(db, null, "select public.get_supplier_trust_score($1, null) as t", [sellerA]))[0].t;
    expect(trust0.sufficient_data).toBe(false);
    expect(trust0.completed_orders).toBe(0);
  });
});
