import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { createDb, asUser, admin, createUser, expectError, ADDRESS } from "./harness";
import { orderCodeFromId } from "@/lib/payments/payos";

let db: PGlite;
let buyer: string, farmer: string, other: string, a: string, b: string;
beforeAll(async () => {
  db = await createDb();
  buyer = await createUser(db, "buyer", "Buyer");
  farmer = await createUser(db, "farmer", "Farmer");
  other = await createUser(db, "farmer", "Other farmer");
  const add = async (uid: string, price: number) => (await admin<{id: string}>(db,
    "insert into public.listings (farmer_id,title,price,stock) values ($1,'Trấu', $2, 100) returning id",
    [uid, price]))[0].id;
  a = await add(farmer, 100000);
  b = await add(other, 50000);
});
afterAll(async () => { await db?.close(); });

const place = async (method = "payos", delivery = "pickup") =>
  (await asUser<{ id: string }>(db, buyer, "select public.place_order($1,$2,$3,$4) id",
    [JSON.stringify([a,b].map(listing_id => ({ listing_id, quantity: 1 }))), JSON.stringify(ADDRESS), method, delivery]))[0].id;
const read = async (id: string) => (await admin(db, "select * from public.orders where id=$1", [id]))[0];
const stock = async () => (await admin<{stock: number}>(db, "select stock from public.listings where id=$1",[a]))[0].stock;
const cancelLine = (id: string) => asUser(db, farmer,
  "select public.update_order_item_status(id,'cancelled') from public.order_items where order_id=$1 and listing_id=$2", [id,a]);
const cancel = (id: string) => asUser(db, buyer, "select public.cancel_order($1)", [id]);
const record = "select public.record_payment('payos',$1,$2,$3) as result";
const pay = async (id: string, ref: string, amount = 150000) =>
  (await admin(db, record, [String(orderCodeFromId(id)), ref, amount]))[0].result;
const expire = async (id: string) => admin(db, "update public.orders set expires_at=now()-interval '1 minute' where id=$1",[id]);
const sweep = async () => (await admin(db, "select public.expire_unpaid_orders() n"))[0].n;

describe("settlement and stock invariants", () => {
  it("releases each line once, retains quoted shipping until full cancellation", async () => {
    const before = await stock();
    const id = await place("cod","ship");
    const fee = Number((await read(id)).shipping_fee);
    expect(await stock()).toBe(before-1);
    await cancelLine(id);
    expect(Number((await read(id)).total_amount)).toBe(50000 + fee);
    expect(await stock()).toBe(before);
    await cancel(id);
    expect(await read(id)).toMatchObject({ subtotal: "0", total_amount: "0", shipping_fee: "0", status: "cancelled" });
    expect(await stock()).toBe(before);
    await expectError(cancel(id), /NOT_CANCELLABLE/);
  });

  it("matches a durable order code and applies a receipt only once", async () => {
    const id = await place();
    expect((await read(id)).payos_code).toBe(String(orderCodeFromId(id)));
    expect(await pay(id,"A",12)).toBe("amount_mismatch");
    expect((await read(id)).payment_status).toBe("unpaid");
    expect(await pay(id,"A")).toBe("applied");
    expect(await pay(id,"A")).toBe("duplicate");
    await cancelLine(id);
    expect(await pay(id,"A")).toBe("duplicate");
    expect(await read(id)).toMatchObject({ captured_amount: "150000", total_amount: "50000", payment_status: "paid" });
    expect(await pay(id,"B")).toBe("review");
    expect(await pay(await place(),"A")).toBe("conflict");
    expect(await admin(db,"select * from public.payment_receipts where order_id=$1",[id])).toHaveLength(2);
  });

  it("holds a 150000 transfer against a repriced 50000 order", async () => {
    const id = await place();
    await cancelLine(id);
    expect(await pay(id,"P")).toBe("review");
    expect(await read(id)).toMatchObject({quoted_total:"150000",captured_amount:"150000",total_amount:"50000",
      payment_status:"unpaid", reconciliation_hold:true});
    await expectError(asUser(db, other, "select public.update_order_item_status(id,'confirmed') from public.order_items where order_id=$1 and listing_id=$2",[id,b]), /RECONCILIATION_REQUIRED/);
  });

  it("ignores COD and paid orders, expires only overdue holds and reviews late transfers", async () => {
    const cod = await place("cod");
    const paid = await place();
    await pay(paid,"C");
    await expire(paid);
    const before = await stock();
    const id = await place();
    expect(await sweep()).toBe(0);
    await expire(id);
    expect(await sweep()).toBe(1);
    expect(await sweep()).toBe(0);
    expect(await pay(id,"L")).toBe("review");
    expect(await pay(id,"L")).toBe("duplicate");
    expect(await read(id)).toMatchObject({status:"cancelled",payment_status:"unpaid"});
    expect((await read(cod)).status).toBe("pending");
    expect((await read(paid)).status).toBe("pending");
    expect(await stock()).toBe(before);
  });

  it("a late notification before the sweep also releases the hold", async () => {
    const before = await stock();
    const id = await place();
    await expire(id);
    expect(await pay(id,"T")).toBe("review");
    expect(await stock()).toBe(before);
    expect(await sweep()).toBe(0);
  });

  it("protects receipt and expiry operations from browsers", async () => {
    const id = await place();
    for (const user of [buyer,null]) {
      await expectError(asUser(db,user,record,[String(orderCodeFromId(id)),"R",150000]), /permission denied/);
      await expectError(asUser(db,user,"select * from public.payment_receipts"), /permission denied/);
      await expectError(asUser(db,user,"select public.expire_unpaid_orders()"), /permission denied/);
    }
    await expectError(admin(db,"select public.mark_order_paid($1,'R')",[id]),/PAYMENT_NOT_APPLIED/);
  });
});
