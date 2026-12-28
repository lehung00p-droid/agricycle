import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { ADDRESS, admin, asUser, createDb, createUser, expectError } from "./harness";

let db: PGlite;
let farmer: string;
let buyer: string;
let outsider: string;
let sysAdmin: string;
let catId: string;
let l1: string;
let l2: string;
let itemId: string;

beforeAll(async () => {
  db = await createDb();
  farmer = await createUser(db, "farmer", "P4 Farmer");
  buyer = await createUser(db, "buyer", "P4 Buyer");
  outsider = await createUser(db, "buyer", "P4 Outsider");
  sysAdmin = await createUser(db, "buyer", "P4 Admin");
  await admin(db, "update public.users set role='admin' where id=$1", [sysAdmin]);

  catId = (
    await admin<{ id: string }>(
      db,
      "insert into public.categories (slug, name, co2e_factor_kg_per_kg, weight_per_unit_kg) values ('p4-straw','Rơm P4',0.25,'{\"kg\":1}'::jsonb) returning id"
    )
  )[0].id;

  l1 = (
    await admin<{ id: string }>(
      db,
      "insert into public.listings (farmer_id, category_id, title, price, unit, stock, region) values ($1,$2,'Rơm 1',1500,'kg',1000,'Cần Thơ') returning id",
      [farmer, catId]
    )
  )[0].id;
  l2 = (
    await admin<{ id: string }>(
      db,
      "insert into public.listings (farmer_id, category_id, title, price, unit, stock, region) values ($1,$2,'Rơm 2',2500,'kg',1000,'Cần Thơ') returning id",
      [farmer, catId]
    )
  )[0].id;

  const o1 = (
    await asUser<{ id: string }>(db, buyer, "select public.place_order($1,$2,'cod','ship') id", [
      JSON.stringify([{ listing_id: l1, quantity: 200 }]),
      JSON.stringify(ADDRESS),
    ])
  )[0].id;
  itemId = (await admin<{ id: string }>(db, "select id from public.order_items where order_id=$1", [o1]))[0].id;
  for (const st of ["confirmed", "shipping", "completed"]) {
    await asUser(db, st === "completed" ? buyer : farmer, "select public.update_order_item_status($1,$2)", [itemId, st]);
  }
});

afterAll(async () => {
  await db?.close();
});

describe("Phase 4 SQL — Market price board, Net Carbon ESG & QR Mass Balance", () => {
  it("computes real medians and flags insufficient samples (< 2) on get_market_price_board", async () => {
    const board = (
      await asUser<{
        b: {
          by_category: {
            category_id: string;
            ask_samples: number;
            ask_median: number | null;
            ask_sufficient: boolean;
            tx_samples: number;
            tx_median: number | null;
            tx_sufficient: boolean;
          }[];
        };
      }>(db, null, "select public.get_market_price_board($1, null, 6) b", [catId])
    )[0].b;

    const row = board.by_category.find((r) => r.category_id === catId)!;
    // 2 active listings (1500 & 2500) -> median 2000; 1 completed tx -> insufficient (<2)!
    expect(row.ask_samples).toBe(2);
    expect(row.ask_sufficient).toBe(true);
    expect(Number(row.ask_median)).toBe(2000);
    expect(row.tx_samples).toBe(1);
    expect(row.tx_sufficient).toBe(false);
    expect(row.tx_median).toBeNull();
  });

  it("blocks duplicate carbon_ledger entries, calculates transport/adjustment net CO2e, and accepts xls exports", async () => {
    // Duplicate earn entry blocked by unique index
    await expectError(
      admin(
        db,
        "insert into public.carbon_ledger (user_id, order_item_id, party, kind, co2e_kg) values ($1,$2,'seller','earn',10)",
        [farmer, itemId]
      ),
      /duplicate key|unique/i
    );

    // Attach shipment with 100 km -> 200 kg = 0.2 t * 100 km * 0.12 = 2.4 kg CO2e transport emissions
    await asUser(db, farmer, "select public.upsert_shipment($1,'Xe Xanh','XX-01','truck_2_5t',100,'road_route',500000,'delivered')", [itemId]);

    // Non-admin cannot record adjustment
    await expectError(
      asUser(db, farmer, "select public.record_carbon_adjustment($1,null,-5,1,2,'Unauthorized adj','REF-0')", [itemId]),
      /FORBIDDEN/
    );

    // Admin records immutable adjustment: delta=-5, transport=1, processing=2
    const adjId = (
      await asUser<{ id: string }>(
        db,
        sysAdmin,
        "select public.record_carbon_adjustment($1,null,-5,1,2,'Điều chỉnh cân thực nhận','BB-01') id",
        [itemId]
      )
    )[0].id;
    expect(adjId).toBeTruthy();

    await expectError(admin(db, "delete from public.carbon_adjustments where id=$1", [adjId]), /ADJUSTMENT_IMMUTABLE/);

    const analytics = (
      await asUser<{
        a: {
          summary: {
            total_co2e_kg: number;
            transport_emissions_kg: number;
            processing_emissions_kg: number;
            adjustment_co2e_kg: number;
            net_co2e_kg: number;
            evidence_items_count: number;
            transport_covered_items: number;
          };
          adjustments: { reason: string }[];
        };
      }>(db, null, "select public.get_carbon_analytics('platform', null, 12) a")
    )[0].a;

    // gross = 200 * 0.25 = 50; transport = 2.4 + 1 = 3.4; processing = 2; delta = -5; net = 39.6
    expect(Number(analytics.summary.total_co2e_kg)).toBe(50);
    expect(Number(analytics.summary.transport_emissions_kg)).toBe(3.4);
    expect(Number(analytics.summary.processing_emissions_kg)).toBe(2);
    expect(Number(analytics.summary.adjustment_co2e_kg)).toBe(-5);
    expect(Number(analytics.summary.net_co2e_kg)).toBe(39.6);
    expect(Number(analytics.summary.transport_covered_items)).toBe(1);
    expect(Number(analytics.summary.evidence_items_count)).toBe(1);
    expect(analytics.adjustments).toHaveLength(1);

    // xls export format accepted
    const expId = (
      await asUser<{ id: string }>(
        db,
        farmer,
        "select public.record_esg_export(null,'2026-01-01','2026-12-29','xls',200,50,'AGC-CO2E-2026.1') id"
      )
    )[0].id;
    expect(expId).toBeTruthy();
  });

  it("reports QR mass balance and hides shipment info from public scans", async () => {
    const batch = (
      await asUser<{ id: string; batch_code: string }>(
        db,
        farmer,
        "select * from public.create_material_batch('Cần Thơ','2026-12-20',500,$1,$2,null,12,'A','Viên nén')",
        [catId, l1]
      )
    )[0];
    await asUser(
      db,
      farmer,
      "select public.append_custody_event($1,'delivered','Cần Thơ',$2::jsonb,$3,null)",
      [batch.id, JSON.stringify({ note: "Done" }), itemId]
    );

    const pub = (
      await asUser<{
        p: {
          privileged: boolean;
          mass_balance: { input_kg: number; dispatched_kg: number; delivered_kg: number; remaining_kg: number; balance_ok: boolean };
          shipments: unknown[];
        };
      }>(db, outsider, "select public.get_material_passport($1) p", [batch.batch_code])
    )[0].p;
    expect(pub.privileged).toBe(false);
    expect(pub.mass_balance.input_kg).toBe(500);
    expect(pub.mass_balance.dispatched_kg).toBe(200);
    expect(pub.mass_balance.delivered_kg).toBe(200);
    expect(pub.mass_balance.remaining_kg).toBe(300);
    expect(pub.mass_balance.balance_ok).toBe(true);
    expect(pub.shipments).toEqual([]);

    const priv = (
      await asUser<{
        p: {
          privileged: boolean;
          shipments: { carrier_name: string; tracking_code: string }[];
        };
      }>(db, buyer, "select public.get_material_passport($1) p", [batch.batch_code])
    )[0].p;
    expect(priv.privileged).toBe(true);
    expect(priv.shipments).toHaveLength(1);
    expect(priv.shipments[0].tracking_code).toBe("XX-01");
  });
});
