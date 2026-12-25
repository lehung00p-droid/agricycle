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

const place = async (method = "payos", delivery = "pickup") => {
  const id =
  (await asUser<{ id: string }>(db, buyer, "select public.place_order($1,$2,$3,$4) id",
    [JSON.stringify([a,b].map(listing_id => ({ listing_id, quantity: 1 }))), JSON.stringify(ADDRESS), method, delivery]))[0].id;
  if (method === "payos") {
    await admin(db,"select public.claim_payment_intent($1)",[id]);
    await admin(db,"select public.finish_payment_intent($1,'link-'||$1,false)",[String(orderCodeFromId(id))]);
  }
  return id;
};
const read = async (id: string) => (await admin(db, "select * from public.orders where id=$1", [id]))[0];
const stock = async () => (await admin<{stock: number}>(db, "select stock from public.listings where id=$1",[a]))[0].stock;
const cancelLine = (id: string) => asUser(db, farmer,
  "select public.update_order_item_status(id,'cancelled') from public.order_items where order_id=$1 and listing_id=$2", [id,a]);
const cancel = (id: string) => asUser(db, buyer, "select public.cancel_order($1)", [id]);
const record = "select public.record_verified_payment('payos',$1,$2,$3,'link-'||$1) as result";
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

const step = (id:string, status:string, actor=other) => asUser(db, actor,
  "select public.update_order_item_status(id,$3) from public.order_items where order_id=$1 and listing_id=$2",[id,b,status]);
const makeAdmin = async () => {
  const id = await createUser(db,"buyer","Finance");
  await admin(db,"update public.users set role='admin' where id=$1",[id]);
  return id;
};

describe("review, evidence and link lifecycle",()=>{
  it("records underpayments, second transfers and unmatched references without crediting retries",async()=>{
    const id=await place();
    expect(await pay(id,"under",12000)).toBe("review");
    expect(await pay(id,"under",12000)).toBe("duplicate");
    expect(await pay(id,"under",14000)).toBe("conflict");
    expect(await pay(id,"more",150000)).toBe("review");
    expect(await read(id)).toMatchObject({captured_amount:"162000",reconciliation_hold:true,payment_status:"unpaid"});
    expect((await admin(db,"select * from public.webhook_inbox where order_id=$1",[id]))).toHaveLength(3);
    expect((await admin(db,"select * from public.payment_receipts where order_id=$1 and disposition='review'",[id]))).toHaveLength(2);
    expect((await admin(db,record,["0","unknown",150000]))[0].result).toBe("unmatched");
    expect(await admin(db,"select * from webhook_inbox where reference='unknown'")).toHaveLength(1);
    await expectError(step(id,"confirmed"),/RECONCILIATION_REQUIRED/);
  });
  it("the repriced amount on an obsolete link is still held",async()=>{
    const id=await place();
    await cancelLine(id);
    expect(await pay(id,"stale",50000)).toBe("review");
    expect((await read(id)).obligation_version).toBe(2);
    await expectError(step(id,"confirmed"),/RECONCILIATION_REQUIRED/);
  });
  it("does not claim v2 before confirmed cancellation, accepts a single exact v2 transfer",async()=>{
    const id=await place();
    await cancelLine(id);
    const claim=async()=> (await admin(db,"select code,amount from public.claim_payment_intent($1)",[id]))[0];
    expect((await claim()).code).toBeNull();
    await admin(db,"select public.finish_payment_intent($1,'link-'||$1,true)",[String(orderCodeFromId(id))]);
    const replacement = await claim();
    expect(replacement.amount).toBe("50000");
    expect((await claim()).code).toBeNull();
    await admin(db,"select public.finish_payment_intent($1,'link-'||$1,false)",[replacement.code]);
    expect((await admin(db,record,[replacement.code,"replacement",50000]))[0].result).toBe("applied");
    await step(id,"confirmed");
    expect(await pay(id,"another",150000)).toBe("review");
    await expectError(step(id,"shipping"),/RECONCILIATION_REQUIRED/);
  });
  it("requires evidence and independent approval before releasing a hold, replays are inert",async()=>{
    const id=await place();
    await cancelLine(id);
    await pay(id,"resolve");
    const requester=await makeAdmin(), approver=await makeAdmin();
    const request=(actor:string,evidence:string|null)=>asUser(db,actor,"select request_allocation($1,$2) id",[id,evidence]);
    await expectError(request(buyer,"E0"),/FORBIDDEN/);
    await expectError(request(requester,null),/EVIDENCE_REQUIRED/);
    const decision=(await request(requester,"document-1"))[0].id;
    const approve=(actor:string)=>asUser(db,actor,"select approve_allocation($1)",[decision]);
    await expectError(approve(requester),/SECOND_APPROVER_REQUIRED/);
    await expectError(step(id,"confirmed",approver),/RECONCILIATION_REQUIRED/);
    await approve(approver);
    await approve(approver);
    expect(await read(id)).toMatchObject({refunded_amount:"100000",captured_amount:"150000",reconciliation_hold:false});
    await step(id,"confirmed");
    await step(id,"shipping");
    await step(id,"completed",buyer);
  });
  it.each(["confirmed","shipping"])("holds after paid cancellation from %s",async status=>{
    const id=await place();
    await pay(id,"post-"+status);
    await step(id,"confirmed");
    if(status==="shipping") await step(id,"shipping");
    await cancelLine(id);
    await expectError(step(id,status==="shipping"?"completed":"shipping"),/RECONCILIATION_REQUIRED/);
    expect(await admin(db,"select delta from reconciliation_cases where order_id=$1",[id])).toEqual([{delta:"100000"}]);
  });
  it("prevents stale approval after another transfer and denies access to privileged RPCs",async()=>{
    const id=await place();
    await pay(id,"first");
    await cancelLine(id);
    const decision=(await asUser(db,await makeAdmin(),"select request_allocation($1,'doc-2') id",[id]))[0].id;
    await pay(id,"second");
    await expectError(asUser(db,await makeAdmin(),"select approve_allocation($1)",[decision]),/STALE_DECISION/);
    for(const actor of [buyer,farmer,null]){
      for(const table of ["payment_intents","webhook_inbox","reconciliation_cases","allocation_decisions"])
        await expectError(asUser(db,actor,"select * from "+table),/permission denied/);
      await expectError(asUser(db,actor,"select claim_payment_intent($1)",[id]),/permission denied/);
      await expectError(asUser(db,actor,"select finish_payment_intent('0','x',false)"),/permission denied/);
    }
  });
  it("blocks anonymization for either party on a closed order with an open case",async()=>{
    const uid=await createUser(db,"buyer","Review Buyer");
    const fid=await createUser(db,"farmer","Review Farmer");
    const listing=(await admin(db,"insert into listings(farmer_id,title,price,stock) values($1,'Corn',500,1) returning id",[fid]))[0].id;
    const id=(await asUser<{id:string}>(db,uid,"select place_order($1,$2,'payos','pickup') id",
      [JSON.stringify([{listing_id:listing,quantity:1}]),JSON.stringify(ADDRESS)]))[0].id;
    await asUser(db,uid,"select cancel_order($1)",[id]);
    expect(await pay(id,"after-close",500)).toBe("review");
    for(const actor of [uid,fid]) await expectError(asUser(db,actor,"select anonymize_my_account()"),/OPEN_RECONCILIATION/);
  });
  it("denies unsupported providers by default, including direct authenticated RPCs",async()=>{
    for(const method of ["mock","vnpay"]) await expectError(place(method),/PAYMENT_METHOD_DISABLED/);
  });
  it("quarantines expired wrong amounts, unknown link IDs and legacy missing evidence",async()=>{
    const id=await place();
    await expire(id);
    expect(await pay(id,"late-under",50000)).toBe("review");
    expect((await read(id)).status).toBe("cancelled");
    const active=await place();
    expect((await admin(db,"select record_verified_payment('payos',$1,'bad-link',150000,'wrong') result",
      [String(orderCodeFromId(active))]))[0].result).toBe("review");
    const legacy=await place();
    await admin(db,"update orders set payment_status='paid',expires_at=null where id=$1",[legacy]);
    await expectError(step(legacy,"confirmed"),/PAYMENT_REQUIRED/);
  });
});
describe("network and transaction boundaries",()=>{
  it("rolls back receipt, case and inbox on abort, then handles a lost ACK",async()=>{
    const id=await place();
    await cancelLine(id);
    await expect(db.transaction(async tx=>{
      await tx.query(record,[String(orderCodeFromId(id)),"abort",150000]);
      throw new Error("worker aborted");
    })).rejects.toThrow("worker aborted");
    for (const table of ["webhook_inbox","payment_receipts","reconciliation_cases"])
      expect(await admin(db,"select * from "+table+" where order_id=$1",[id])).toHaveLength(0);
    expect(await pay(id,"abort")).toBe("review");
    expect(await pay(id,"abort")).toBe("duplicate");
    expect(await admin(db,"select revision,delta from reconciliation_cases where order_id=$1",[id]))
      .toEqual([{revision:1,delta:"100000"}]);
  });

  it("never exposes a link from a creation that lost a race with cancellation",async()=>{
    const id=(await asUser<{id:string}>(db,buyer,"select place_order($1,$2,'payos','pickup') id",
      [JSON.stringify([a,b].map(listing_id=>({listing_id,quantity:1}))),JSON.stringify(ADDRESS)]))[0].id;
    const claim=()=>admin(db,"select code from claim_payment_intent($1)",[id]);
    const {code}=(await claim())[0];
    expect(code).toBeTruthy();
    expect((await claim())[0].code).toBeNull();
    await cancelLine(id);
    expect((await admin(db,"select finish_payment_intent($1,'too-late',false) ok",[code]))[0].ok).toBe(false);
    expect((await claim())[0].code).toBeNull();
    expect((await admin(db,"select state from payment_intents where code=$1",[code]))[0].state).toBe("cancel_pending");
  });

  it("leaves stock unchanged for a cancelled shipment pending return",async()=>{
    const id=await place("cod");
    const before=await stock();
    for(const status of ["confirmed","shipping","cancelled"])
      await asUser(db,farmer,"select update_order_item_status(id,$2) from order_items where order_id=$1 and listing_id=$3",[id,status,a]);
    expect(await stock()).toBe(before);
    expect(await admin(db,"select item_id from stock_returns r join order_items i on i.id=r.item_id where i.order_id=$1 and received_at is null",[id])).toHaveLength(1);
  });
});