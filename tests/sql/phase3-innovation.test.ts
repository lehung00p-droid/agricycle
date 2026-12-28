import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { ADDRESS, admin, asUser, createDb, createUser, expectError } from "./harness";

let db: PGlite;
let farmerA: string;
let farmerB: string;
let buyer: string;
let outsider: string;
let sysAdmin: string;
let listingA: string;
let listingB: string;

beforeAll(async () => {
  db = await createDb();
  farmerA = await createUser(db, "farmer", "Farmer A");
  farmerB = await createUser(db, "farmer", "Farmer B");
  buyer = await createUser(db, "buyer", "Buyer P3");
  outsider = await createUser(db, "buyer", "Outsider P3");
  sysAdmin = await createUser(db, "buyer", "Admin P3");
  await admin(db, "update public.users set role='admin' where id=$1", [sysAdmin]);

  listingA = (
    await asUser<{ id: string }>(db, farmerA, "select public.create_listing($1::jsonb, $2::text[]) id", [
      JSON.stringify({
        title: "Rơm A",
        price: 2000,
        unit: "kg",
        stock: 5000,
        region: "Cần Thơ",
        status: "active",
        min_order_qty: 100,
        bulk_tiers: [{ min_qty: 3000, unit_price: 1800 }],
      }),
      [],
    ])
  )[0].id;

  listingB = (
    await asUser<{ id: string }>(db, farmerB, "select public.create_listing($1::jsonb, $2::text[]) id", [
      JSON.stringify({
        title: "Rơm B",
        price: 2100,
        unit: "kg",
        stock: 4000,
        region: "Khánh Hòa",
        status: "active",
        min_order_qty: 100,
      }),
      [],
    ])
  )[0].id;
});

afterAll(async () => {
  await db?.close();
});

describe("Phase 3 SQL migrations & RPCs", () => {
  it("saves multi-farmer consolidation plans atomically, prevents duplicates, and isolates RLS", async () => {
    // Reject duplicate listing allocation
    await expectError(
      asUser(db, buyer, "select public.save_consolidation_plan($1,$2,$3,$4,$5,$6,$7::jsonb)", [
        "Kế hoạch trùng",
        null,
        5000,
        "TP. Hồ Chí Minh",
        300000,
        100000,
        JSON.stringify([
          { listing_id: listingA, allocated_qty: 2000 },
          { listing_id: listingA, allocated_qty: 1000 },
        ]),
      ]),
      /DUPLICATE_ALLOCATION/
    );

    // Reject below MOQ and over stock
    await expectError(
      asUser(db, buyer, "select public.save_consolidation_plan($1,$2,$3,$4,$5,$6,$7::jsonb)", [
        "Kế hoạch MOQ sai",
        null,
        1000,
        "TP. Hồ Chí Minh",
        null,
        0,
        JSON.stringify([{ listing_id: listingA, allocated_qty: 50 }]),
      ]),
      /MIN_ORDER_QTY/
    );

    await expectError(
      asUser(db, buyer, "select public.save_consolidation_plan($1,$2,$3,$4,$5,$6,$7::jsonb)", [
        "Kế hoạch quá tồn",
        null,
        10000,
        "TP. Hồ Chí Minh",
        null,
        0,
        JSON.stringify([{ listing_id: listingA, allocated_qty: 9000 }]),
      ]),
      /OUT_OF_STOCK/
    );

    // Reject farmer allocating own listing
    await expectError(
      asUser(db, farmerA, "select public.save_consolidation_plan($1,$2,$3,$4,$5,$6,$7::jsonb)", [
        "Tự mua tin mình",
        null,
        1000,
        "Cần Thơ",
        null,
        0,
        JSON.stringify([{ listing_id: listingA, allocated_qty: 1000 }]),
      ]),
      /OWN_LISTING/
    );

    // Valid multi-farmer plan: 3000 kg @ 1800 (bulk tier!) + 2000 kg @ 2100 = 9,600,000 + 500,000 logistics + 100,000 handling
    const planId = (
      await asUser<{ id: string }>(db, buyer, "select public.save_consolidation_plan($1,$2,$3,$4,$5,$6,$7::jsonb) id", [
        "Kế hoạch gom 8 tấn",
        null,
        8000,
        "TP. Hồ Chí Minh",
        500000,
        100000,
        JSON.stringify([
          { listing_id: listingA, allocated_qty: 3000 },
          { listing_id: listingB, allocated_qty: 2000 },
        ]),
      ])
    )[0].id;

    const planRow = (
      await asUser<{ allocated_kg: string; shortfall_kg: string; estimated_material_vnd: string; estimated_total_vnd: string }>(
        db,
        buyer,
        "select allocated_kg, shortfall_kg, estimated_material_vnd, estimated_total_vnd from public.consolidation_plans where id=$1",
        [planId]
      )
    )[0];
    expect(Number(planRow.allocated_kg)).toBe(5000);
    expect(Number(planRow.shortfall_kg)).toBe(3000);
    expect(Number(planRow.estimated_material_vnd)).toBe(3000 * 1800 + 2000 * 2100);
    expect(Number(planRow.estimated_total_vnd)).toBe(9_600_000 + 500_000 + 100_000);

    // RLS isolation: outsider cannot see buyer's plan
    const outsiderRows = await asUser(db, outsider, "select * from public.consolidation_plans where id=$1", [planId]);
    expect(outsiderRows).toHaveLength(0);
  });

  it("enforces seasonal forecast permissions, bounds, rounding, and public read", async () => {
    // Non-farmer cannot create forecast
    await expectError(
      asUser(db, buyer, "select public.create_seasonal_forecast($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)", [
        "Rơm trái phép", null, "Cần Thơ", 10.04, 105.75, 2, 4, "Đông Xuân", 5000, "projected", null,
      ]),
      /FORBIDDEN/
    );

    // Farmer cannot self-mark confirmed
    await expectError(
      asUser(db, farmerA, "select public.create_seasonal_forecast($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)", [
        "Rơm tự xác nhận", null, "Cần Thơ", 10.04, 105.75, 2, 4, "Đông Xuân", 5000, "confirmed", null,
      ]),
      /FORBIDDEN/
    );

    // Out-of-bounds rejected
    await expectError(
      asUser(db, farmerA, "select public.create_seasonal_forecast($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)", [
        "Rơm ngoài VN", null, "Tokyo", 35.6, 139.7, 2, 4, "Đông Xuân", 5000, "projected", null,
      ]),
      /INVALID_LOCATION/
    );

    // Valid farmer projected forecast gets rounded to 0.1 degree
    const fid = (
      await asUser<{ id: string }>(db, farmerA, "select public.create_seasonal_forecast($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) id", [
        "Rơm dự kiến Đông Xuân", null, "Cần Thơ", 10.046, 105.754, 2, 4, "Vụ Đông Xuân", 12000, "projected", "Dự kiến sau thu hoạch",
      ])
    )[0].id;
    const row = (
      await asUser<{ area_lat: string; area_lng: string; data_status: string }>(
        db,
        null,
        "select area_lat, area_lng, data_status from public.seasonal_supply_forecasts where id=$1",
        [fid]
      )
    )[0];
    expect(Number(row.area_lat)).toBe(10.0);
    expect(Number(row.area_lng)).toBe(105.8);
    expect(row.data_status).toBe("projected");

    // Admin can create confirmed forecast
    const cid = (
      await asUser<{ id: string }>(db, sysAdmin, "select public.create_seasonal_forecast($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) id", [
        "Rơm đã xác nhận", null, "Khánh Hòa", 12.2, 109.2, 3, 5, "Đông Xuân", 8000, "confirmed", null,
      ])
    )[0].id;
    expect(cid).toBeTruthy();
  });

  it("keeps 8-arg upsert_shipment backward-compatible and persists Phase 3 quote/stop/volume fields", async () => {
    const oid = (
      await asUser<{ id: string }>(db, buyer, "select public.place_order($1,$2,'cod','ship') id", [
        JSON.stringify([{ listing_id: listingA, quantity: 500 }]),
        JSON.stringify(ADDRESS),
      ])
    )[0].id;
    const itemId = (await admin<{ id: string }>(db, "select id from public.order_items where order_id=$1", [oid]))[0].id;

    // 8-arg backward compatible call
    const sid = (
      await asUser<{ id: string }>(db, farmerA, "select public.upsert_shipment($1,$2,$3,$4,$5,$6,$7,$8) id", [
        itemId, "Vận tải A", "TRK-P3-1", "truck_2_5t", 50, "haversine_straight_line", 400000, "scheduled",
      ])
    )[0].id;
    expect(sid).toBeTruthy();

    // 12-arg Phase 3 call with actual carrier quote, multi-stop, volume
    await asUser(db, farmerA, "select public.upsert_shipment($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)", [
      itemId, "Vận tải A", "TRK-P3-1", "truck_8t", 120, "road_route", 950000, "in_transit",
      "carrier_actual_quote", 1100000, 3, 18.5,
    ]);
    const saved = (
      await admin<{ quote_type: string; actual_quote_vnd: string; pickup_stops_count: number; cargo_volume_m3: string }>(
        db,
        "select quote_type, actual_quote_vnd, pickup_stops_count, cargo_volume_m3 from public.shipments where order_item_id=$1",
        [itemId]
      )
    )[0];
    expect(saved.quote_type).toBe("carrier_actual_quote");
    expect(Number(saved.actual_quote_vnd)).toBe(1_100_000);
    expect(saved.pickup_stops_count).toBe(3);
    expect(Number(saved.cargo_volume_m3)).toBe(18.5);
  });
});
