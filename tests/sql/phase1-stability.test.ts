import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { ADDRESS, admin, asUser, createDb, createUser, expectError } from "./harness";

let db: PGlite;
let farmer: string;
let buyer: string;
let outsider: string;
let orgId: string;
let strawId: string;

beforeAll(async () => {
  db = await createDb();
  farmer = await createUser(db, "farmer", "Phase 1 Farmer");
  buyer = await createUser(db, "buyer", "Phase 1 Buyer");
  outsider = await createUser(db, "buyer", "Phase 1 Outsider");

  await admin(db, "update public.settings set value='30000'::jsonb where key='shipping.flat_fee'");
  await admin(db, "update public.settings set value='500000'::jsonb where key='shipping.free_over'");

  orgId = (
    await asUser<{ id: string }>(
      db,
      farmer,
      "select public.create_organization($1,$2,$3,$4,$5,$6) id",
      ["HTX Phase 1", "htx-phase-1", "cooperative", "1800111222", "Khánh Hòa", "Thử nghiệm ổn định Phase 1"]
    )
  )[0].id;

  strawId = (
    await asUser<{ id: string }>(db, farmer, "select public.create_listing($1::jsonb, $2::text[]) id", [
      JSON.stringify({
        title: "Rơm khô Phase 1",
        description: "Rơm khô ép kiện",
        category_id: null,
        price: 2000,
        unit: "kg",
        stock: 500,
        region: "Khánh Hòa",
        status: "active",
        min_order_qty: 10,
        moisture_pct: 12.5,
        packaging_type: "Ép kiện 20kg",
        harvest_window: "Đông Xuân",
        bulk_tiers: [
          { min_qty: 50, unit_price: 1800 },
          { min_qty: 100, unit_price: 1500 },
        ],
      }),
      [],
    ])
  )[0].id;
});

afterAll(async () => {
  await db?.close();
});

describe("Phase 1 stability SQL regressions (A01–A08)", () => {
  it("A01: enforces atomic order idempotency key and rejects payload mismatch", async () => {
    const key = "idem-phase1-order-0001";
    const items = JSON.stringify([{ listing_id: strawId, quantity: 100 }]);
    const addr = JSON.stringify(ADDRESS);

    const firstId = (
      await asUser<{ id: string }>(db, buyer, "select public.place_order($1,$2,'cod','pickup',null,$3) id", [
        items,
        addr,
        key,
      ])
    )[0].id;

    // Exact retry returns original order id and does not decrement stock again (500 -> 400)
    const retryId = (
      await asUser<{ id: string }>(db, buyer, "select public.place_order($1,$2,'cod','pickup',null,$3) id", [
        items,
        addr,
        key,
      ])
    )[0].id;
    expect(retryId).toBe(firstId);

    const stockAfterRetry = (
      await admin<{ stock: number }>(db, "select stock from public.listings where id=$1", [strawId])
    )[0].stock;
    expect(stockAfterRetry).toBe(400);

    // Same key with different payload throws IDEMPOTENCY_CONFLICT
    await expectError(
      asUser(db, buyer, "select public.place_order($1,$2,'cod','pickup',null,$3)", [
        JSON.stringify([{ listing_id: strawId, quantity: 50 }]),
        addr,
        key,
      ]),
      /IDEMPOTENCY_CONFLICT/
    );

    // New key creates a second order (400 -> 300)
    const secondId = (
      await asUser<{ id: string }>(db, buyer, "select public.place_order($1,$2,'cod','pickup',null,$3) id", [
        items,
        addr,
        "idem-phase1-order-0002",
      ])
    )[0].id;
    expect(secondId).not.toBe(firstId);

    const stockAfterSecond = (
      await admin<{ stock: number }>(db, "select stock from public.listings where id=$1", [strawId])
    )[0].stock;
    expect(stockAfterSecond).toBe(300);

    // Too-short key rejected
    await expectError(
      asUser(db, buyer, "select public.place_order($1,$2,'cod','pickup',null,$3)", [items, addr, "short"]),
      /INVALID_IDEMPOTENCY_KEY/
    );
  });

  it("A02: calculates wholesale bulk-tier totals identically for pickup and shipping", async () => {
    const cases = [
      { qty: 49, unitPrice: 2000, subtotal: 98000, shipFee: 30000 },
      { qty: 50, unitPrice: 1800, subtotal: 90000, shipFee: 30000 },
      { qty: 99, unitPrice: 1800, subtotal: 178200, shipFee: 30000 },
      { qty: 100, unitPrice: 1500, subtotal: 150000, shipFee: 30000 },
    ];
    // Reset stock to cover all cases cleanly
    await admin(db, "update public.listings set stock=1000 where id=$1", [strawId]);

    for (const c of cases) {
      const shipOid = (
        await asUser<{ id: string }>(db, buyer, "select public.place_order($1,$2,'cod','ship') id", [
          JSON.stringify([{ listing_id: strawId, quantity: c.qty }]),
          JSON.stringify(ADDRESS),
        ])
      )[0].id;
      const ord = (
        await admin<{ subtotal: string; shipping_fee: string; total_amount: string }>(
          db,
          "select subtotal, shipping_fee, total_amount from public.orders where id=$1",
          [shipOid]
        )
      )[0];
      expect(Number(ord.subtotal)).toBe(c.subtotal);
      expect(Number(ord.shipping_fee)).toBe(c.shipFee);
      expect(Number(ord.total_amount)).toBe(c.subtotal + c.shipFee);

      const line = (
        await admin<{ price: string }>(db, "select price from public.order_items where order_id=$1", [shipOid])
      )[0];
      expect(Number(line.price)).toBe(c.unitPrice);

      const pickupOid = (
        await asUser<{ id: string }>(db, buyer, "select public.place_order($1,$2,'cod','pickup') id", [
          JSON.stringify([{ listing_id: strawId, quantity: c.qty }]),
          JSON.stringify(ADDRESS),
        ])
      )[0].id;
      const pickupOrd = (
        await admin<{ subtotal: string; shipping_fee: string; total_amount: string }>(
          db,
          "select subtotal, shipping_fee, total_amount from public.orders where id=$1",
          [pickupOid]
        )
      )[0];
      expect(Number(pickupOrd.subtotal)).toBe(c.subtotal);
      expect(Number(pickupOrd.shipping_fee)).toBe(0);
      expect(Number(pickupOrd.total_amount)).toBe(c.subtotal);
    }
  });

  it("A03: normalizes HIDDEN to hidden and rejects invalid status in bulk_create_listings", async () => {
    const ids = (
      await asUser<{ ids: string[] }>(db, farmer, "select public.bulk_create_listings($1,$2::jsonb) ids", [
        orgId,
        JSON.stringify([
          { title: "Tin ẩn viết hoa", price: 1500, unit: "kg", stock: 20, status: "HIDDEN" },
          { title: "Tin bán mặc định", price: 1500, unit: "kg", stock: 20, status: "active" },
        ]),
      ])
    )[0].ids;

    const statuses = await admin<{ id: string; status: string }>(
      db,
      "select id, status from public.listings where id = any($1::uuid[]) order by created_at, id",
      [ids]
    );
    const byId = new Map(statuses.map((r) => [r.id, r.status]));
    expect(byId.get(ids[0])).toBe("hidden");
    expect(byId.get(ids[1])).toBe("active");

    await expectError(
      asUser(db, farmer, "select public.bulk_create_listings($1,$2::jsonb)", [
        orgId,
        JSON.stringify([{ title: "Tin lỗi status", price: 1500, unit: "kg", stock: 20, status: "draft" }]),
      ]),
      /INVALID_LISTING_STATUS/
    );
  });

  it("A04 & A07: enforces MOQ <= 100000 and round-trips B2B fields via edit_listing", async () => {
    await expectError(
      asUser(db, farmer, "select public.bulk_create_listings($1,$2::jsonb)", [
        orgId,
        JSON.stringify([{ title: "MOQ quá lớn", price: 1500, unit: "kg", stock: 20, min_order_qty: 100001 }]),
      ]),
      /INVALID_LISTING/
    );

    const before = (
      await admin<{ updated_at: string }>(db, "select updated_at from public.listings where id=$1", [strawId])
    )[0];

    await expectError(
      asUser(db, farmer, "select public.edit_listing($1,$2,$3::jsonb,$4::text[])", [
        strawId,
        before.updated_at,
        JSON.stringify({
          title: "Rơm khô Phase 1",
          price: 2000,
          unit: "kg",
          stock: 500,
          status: "active",
          min_order_qty: 100001,
        }),
        [],
      ]),
      /INVALID_LISTING/
    );

    await asUser(db, farmer, "select public.edit_listing($1,$2,$3::jsonb,$4::text[])", [
      strawId,
      before.updated_at,
      JSON.stringify({
        title: "Rơm khô Phase 1 B2B",
        description: "Đã cập nhật thông số B2B",
        category_id: null,
        price: 2000,
        unit: "kg",
        stock: 600,
        region: "Khánh Hòa",
        status: "active",
        min_order_qty: 25,
        moisture_pct: 11.2,
        packaging_type: "Bao Jumbo 500kg",
        harvest_window: "Hè Thu",
        bulk_tiers: [
          { min_qty: 50, unit_price: 1750 },
          { min_qty: 100, unit_price: 1450 },
        ],
      }),
      [],
    ]);

    const after = (
      await admin<{
        title: string;
        min_order_qty: number;
        moisture_pct: string;
        packaging_type: string;
        harvest_window: string;
        bulk_tiers: { min_qty: number; unit_price: number }[];
      }>(
        db,
        "select title, min_order_qty, moisture_pct, packaging_type, harvest_window, bulk_tiers from public.listings where id=$1",
        [strawId]
      )
    )[0];
    expect(after.title).toBe("Rơm khô Phase 1 B2B");
    expect(after.min_order_qty).toBe(25);
    expect(Number(after.moisture_pct)).toBe(11.2);
    expect(after.packaging_type).toBe("Bao Jumbo 500kg");
    expect(after.harvest_window).toBe("Hè Thu");
    expect(after.bulk_tiers).toEqual([
      { min_qty: 50, unit_price: 1750 },
      { min_qty: 100, unit_price: 1450 },
    ]);
  });

  it("A08: enforces RBAC for update_organization and upsert_shipment", async () => {
    await expectError(
      asUser(db, outsider, "select public.update_organization($1,$2,$3,$4,$5)", [
        orgId,
        "Hack",
        null,
        null,
        null,
      ]),
      /FORBIDDEN/
    );

    await asUser(db, farmer, "select public.update_organization($1,$2,$3,$4,$5)", [
      orgId,
      "HTX Phase 1 Cập Nhật",
      "1800111999",
      "Đắk Lắk",
      "Mô tả mới",
    ]);
    const updatedOrg = (
      await admin<{ name: string; tax_code: string; region: string }>(
        db,
        "select name, tax_code, region from public.organizations where id=$1",
        [orgId]
      )
    )[0];
    expect(updatedOrg.name).toBe("HTX Phase 1 Cập Nhật");
    expect(updatedOrg.tax_code).toBe("1800111999");
    expect(updatedOrg.region).toBe("Đắk Lắk");

    // Shipment creation requires seller/org role/admin
    const oid = (
      await asUser<{ id: string }>(db, buyer, "select public.place_order($1,$2,'cod','ship') id", [
        JSON.stringify([{ listing_id: strawId, quantity: 30 }]),
        JSON.stringify(ADDRESS),
      ])
    )[0].id;
    const itemId = (
      await admin<{ id: string }>(db, "select id from public.order_items where order_id=$1", [oid])
    )[0].id;

    await expectError(
      asUser(db, outsider, "select public.upsert_shipment($1,$2,$3,$4,$5,$6,$7,$8)", [
        itemId,
        "GHTK",
        "TRK-001",
        "truck_2_5t",
        12.5,
        "haversine_straight_line",
        250000,
        "scheduled",
      ]),
      /FORBIDDEN/
    );

    const shipId = (
      await asUser<{ id: string }>(db, farmer, "select public.upsert_shipment($1,$2,$3,$4,$5,$6,$7,$8) id", [
        itemId,
        "Vận tải Nông Xanh",
        "VNX-2026-01",
        "truck_2_5t",
        45.2,
        "haversine_straight_line",
        380000,
        "in_transit",
      ])
    )[0].id;
    expect(shipId).toBeTruthy();

    const savedShip = (
      await admin<{ carrier_name: string; tracking_code: string; status: string }>(
        db,
        "select carrier_name, tracking_code, status from public.shipments where order_item_id=$1",
        [itemId]
      )
    )[0];
    expect(savedShip.carrier_name).toBe("Vận tải Nông Xanh");
    expect(savedShip.tracking_code).toBe("VNX-2026-01");
    expect(savedShip.status).toBe("in_transit");
  });
});
