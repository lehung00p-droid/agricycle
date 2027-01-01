import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { admin, asUser, createDb, createUser, expectError } from "./harness";

let db: PGlite;
let farmer: string;
let buyerA: string;
let buyerB: string;
let sysAdmin: string;
let catId: string;

beforeAll(async () => {
  db = await createDb();
  farmer = await createUser(db, "farmer", "P1 Farmer");
  buyerA = await createUser(db, "buyer", "P1 Buyer A");
  buyerB = await createUser(db, "buyer", "P1 Buyer B");
  sysAdmin = await createUser(db, "buyer", "P1 Admin");
  await admin(db, "update public.users set role='admin' where id=$1", [sysAdmin]);

  catId = (
    await admin<{ id: string }>(
      db,
      "insert into public.categories (slug, name, co2e_factor_kg_per_kg, weight_per_unit_kg) values ('p1-straw','Rơm P1',0.2,'{\"kg\":1,\"bao\":25,\"bó\":8,\"tấn\":1000}'::jsonb) returning id"
    )
  )[0].id;
});

afterAll(async () => {
  await db.close();
});

describe("Phase 1 SQL — Demands/AI consistency, 34 provinces, units, privacy & consent", () => {
  it("enforces public non-expired visibility on buyer_demands for anon matching /ai RPC", async () => {
    const orgA = (
      await asUser<{ id: string }>(
        db,
        buyerA,
        "select public.create_organization('HTX A', 'htx-a-p1', 'cooperative', 'Khánh Hòa', null, null) as id"
      )
    )[0].id;

    await asUser(
      db,
      buyerA,
      "insert into public.buyer_demands (buyer_id, category_id, title, quantity_kg, delivery_region, status, visibility) values ($1, $2, 'Nhu cầu công khai 1', 500, 'Khánh Hòa', 'open', 'public')",
      [buyerA, catId]
    );
    await asUser(
      db,
      buyerA,
      "insert into public.buyer_demands (buyer_id, category_id, title, quantity_kg, delivery_region, status, visibility) values ($1, $2, 'Nhu cầu riêng tư', 200, 'Khánh Hòa', 'open', 'private')",
      [buyerA, catId]
    );
    await asUser(
      db,
      buyerA,
      "insert into public.buyer_demands (buyer_id, buyer_org_id, category_id, title, quantity_kg, delivery_region, status, visibility) values ($1, $2, $3, 'Nhu cầu nội bộ HTX A', 300, 'Khánh Hòa', 'open', 'org_only')",
      [buyerA, orgA, catId]
    );
    await asUser(
      db,
      buyerA,
      "insert into public.buyer_demands (buyer_id, category_id, title, quantity_kg, delivery_region, needed_by, status, visibility) values ($1, $2, 'Nhu cầu hết hạn', 400, 'Khánh Hòa', '2020-01-01', 'open', 'public')",
      [buyerA, catId]
    );
    await asUser(
      db,
      buyerA,
      "insert into public.buyer_demands (buyer_id, category_id, title, quantity_kg, delivery_region, status, visibility) values ($1, $2, 'Nhu cầu đã đóng', 600, 'Khánh Hòa', 'closed', 'public')",
      [buyerA, catId]
    );

    // Anon MUST NOT fail on is_org_member and MUST only see the 1 public non-expired open demand
    const anonRows = await asUser<{ title: string }>(db, null, "select title from public.buyer_demands");
    expect(anonRows.map((r) => r.title)).toEqual(["Nhu cầu công khai 1"]);

    const rpcAnon = (
      await asUser<{ data: { open_demands_count: number; open_demands_scope: string } }>(
        db,
        null,
        "select public.get_market_price_reference(null, null) as data"
      )
    )[0].data;
    expect(rpcAnon.open_demands_count).toBe(1);
    expect(rpcAnon.open_demands_scope).toBe("public_active");

    // Cross-tenant: Buyer B sees public demand only, NOT Buyer A's private, org_only, expired, or closed demands
    const bRows = await asUser<{ title: string }>(db, buyerB, "select title from public.buyer_demands");
    expect(bRows.map((r) => r.title)).toEqual(["Nhu cầu công khai 1"]);

    // Owner Buyer A sees all 5
    const aRows = await asUser(db, buyerA, "select id from public.buyer_demands");
    expect(aRows.length).toBe(5);
  });

  it("maps former provinces, rejects ambiguous macro-regions, preserves region_original, and supports manual confirm", async () => {
    const createOne = async (title: string, region: string) =>
      (
        await asUser<{ id: string }>(
          db,
          farmer,
          "insert into public.listings (farmer_id, category_id, title, price, unit, stock, region, status) values ($1, $2, $3, 2000, 'kg', 100, $4, 'active') returning id",
          [farmer, catId, title, region]
        )
      )[0].id;

    const idLA = await createOne("Rơm Long An", "Long An");
    const idTG = await createOne("Rơm Tiền Giang", "Tiền Giang");
    const idBT = await createOne("Rơm Bến Tre", "Bến Tre");
    const idHG = await createOne("Rơm Hậu Giang", "Hậu Giang");
    const idTN = await createOne("Cà phê vùng mơ hồ", "tây nguyên");

    const check = async (id: string) =>
      (
        await admin<{
          region: string;
          region_original: string;
          province_code: string | null;
          region_resolution_status: string;
        }>(
          db,
          "select region, region_original, province_code, region_resolution_status from public.listings where id = $1",
          [id]
        )
      )[0];

    expect(await check(idLA)).toMatchObject({ region_original: "Long An", province_code: "TN", region_resolution_status: "mapped_from_former" });
    expect(await check(idTG)).toMatchObject({ region_original: "Tiền Giang", province_code: "DT", region_resolution_status: "mapped_from_former" });
    expect(await check(idBT)).toMatchObject({ region_original: "Bến Tre", province_code: "VL", region_resolution_status: "mapped_from_former" });
    expect(await check(idHG)).toMatchObject({ region_original: "Hậu Giang", province_code: "CT", region_resolution_status: "mapped_from_former" });
    expect(await check(idTN)).toMatchObject({ region_original: "tây nguyên", province_code: null, region_resolution_status: "ambiguous" });

    // Owner manually confirms ambiguous region
    await asUser(db, farmer, "select public.confirm_listing_region($1, 'DL')", [idTN]);
    expect(await check(idTN)).toMatchObject({ region_original: "tây nguyên", province_code: "DL", region_resolution_status: "manual_confirmed" });

    // Non-owner cannot confirm
    await expectError(
      asUser(db, buyerB, "select public.confirm_listing_region($1, 'KH')", [idTN]),
      /FORBIDDEN/
    );

    // Idempotent admin backfill does not overwrite manual_confirmed across repeated runs (QA-01-07)
    const beforeStock = (await admin<{ s: string }>(db, "select coalesce(sum(stock),0)::text as s from public.listings"))[0].s;
    const summary1 = (
      await asUser<{ r: { total: number; mapped_from_former: number } }>(
        db,
        sysAdmin,
        "select public.backfill_listing_regions() as r"
      )
    )[0].r;
    const summary2 = (
      await asUser<{ r: { total: number; mapped_from_former: number } }>(
        db,
        sysAdmin,
        "select public.backfill_listing_regions() as r"
      )
    )[0].r;
    const afterStock = (await admin<{ s: string }>(db, "select coalesce(sum(stock),0)::text as s from public.listings"))[0].s;
    expect(summary1.total).toBeGreaterThanOrEqual(5);
    expect(summary1.mapped_from_former).toBeGreaterThanOrEqual(4);
    expect(summary2).toEqual(summary1);
    expect(afterStock).toBe(beforeStock);
    expect((await check(idTN)).region_resolution_status).toBe("manual_confirmed");
    expect((await check(idTN)).region_original).toBe("tây nguyên");
  });

  it("supports cuộn and m³ units cleanly and enforces positive weight override", async () => {
    const idRoll = (
      await asUser<{ id: string }>(
        db,
        farmer,
        "insert into public.listings (farmer_id, category_id, title, price, unit, stock, region, status) values ($1, $2, 'Rơm cuộn lớn', 50000, 'cuộn', 10, 'Khánh Hòa', 'active') returning id",
        [farmer, catId]
      )
    )[0].id;

    // Unknown conversion factor returns NULL instead of fabricating kg
    const wNull = (await asUser<{ w: number | null }>(db, null, "select public.listing_unit_weight_kg($1) as w", [idRoll]))[0].w;
    expect(wNull).toBeNull();

    // Negative override rejected
    await expectError(
      admin(db, "update public.listings set unit_weight_kg_override = -5 where id = $1", [idRoll]),
      /check/i
    );

    await admin(db, "update public.listings set unit_weight_kg_override = 18 where id = $1", [idRoll]);
    const wOverride = (await asUser<{ w: string }>(db, null, "select public.listing_unit_weight_kg($1) as w", [idRoll]))[0].w;
    expect(Number(wOverride)).toBe(18);
  });

  it("tracks versioned consents, isolates privacy_requests, logs admin updates, and syncs anonymize_my_account", async () => {
    await asUser(db, buyerA, "select public.record_policy_consent('privacy', '2026.1-draft', 'profile')");
    const reqId = (
      await asUser<{ id: string }>(
        db,
        buyerA,
        "select public.submit_privacy_request('delete', 'Yêu cầu xóa dữ liệu test') as id"
      )
    )[0].id;

    // Cross-user isolation
    expect((await asUser(db, buyerB, "select id from public.privacy_requests")).length).toBe(0);
    expect((await asUser(db, buyerB, "select id from public.policy_consents")).length).toBe(0);
    await expectError(
      asUser(db, buyerB, "select public.admin_update_privacy_request($1, 'in_progress', 'x', 'y')", [reqId]),
      /FORBIDDEN/
    );

    // Admin update writes audit log
    await asUser(db, sysAdmin, "select public.admin_update_privacy_request($1, 'verifying', 'Đã đối chiếu', null)", [reqId]);
    const audit = await admin(db, "select action from public.admin_audit_logs where action = 'update_privacy_request'");
    expect(audit.length).toBe(1);

    // Self-service anonymize closes open delete request cleanly
    await asUser(db, buyerA, "select public.anonymize_my_account()");
    const pr = (await admin<{ status: string }>(db, "select status from public.privacy_requests where id = $1", [reqId]))[0];
    expect(pr.status).toBe("completed");
  });

  it("QA1-FIX-03: grants column-level SELECT on public Phase 1 listings metadata while keeping lat/lng private", async () => {
    const anonRows = await asUser<{ id: string; province_code: string | null }>(
      db,
      null,
      "select id, region, region_original, province_code, region_resolution_status, region_catalog_version, unit_weight_kg_override, conversion_source, weight_precision from public.listings limit 5"
    );
    expect(Array.isArray(anonRows)).toBe(true);

    const authRows = await asUser<{ id: string; province_code: string | null }>(
      db,
      buyerA,
      "select id, region, region_original, province_code, region_resolution_status, region_catalog_version, unit_weight_kg_override, conversion_source, weight_precision from public.listings limit 5"
    );
    expect(Array.isArray(authRows)).toBe(true);

    await expectError(
      asUser(db, null, "select lat, lng from public.listings limit 1"),
      /permission denied/i
    );
  });
});
