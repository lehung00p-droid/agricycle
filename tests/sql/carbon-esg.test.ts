import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { ADDRESS, admin, asUser, createDb, createUser, expectError } from "./harness";

let db: PGlite;
let farmer: string;
let buyer: string;
let outsider: string;
let sysAdmin: string;
let orgId: string;
let catId: string;
let listingId: string;
let itemId: string;

beforeAll(async () => {
  db = await createDb();
  farmer = await createUser(db, "farmer", "ESG Farmer");
  buyer = await createUser(db, "buyer", "ESG Buyer");
  outsider = await createUser(db, "buyer", "ESG Outsider");
  sysAdmin = await createUser(db, "buyer", "ESG Admin");
  await admin(db, "update public.users set role='admin' where id=$1", [sysAdmin]);

  orgId = (
    await asUser<{ id: string }>(db, farmer, "select public.create_organization('HTX ESG','htx-esg','cooperative',null,'Cần Thơ',null) id")
  )[0].id;
  catId = (
    await admin<{ id: string }>(
      db,
      "insert into public.categories (slug, name, co2e_factor_kg_per_kg, weight_per_unit_kg) values ('esg-straw','Rơm ESG',0.25,'{\"kg\":1}'::jsonb) returning id"
    )
  )[0].id;
  listingId = (
    await admin<{ id: string }>(
      db,
      "insert into public.listings (farmer_id, organization_id, category_id, title, price, unit, stock) values ($1,$2,$3,'Rơm ESG',1500,'kg',500) returning id",
      [farmer, orgId, catId]
    )
  )[0].id;

  const orderId = (
    await asUser<{ id: string }>(db, buyer, "select public.place_order($1,$2,'cod','ship') id", [
      JSON.stringify([{ listing_id: listingId, quantity: 100 }]),
      JSON.stringify(ADDRESS),
    ])
  )[0].id;
  itemId = (await admin<{ id: string }>(db, "select id from public.order_items where order_id=$1", [orderId]))[0].id;
  await asUser(db, farmer, "select public.update_order_item_status($1,'confirmed')", [itemId]);
  await asUser(db, farmer, "select public.update_order_item_status($1,'shipping')", [itemId]);
  await asUser(db, buyer, "select public.update_order_item_status($1,'completed')", [itemId]);
});

afterAll(async () => {
  await db?.close();
});

describe("Carbon Intelligence & ESG analytics", () => {
  it("avoids double counting on platform scope and reflects reversals after admin cancel", async () => {
    const plat = (
      await asUser<{ a: { summary: { total_co2e_kg: number; recovered_mass_kg: number; completed_items: number }; methodology: { version_code: string; is_verified_standard: boolean } } }>(
        db,
        null,
        "select public.get_carbon_analytics('platform', null, 12) a"
      )
    )[0].a;
    // 100 kg * 0.25 = 25 kg CO2e (counted once on seller side, not 50)
    expect(Number(plat.summary.total_co2e_kg)).toBe(25);
    expect(Number(plat.summary.recovered_mass_kg)).toBe(100);
    expect(plat.methodology.version_code).toBe("AGC-CO2E-2026.1");
    expect(plat.methodology.is_verified_standard).toBe(false);

    // Org scope enforces RBAC
    await expectError(asUser(db, outsider, "select public.get_carbon_analytics('organization',$1,12)", [orgId]), /FORBIDDEN/);
    const orgA = (
      await asUser<{ a: { summary: { total_co2e_kg: number } } }>(
        db,
        farmer,
        "select public.get_carbon_analytics('organization',$1,12) a",
        [orgId]
      )
    )[0].a;
    expect(Number(orgA.summary.total_co2e_kg)).toBe(25);

    // Reverse completed item as admin -> net CO2e drops back to 0
    await asUser(db, sysAdmin, "select public.update_order_item_status($1,'cancelled')", [itemId]);
    const afterRev = (
      await asUser<{ a: { summary: { total_co2e_kg: number; recovered_mass_kg: number } } }>(
        db,
        null,
        "select public.get_carbon_analytics('platform', null, 12) a"
      )
    )[0].a;
    expect(Number(afterRev.summary.total_co2e_kg)).toBe(0);
    expect(Number(afterRev.summary.recovered_mass_kg)).toBe(0);
  });

  it("isolates esg_report_exports via RLS", async () => {
    await asUser(
      db,
      farmer,
      "select public.record_esg_export($1,'2026-01-01','2026-12-26','csv',100,25,'AGC-CO2E-2026.1')",
      [orgId]
    );
    expect(await asUser(db, farmer, "select id from public.esg_report_exports")).toHaveLength(1);
    expect(await asUser(db, outsider, "select id from public.esg_report_exports")).toHaveLength(0);
    expect(await asUser(db, sysAdmin, "select id from public.esg_report_exports")).toHaveLength(1);
  });
});
