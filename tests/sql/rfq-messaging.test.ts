import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { ADDRESS, admin, asUser, createDb, createUser, expectError } from "./harness";

let db: PGlite;
let buyer: string;
let seller: string;
let outsider: string;
let listingId: string;

beforeAll(async () => {
  db = await createDb();
  buyer = await createUser(db, "buyer", "RFQ Buyer");
  seller = await createUser(db, "farmer", "RFQ Seller");
  outsider = await createUser(db, "buyer", "Outsider User");
  listingId = (
    await admin<{ id: string }>(
      db,
      "insert into public.listings (farmer_id, title, price, stock, unit) values ($1, 'Bã cà phê B2B', 2500, 100, 'kg') returning id",
      [seller]
    )
  )[0].id;
});

afterAll(async () => {
  await db?.close();
});

describe("RFQ negotiation and order conversion", () => {
  it("runs multi-round negotiation, blocks self-accept, enforces PAYMENT_METHOD_DISABLED, and converts once", async () => {
    const rfqId = (
      await asUser<{ id: string }>(
        db,
        buyer,
        "select public.create_rfq($1, 20, 2000, 'ship', 'Mua định kỳ') id",
        [listingId]
      )
    )[0].id;

    // Buyer cannot accept their own round-1 offer
    await expectError(asUser(db, buyer, "select public.respond_rfq($1,'accept')", [rfqId]), /SELF_ACCEPT_FORBIDDEN/);

    // Seller counters with 2200 + 30000 shipping
    await asUser(db, seller, "select public.submit_rfq_offer($1, 2200, 20, 30000, 48, 'Giá giao tận nơi')", [rfqId]);

    // Outsider cannot read RFQ or offers
    expect(await asUser(db, outsider, "select * from public.rfq_requests where id=$1", [rfqId])).toHaveLength(0);
    expect(await asUser(db, outsider, "select * from public.rfq_offers where rfq_id=$1", [rfqId])).toHaveLength(0);

    // Disabled payment method rejected inside RPC trigger (Program 1C invariant preserved!)
    await expectError(
      asUser(db, buyer, "select public.accept_rfq_and_create_order($1,$2,'mock')", [rfqId, JSON.stringify(ADDRESS)]),
      /PAYMENT_METHOD_DISABLED/
    );

    // Accept & convert to COD order atomically
    const orderId = (
      await asUser<{ id: string }>(
        db,
        buyer,
        "select public.accept_rfq_and_create_order($1,$2,'cod') id",
        [rfqId, JSON.stringify(ADDRESS)]
      )
    )[0].id;

    const order = (await admin<{ total_amount: string; subtotal: string; shipping_fee: string }>(
      db,
      "select subtotal, shipping_fee, total_amount from public.orders where id=$1",
      [orderId]
    ))[0];
    expect(Number(order.subtotal)).toBe(44000);
    expect(Number(order.shipping_fee)).toBe(30000);
    expect(Number(order.total_amount)).toBe(74000);

    const stock = (await admin<{ stock: number }>(db, "select stock from public.listings where id=$1", [listingId]))[0].stock;
    expect(stock).toBe(80);

    // Double convert rejected
    await expectError(
      asUser(db, buyer, "select public.accept_rfq_and_create_order($1,$2,'cod')", [rfqId, JSON.stringify(ADDRESS)]),
      /ALREADY_CONVERTED/
    );
  });

  it("rejects expired RFQ conversion and keeps stock untouched", async () => {
    const rfqId = (
      await asUser<{ id: string }>(db, buyer, "select public.create_rfq($1, 10, 2100, 'pickup', 'Test expiry') id", [listingId])
    )[0].id;
    await asUser(db, seller, "select public.submit_rfq_offer($1, 2150, 10, 0, 24, 'OK')", [rfqId]);
    await admin(db, "update public.rfq_requests set expires_at=now()-interval '1 minute' where id=$1", [rfqId]);

    await expectError(
      asUser(db, buyer, "select public.accept_rfq_and_create_order($1,$2,'cod')", [rfqId, JSON.stringify(ADDRESS)]),
      /RFQ_EXPIRED/
    );
    const stock = (await admin<{ stock: number }>(db, "select stock from public.listings where id=$1", [listingId]))[0].stock;
    expect(stock).toBe(80);
  });
});

describe("contextual messaging RLS isolation", () => {
  it("allows only participants to read and send messages", async () => {
    const convId = (
      await asUser<{ id: string }>(db, buyer, "select public.get_or_create_conversation($1,$2,null,null) id", [
        seller,
        listingId,
      ])
    )[0].id;

    await asUser(db, buyer, "select public.send_message($1,'Còn 50 tấn không?','text','{}'::jsonb)", [convId]);
    await asUser(db, seller, "select public.send_message($1,'Còn sẵn ạ.','text','{}'::jsonb)", [convId]);

    expect(await asUser(db, buyer, "select * from public.messages where conversation_id=$1", [convId])).toHaveLength(2);
    expect(await asUser(db, seller, "select * from public.messages where conversation_id=$1", [convId])).toHaveLength(2);
    expect(await asUser(db, outsider, "select * from public.messages where conversation_id=$1", [convId])).toHaveLength(0);

    await expectError(
      asUser(db, outsider, "select public.send_message($1,'Spy message','text','{}'::jsonb)", [convId]),
      /FORBIDDEN/
    );
  });
});
