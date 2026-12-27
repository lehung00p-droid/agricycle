import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { ADDRESS, admin, asUser, createDb, createUser, expectError } from "./harness";

let db: PGlite;
let farmer: string;
let buyer: string;
let outsider: string;
let sysAdmin: string;
let listingId: string;
let orderItemId: string;

beforeAll(async () => {
  db = await createDb();
  farmer = await createUser(db, "farmer", "Batch Farmer");
  buyer = await createUser(db, "buyer", "Batch Buyer");
  outsider = await createUser(db, "buyer", "Random Guest");
  sysAdmin = await createUser(db, "buyer", "Batch Admin");
  await admin(db, "update public.users set role='admin' where id=$1", [sysAdmin]);

  listingId = (
    await admin<{ id: string }>(
      db,
      "insert into public.listings (farmer_id, title, price, stock, unit) values ($1, 'Rơm khô Passport', 2000, 100, 'kg') returning id",
      [farmer]
    )
  )[0].id;

  const orderId = (
    await asUser<{ id: string }>(db, buyer, "select public.place_order($1,$2,'cod','ship') id", [
      JSON.stringify([{ listing_id: listingId, quantity: 10 }]),
      JSON.stringify(ADDRESS),
    ])
  )[0].id;
  orderItemId = (await admin<{ id: string }>(db, "select id from public.order_items where order_id=$1", [orderId]))[0].id;
});

afterAll(async () => {
  await db?.close();
});

describe("collection hubs & shipments", () => {
  it("allows farmers to create unverified hubs and blocks buyers from creating hubs", async () => {
    await expectError(
      asUser(db, buyer, "insert into public.collection_hubs (created_by, name, region, area_lat, area_lng) values ($1,'Hub Bad','Cần Thơ',10.0,105.7)", [buyer]),
      /row-level security|permission denied/i
    );
    await asUser(
      db,
      farmer,
      "insert into public.collection_hubs (created_by, name, region, area_lat, area_lng, capacity_tons) values ($1,'Trạm HTX Cần Thơ','Cần Thơ',10.0,105.7,250)",
      [farmer]
    );
    const hubs = await asUser(db, null, "select name, verified from public.collection_hubs");
    expect(hubs).toEqual([{ name: "Trạm HTX Cần Thơ", verified: false }]);
  });

  it("tracks shipment milestones with RLS restricting reads to order parties", async () => {
    const shipmentId = (
      await asUser<{ id: string }>(
        db,
        farmer,
        "select public.upsert_shipment($1,'Vận tải Xanh','VT-001','truck_2_5t',120.5,'haversine_straight_line',2248000,'scheduled') id",
        [orderItemId]
      )
    )[0].id;
    await asUser(db, farmer, "select public.add_shipment_event($1,'in_transit','Long An','Đang giao')", [shipmentId]);

    expect(await asUser(db, buyer, "select status from public.shipments where id=$1", [shipmentId])).toEqual([{ status: "in_transit" }]);
    expect(await asUser(db, outsider, "select * from public.shipments where id=$1", [shipmentId])).toHaveLength(0);
    await expectError(admin(db, "delete from public.shipment_events where shipment_id=$1", [shipmentId]), /CUSTODY_IMMUTABLE/);
  });
});

describe("material batch hash chain & permission-tiered passport", () => {
  it("builds immutable SHA-256 chain and separates public vs privileged passport fields", async () => {
    const created = (
      await asUser<{ id: string; batch_code: string }>(
        db,
        farmer,
        "select * from public.create_material_batch('Đồng Tháp', '2026-12-20', 500, null, $1, null, 12.0, 'A', 'Viên nén sinh khối')",
        [listingId]
      )
    )[0];
    expect(created.batch_code).toMatch(/^AGC-20261220-[A-Z0-9]{6}$/);

    // Link order item via dispatched event
    await asUser(
      db,
      farmer,
      "select public.append_custody_event($1,'dispatched','Cần Thơ',$2::jsonb,$3,null)",
      [created.id, JSON.stringify({ secret_note: "Invoice #INV-99", carrier: "Xe 2.5T" }), orderItemId]
    );

    // Public anonymous scan: chain_valid=true, privileged=false, no private details or order_item_id leaked
    const pub = (
      await asUser<{ p: { batch_code: string; chain_valid: boolean; privileged: boolean; events: { details: Record<string, unknown>; order_item_id: string | null }[] } }>(
        db,
        null,
        "select public.get_material_passport($1) p",
        [created.batch_code]
      )
    )[0].p;
    expect(pub.chain_valid).toBe(true);
    expect(pub.privileged).toBe(false);
    expect(pub.events).toHaveLength(2);
    expect(pub.events[1].details).toEqual({});
    expect(pub.events[1].order_item_id).toBeNull();

    // Unrelated buyer sees public tier only
    const guest = (
      await asUser<{ p: { privileged: boolean } }>(db, outsider, "select public.get_material_passport($1) p", [created.batch_code])
    )[0].p;
    expect(guest.privileged).toBe(false);

    // Linked buyer, farmer, and admin see privileged tier
    for (const actor of [buyer, farmer, sysAdmin]) {
      const priv = (
        await asUser<{ p: { privileged: boolean; events: { details: Record<string, unknown>; order_item_id: string | null }[] } }>(
          db,
          actor,
          "select public.get_material_passport($1) p",
          [created.batch_code]
        )
      )[0].p;
      expect(priv.privileged).toBe(true);
      expect(priv.events[1].details.secret_note).toBe("Invoice #INV-99");
      expect(priv.events[1].order_item_id).toBe(orderItemId);
    }

    // Direct authenticated SELECT on material_batches & batch_custody_events must not recurse (42P17)
    expect(await asUser(db, farmer, "select batch_code from public.material_batches where id=$1", [created.id])).toEqual([
      { batch_code: created.batch_code },
    ]);
    expect(await asUser(db, buyer, "select batch_code from public.material_batches where id=$1", [created.id])).toEqual([
      { batch_code: created.batch_code },
    ]);
    expect(await asUser(db, outsider, "select batch_code from public.material_batches where id=$1", [created.id])).toHaveLength(0);
    expect(await asUser(db, farmer, "select event_type from public.batch_custody_events where batch_id=$1", [created.id])).toHaveLength(2);
    expect(await asUser(db, outsider, "select event_type from public.batch_custody_events where batch_id=$1", [created.id])).toHaveLength(0);

    // Immutability trigger blocks UPDATE and DELETE on custody ledger
    await expectError(
      admin(db, "update public.batch_custody_events set location_region='Tampered' where batch_id=$1", [created.id]),
      /CUSTODY_IMMUTABLE/
    );
    await expectError(
      admin(db, "delete from public.batch_custody_events where batch_id=$1", [created.id]),
      /CUSTODY_IMMUTABLE/
    );
  });
});
