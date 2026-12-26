import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { admin, asUser, createDb, createUser, expectError } from "./harness";

let db: PGlite;
let userA: string;
let userB: string;
let sysAdmin: string;
let catId: string;

beforeAll(async () => {
  db = await createDb();
  userA = await createUser(db, "farmer", "AI Farmer A");
  userB = await createUser(db, "buyer", "AI Buyer B");
  sysAdmin = await createUser(db, "buyer", "AI Admin");
  await admin(db, "update public.users set role='admin' where id=$1", [sysAdmin]);
  catId = (
    await admin<{ id: string }>(
      db,
      "insert into public.categories (slug, name, co2e_factor_kg_per_kg, weight_per_unit_kg) values ('rom-test', 'Rơm thử', 0.2, '{\"kg\":1,\"tấn\":1000}'::jsonb) returning id"
    )
  )[0].id;
});

afterAll(async () => {
  await db?.close();
});

describe("AI audit logs & real market benchmarks", () => {
  it("isolates ai_runs per user while allowing admin inspection", async () => {
    await expectError(
      asUser(db, null, "select public.log_ai_run('classify_byproduct','unconfigured',null,'unconfigured',0,'{}'::jsonb,'{}'::jsonb,null,null)"),
      /permission denied|AUTH_REQUIRED/i
    );

    await asUser(
      db,
      userA,
      "select public.log_ai_run('classify_byproduct','gemini','gemini-2.5-flash','ok',420,'{\"desc_len\":20}'::jsonb,'{\"materialName\":\"Rơm\"}'::jsonb,null,null)"
    );

    expect(await asUser(db, userA, "select id from public.ai_runs")).toHaveLength(1);
    expect(await asUser(db, userB, "select id from public.ai_runs")).toHaveLength(0);
    expect(await asUser(db, sysAdmin, "select id from public.ai_runs")).toHaveLength(1);
  });

  it("returns sufficient_data=false below 2 listings and exact normalized stats at >= 2", async () => {
    await admin(
      db,
      "insert into public.listings (farmer_id, category_id, title, price, unit, stock, region) values ($1,$2,'Rơm 1',1500,'kg',500,'Cần Thơ')",
      [userA, catId]
    );
    const one = (
      await asUser<{ r: { sufficient_data: boolean; listing_count: number; median_vnd_per_kg: number | null } }>(
        db,
        null,
        "select public.get_market_price_reference($1, 'Cần Thơ') r",
        [catId]
      )
    )[0].r;
    expect(one.sufficient_data).toBe(false);
    expect(one.listing_count).toBe(1);
    expect(one.median_vnd_per_kg).toBeNull();

    // Add 2nd listing in tấn (2,500,000 VND / 1000 kg = 2,500 VND/kg)
    await admin(
      db,
      "insert into public.listings (farmer_id, category_id, title, price, unit, stock, region) values ($1,$2,'Rơm 2',2500000,'tấn',2,'Cần Thơ')",
      [userA, catId]
    );
    const two = (
      await asUser<{ r: { sufficient_data: boolean; listing_count: number; min_vnd_per_kg: number; median_vnd_per_kg: number; max_vnd_per_kg: number; total_stock_kg: number } }>(
        db,
        null,
        "select public.get_market_price_reference($1, 'Cần Thơ') r",
        [catId]
      )
    )[0].r;
    expect(two.sufficient_data).toBe(true);
    expect(two.listing_count).toBe(2);
    expect(Number(two.min_vnd_per_kg)).toBe(1500);
    expect(Number(two.median_vnd_per_kg)).toBe(2000);
    expect(Number(two.max_vnd_per_kg)).toBe(2500);
    expect(Number(two.total_stock_kg)).toBe(2500);
  });
});
