import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { ADDRESS, admin, asUser, createDb, createUser, expectError } from "./harness";
import { orderCodeFromId } from "@/lib/payments/payos";

interface QueueItem {
  id: string;
  order_id: string;
  reason?: string;
  revision?: number;
  delta?: string;
  due?: string;
  gross?: string | null;
  refunded?: string;
  decision?: string | null;
  mine?: boolean | null;
  evidence?: string | null;
  receipts?: { reference: string; amount: string; disposition: string; provider: string }[];
  intents?: { code: string; link: string | null; state: string; version: number; amount: string }[];
  title?: string;
  quantity?: number;
}

interface QueueResult {
  items: QueueItem[];
  total: number;
  cases: number;
  approvals: number;
  returns: number;
}

let db: PGlite;
let buyer: string;
let farmerA: string;
let farmerB: string;
let admin1: string;
let admin2: string;
let lockedAdmin: string;
let listingA: string;
let listingB: string;

beforeAll(async () => {
  db = await createDb();
  buyer = await createUser(db, "buyer", "Buyer Q");
  farmerA = await createUser(db, "farmer", "Farmer QA");
  farmerB = await createUser(db, "farmer", "Farmer QB");
  admin1 = await createUser(db, "buyer", "Admin Q1");
  admin2 = await createUser(db, "buyer", "Admin Q2");
  lockedAdmin = await createUser(db, "buyer", "Admin QLocked");
  await admin(db, "update public.users set role='admin' where id = any($1::uuid[])", [[admin1, admin2, lockedAdmin]]);
  await admin(db, "update public.users set is_locked=true where id=$1", [lockedAdmin]);

  const add = async (uid: string, title: string, price: number) =>
    (
      await admin<{ id: string }>(
        db,
        "insert into public.listings (farmer_id, title, price, stock, unit) values ($1, $2, $3, 50, 'kg') returning id",
        [uid, title, price]
      )
    )[0].id;
  listingA = await add(farmerA, "Trấu khô Q", 100000);
  listingB = await add(farmerB, "Rơm cuộn Q", 50000);
});

afterAll(async () => {
  await db?.close();
});

const placeOnline = async () => {
  const id = (
    await asUser<{ id: string }>(db, buyer, "select public.place_order($1,$2,'payos','pickup') id", [
      JSON.stringify([
        { listing_id: listingA, quantity: 1 },
        { listing_id: listingB, quantity: 1 },
      ]),
      JSON.stringify(ADDRESS),
    ])
  )[0].id;
  await admin(db, "select public.claim_payment_intent($1)", [id]);
  await admin(db, "select public.finish_payment_intent($1,'link-'||$1,false)", [String(orderCodeFromId(id))]);
  return id;
};

const queryQueue = async (
  actor: string,
  opts: { stock?: boolean; search?: string; filter?: string; page?: number } = {}
): Promise<QueueResult> =>
  (
    await asUser<{ q: QueueResult }>(db, actor, "select public.admin_queue($1,$2,$3,$4) q", [
      opts.stock ?? false,
      opts.search ?? "",
      opts.filter ?? "all",
      opts.page ?? 1,
    ])
  )[0].q;

describe("admin_queue & request_current_allocation RPCs", () => {
  it("denies access to anon, buyer, farmer, and locked admin", async () => {
    const fakeCase = "00000000-0000-4000-8000-000000000099";
    for (const actor of [null, buyer, farmerA, lockedAdmin]) {
      await expectError(asUser(db, actor, "select public.admin_queue(false,'','all',1)"), actor ? /FORBIDDEN/ : /permission denied|FORBIDDEN/);
      await expectError(
        asUser(db, actor, "select public.request_current_allocation($1,1,'BANK-REF-01')", [fakeCase]),
        actor ? /FORBIDDEN/ : /permission denied|FORBIDDEN/
      );
    }
  });

  it("supports search, filters, stale-revision protection, and dual-control approval", async () => {
    const orderId = await placeOnline();
    // Pre-capture partial cancellation: 150,000 -> 50,000
    await asUser(
      db,
      farmerA,
      "select public.update_order_item_status(id,'cancelled') from public.order_items where order_id=$1 and listing_id=$2",
      [orderId, listingA]
    );
    const ref = "BANK-OVER-150K-001";
    const outcome = (
      await admin<{ result: string }>(
        db,
        "select public.record_verified_payment('payos',$1,$2,150000,'link-'||$1) as result",
        [String(orderCodeFromId(orderId)), ref]
      )
    )[0].result;
    expect(outcome).toBe("review");

    const all = await queryQueue(admin1);
    expect(all.total).toBe(1);
    expect(all.cases).toBe(1);
    expect(all.approvals).toBe(0);
    expect(all.returns).toBe(0);

    const item = all.items[0];
    expect(item.order_id).toBe(orderId);
    expect(item.delta).toBe("100000");
    expect(item.due).toBe("50000");
    expect(item.gross).toBe("150000");
    expect(item.receipts?.some((r) => r.reference === ref && r.disposition === "review")).toBe(true);
    expect(item.intents?.length).toBeGreaterThanOrEqual(1);

    // Filters
    expect((await queryQueue(admin1, { filter: "over" })).total).toBe(1);
    expect((await queryQueue(admin1, { filter: "under" })).total).toBe(0);
    expect((await queryQueue(admin1, { filter: "approval" })).total).toBe(0);

    // Search by order id and receipt reference (case-insensitive)
    expect((await queryQueue(admin1, { search: orderId.slice(0, 12) })).total).toBe(1);
    expect((await queryQueue(admin1, { search: ref.toLowerCase() })).total).toBe(1);
    expect((await queryQueue(admin1, { search: "nonexistent-xyz" })).total).toBe(0);

    // Invalid evidence rejected
    await expectError(
      asUser(db, admin1, "select public.request_current_allocation($1,$2,'bad space!')", [item.id, item.revision]),
      /INVALID_EVIDENCE/
    );
    await expectError(
      asUser(db, admin1, "select public.request_current_allocation($1,$2,'ab')", [item.id, item.revision]),
      /INVALID_EVIDENCE/
    );

    // Stale revision rejected
    await expectError(
      asUser(db, admin1, "select public.request_current_allocation($1,$2,'BANK-REF-100K')", [item.id, (item.revision ?? 1) + 99]),
      /STALE_DECISION/
    );

    // Admin 1 requests allocation
    const decisionId = (
      await asUser<{ id: string }>(
        db,
        admin1,
        "select public.request_current_allocation($1,$2,'BANK-REF-100K') id",
        [item.id, item.revision]
      )
    )[0].id;
    expect(decisionId).toBeTruthy();

    const q1 = await queryQueue(admin1, { filter: "approval" });
    expect(q1.total).toBe(1);
    expect(q1.approvals).toBe(1);
    expect(q1.items[0].mine).toBe(true);
    expect(q1.items[0].evidence).toBe("BANK-REF-100K");

    const q2 = await queryQueue(admin2, { filter: "approval" });
    expect(q2.items[0].mine).toBe(false);

    // Same admin cannot self-approve
    await expectError(
      asUser(db, admin1, "select public.approve_allocation($1)", [decisionId]),
      /SECOND_APPROVER_REQUIRED/
    );

    // Second admin approves and clears queue
    await asUser(db, admin2, "select public.approve_allocation($1)", [decisionId]);
    const after = await queryQueue(admin1);
    expect(after.total).toBe(0);
    expect(after.cases).toBe(0);
    expect(after.approvals).toBe(0);
  });

  it("lists shipping cancellations in the stock return queue and restores stock once", async () => {
    const beforeStock = (
      await admin<{ stock: number }>(db, "select stock from public.listings where id=$1", [listingA])
    )[0].stock;

    const codOrder = (
      await asUser<{ id: string }>(db, buyer, "select public.place_order($1,$2,'cod','pickup') id", [
        JSON.stringify([{ listing_id: listingA, quantity: 3 }]),
        JSON.stringify(ADDRESS),
      ])
    )[0].id;
    const itemId = (
      await admin<{ id: string }>(db, "select id from public.order_items where order_id=$1", [codOrder])
    )[0].id;

    for (const status of ["confirmed", "shipping", "cancelled"]) {
      await asUser(db, farmerA, "select public.update_order_item_status($1,$2)", [itemId, status]);
    }

    const midStock = (
      await admin<{ stock: number }>(db, "select stock from public.listings where id=$1", [listingA])
    )[0].stock;
    expect(midStock).toBe(beforeStock - 3);

    const stockQueue = await queryQueue(admin1, { stock: true, search: "trấu" });
    expect(stockQueue.returns).toBe(1);
    expect(stockQueue.total).toBe(1);
    expect(stockQueue.items[0].id).toBe(itemId);
    expect(stockQueue.items[0].quantity).toBe(3);

    // Confirm return twice -> first restores stock, second raises NO_PENDING_RETURN
    await asUser(db, admin1, "select public.confirm_stock_return($1)", [itemId]);
    await expectError(
      asUser(db, admin2, "select public.confirm_stock_return($1)", [itemId]),
      /NO_PENDING_RETURN/
    );

    const afterStock = (
      await admin<{ stock: number }>(db, "select stock from public.listings where id=$1", [listingA])
    )[0].stock;
    expect(afterStock).toBe(beforeStock);

    const emptyQueue = await queryQueue(admin1, { stock: true });
    expect(emptyQueue.returns).toBe(0);
    expect(emptyQueue.total).toBe(0);
  });
});
