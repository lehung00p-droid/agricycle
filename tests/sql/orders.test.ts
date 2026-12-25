import { describe, it, expect, beforeAll } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { createDb, asUser, admin, createUser, expectError, ADDRESS } from "./harness";

let db: PGlite;
let farmerA: string, farmerB: string, buyer1: string, buyer2: string;
let cat: string, l1: string, l2: string;

const item = (id: string, quantity: number) => ({ listing_id: id, quantity });
const place = (uid: string, items: unknown[], extra: { pay?: string; del?: string } = {}) =>
  asUser<{ place_order: string }>(db, uid, `select public.place_order($1::jsonb, $2::jsonb, $3, $4, null)`, [
    JSON.stringify(items), JSON.stringify(ADDRESS), extra.pay ?? "cod", extra.del ?? "ship",
  ]).then((r) => r[0].place_order);
const setStatus = (uid: string, itemId: string, st: string) =>
  asUser(db, uid, `select public.update_order_item_status($1, $2)`, [itemId, st]);

async function itemsOf(orderId: string) {
  return admin<{ id: string; status: string; co2e_kg: string; carbon_counted: boolean; price: string; farmer_id: string }>(
    db, `select id, status, co2e_kg, carbon_counted, price, farmer_id from public.order_items where order_id=$1 order by created_at`, [orderId]);
}
async function stock(id: string) {
  return Number((await admin<{ stock: number }>(db, `select stock from public.listings where id=$1`, [id]))[0].stock);
}

beforeAll(async () => {
  db = await createDb();
  farmerA = await createUser(db, "farmer", "Farmer A");
  farmerB = await createUser(db, "farmer", "Farmer B");
  buyer1 = await createUser(db, "buyer", "Buyer One");
  buyer2 = await createUser(db, "buyer", "Buyer Two");
  cat = (await admin<{ id: string }>(db,
    `insert into public.categories (slug, name, co2e_factor_kg_per_kg, weight_per_unit_kg)
     values ('tran-test','Trấu',0.5,'{"kg":1,"tấn":1000,"bao":20}') returning id`))[0].id;
  l1 = (await admin<{ id: string }>(db,
    `insert into public.listings (farmer_id, category_id, title, price, unit, stock, status)
     values ($1,$2,'Trấu bao',100000,'bao',10,'active') returning id`, [farmerA, cat]))[0].id;
  l2 = (await admin<{ id: string }>(db,
    `insert into public.listings (farmer_id, category_id, title, price, unit, stock, status)
     values ($1,$2,'Trấu kg',2000,'kg',100,'active') returning id`, [farmerB, cat]))[0].id;
});

describe("place_order", () => {
  it("lấy giá/farmer/CO2e từ DB, trừ tồn kho, tính tổng + phí ship", async () => {
    const order = await place(buyer1, [item(l1, 2), item(l2, 10)]);
    const its = await itemsOf(order);
    expect(its).toHaveLength(2);
    const a = its.find((i) => i.farmer_id === farmerA)!;
    expect(Number(a.price)).toBe(100000);
    // 2 bao * 20 kg * 0.5 = 20
    expect(Number(a.co2e_kg)).toBeCloseTo(20, 4);
    const o = (await admin<{ subtotal: string; shipping_fee: string; total_amount: string; status: string }>(db,
      `select subtotal, shipping_fee, total_amount, status from public.orders where id=$1`, [order]))[0];
    expect(Number(o.subtotal)).toBe(2 * 100000 + 10 * 2000);
    expect(Number(o.shipping_fee)).toBe(25000); // < 500k nên tính phí
    expect(Number(o.total_amount)).toBe(245000);
    expect(o.status).toBe("pending");
    expect(await stock(l1)).toBe(8);
    expect(await stock(l2)).toBe(90);
  });

  it("phí ship cố định cho đơn nhỏ, nhận tại chỗ thì 0", async () => {
    const o1 = await place(buyer1, [item(l2, 1)]);
    const r1 = await admin<{ shipping_fee: string }>(db, `select shipping_fee from public.orders where id=$1`, [o1]);
    expect(Number(r1[0].shipping_fee)).toBe(25000);
    const o2 = await place(buyer1, [item(l2, 1)], { del: "pickup" });
    const r2 = await admin<{ shipping_fee: string }>(db, `select shipping_fee from public.orders where id=$1`, [o2]);
    expect(Number(r2[0].shipping_fee)).toBe(0);
  });

  it("không bán quá tồn kho (tuần tự) và rollback toàn bộ", async () => {
    const before = await stock(l1);
    await expectError(place(buyer2, [item(l2, 1), item(l1, before + 1)]), /OUT_OF_STOCK/);
    expect(await stock(l1)).toBe(before);
    const n = await admin<{ n: string }>(db, `select count(*) n from public.orders where buyer_id=$1`, [buyer2]);
    expect(Number(n[0].n)).toBe(0);
    // mua đúng hết số còn lại -> ok, người sau thất bại
    await place(buyer2, [item(l1, before)]);
    expect(await stock(l1)).toBe(0);
    await expectError(place(buyer1, [item(l1, 1)]), /OUT_OF_STOCK/);
  });

  it("cùng listing trong nhiều dòng được gộp để kiểm tồn kho", async () => {
    await admin(db, `update public.listings set stock=5 where id=$1`, [l2]);
    await expectError(place(buyer1, [item(l2, 3), item(l2, 3)]), /OUT_OF_STOCK/);
    expect(await stock(l2)).toBe(5);
  });

  it("farmer không mua hàng của chính mình; từ chối số lượng sai; khách chưa đăng nhập bị chặn", async () => {
    await expectError(place(farmerA, [item(l1, 1)]), /OWN_LISTING|OUT_OF_STOCK/);
    await expectError(place(buyer1, [item(l2, 0)]), /INVALID_QUANTITY/);
    await expectError(place(buyer1, [item(l2, -2)]), /INVALID_QUANTITY/);
    await expectError(place(buyer1, []), /EMPTY_CART/);
    await expectError(asUser(db, null, `select public.place_order('[]'::jsonb,'{}'::jsonb)`), /permission denied|AUTH_REQUIRED/);
  });

  it("từ chối tin ẩn/xóa, SĐT sai, tài khoản bị khóa", async () => {
    const hidden = (await admin<{ id: string }>(db,
      `insert into public.listings (farmer_id, category_id, title, price, unit, stock, status)
       values ($1,$2,'Tin ẩn',1000,'kg',5,'hidden') returning id`, [farmerA, cat]))[0].id;
    await expectError(place(buyer1, [item(hidden, 1)]), /LISTING_UNAVAILABLE/);
    await expectError(
      asUser(db, buyer1, `select public.place_order($1::jsonb, '{"full_name":"A B","phone":"123","address":"abcdefg"}'::jsonb)`, [JSON.stringify([item(l2, 1)])]),
      /INVALID_PHONE/
    );
    await admin(db, `update public.users set is_locked=true where id=$1`, [buyer2]);
    await expectError(place(buyer2, [item(l2, 1)]), /ACCOUNT_LOCKED/);
    await admin(db, `update public.users set is_locked=false where id=$1`, [buyer2]);
  });

  it("client không thể tự insert/sửa orders, order_items hay giá", async () => {
    await expectError(asUser(db, buyer1, `insert into public.orders (buyer_id, total_amount) values ($1, 1)`, [buyer1]), /permission denied/);
    await expectError(asUser(db, buyer1, `update public.order_items set price = 1`), /permission denied/);
    await expectError(asUser(db, buyer1, `delete from public.orders`), /permission denied/);
    await expectError(asUser(db, farmerA, `update public.listings set stock = -1 where farmer_id=$1`, [farmerA]), /permission denied/);
    await expectError(admin(db, `update public.listings set stock = -1 where farmer_id=$1`, [farmerA]), /check constraint|violates/);
  });

  it("thanh toán online phải trả tiền trước khi người bán xác nhận", async () => {
    await admin(db, `update public.listings set stock=50 where id=$1`, [l2]);
    await admin(db, "insert into public.settings(key,value) values('payment.allow_mock','true')");
    const order = await place(buyer1, [item(l2, 1)], { pay: "mock" });
    const [it] = await itemsOf(order);
    await expectError(setStatus(farmerB, it.id, "confirmed"), /PAYMENT_REQUIRED/);
    await admin(db, `select public.mark_order_paid($1, 'REF1')`, [order]);
    await setStatus(farmerB, it.id, "confirmed");
    expect((await itemsOf(order))[0].status).toBe("confirmed");
  });
});

describe("trạng thái, hoàn kho, carbon", () => {
  it("chuyển trạng thái đúng người, đúng thứ tự; order suy ra từ item", async () => {
    await admin(db, `update public.listings set stock=20 where id in ($1,$2)`, [l1, l2]);
    const order = await place(buyer2, [item(l1, 1), item(l2, 5)]);
    const its = await itemsOf(order);
    const ia = its.find((i) => i.farmer_id === farmerA)!;
    const ib = its.find((i) => i.farmer_id === farmerB)!;

    await expectError(setStatus(farmerB, ia.id, "confirmed"), /NOT_FOUND/); // không thuộc farmer B
    await expectError(setStatus(buyer2, ia.id, "confirmed"), /FORBIDDEN_TRANSITION/); // buyer không xác nhận
    await expectError(setStatus(farmerA, ia.id, "completed"), /FORBIDDEN_TRANSITION/); // nhảy bậc

    await setStatus(farmerA, ia.id, "confirmed");
    let o = (await admin<{ status: string }>(db, `select status from public.orders where id=$1`, [order]))[0];
    expect(o.status).toBe("confirmed"); // đã có item được xác nhận
    await setStatus(farmerB, ib.id, "confirmed");
    o = (await admin<{ status: string }>(db, `select status from public.orders where id=$1`, [order]))[0];
    expect(o.status).toBe("confirmed");

    await setStatus(farmerA, ia.id, "shipping");
    await setStatus(farmerB, ib.id, "shipping");
    // carbon chưa ghi khi chưa hoàn thành
    expect(Number((await admin<{ n: string }>(db, `select count(*) n from public.carbon_ledger where order_item_id in ($1,$2)`, [ia.id, ib.id]))[0].n)).toBe(0);

    await setStatus(buyer2, ia.id, "completed"); // buyer xác nhận đã nhận
    await setStatus(farmerB, ib.id, "completed");
    o = (await admin<{ status: string }>(db, `select status from public.orders where id=$1`, [order]))[0];
    expect(o.status).toBe("completed");
    const led = await admin<{ party: string; co2e_kg: string; user_id: string }>(db,
      `select party, co2e_kg, user_id from public.carbon_ledger where order_item_id=$1 order by party`, [ia.id]);
    expect(led).toHaveLength(2);
    expect(led[0]).toMatchObject({ party: "buyer", user_id: buyer2 });
    expect(led[1]).toMatchObject({ party: "seller", user_id: farmerA });
    expect(Number(led[0].co2e_kg)).toBeCloseTo(10, 4); // 1 bao*20kg*0.5

    // lịch sử trạng thái
    const h = await admin<{ n: string }>(db, `select count(*) n from public.order_status_history where order_item_id=$1`, [ia.id]);
    expect(Number(h[0].n)).toBe(4); // null->pending, confirmed, shipping, completed
  });

  it("hủy đơn hoàn tồn kho; không ghi carbon", async () => {
    const before = await stock(l2);
    const order = await place(buyer1, [item(l2, 4)]);
    expect(await stock(l2)).toBe(before - 4);
    const n = await asUser<{ cancel_order: number }>(db, buyer1, `select public.cancel_order($1)`, [order]);
    expect(n[0].cancel_order).toBe(1);
    expect(await stock(l2)).toBe(before);
    expect((await admin<{ status: string }>(db, `select status from public.orders where id=$1`, [order]))[0].status).toBe("cancelled");
    await expectError(asUser(db, buyer1, `select public.cancel_order($1)`, [order]), /NOT_CANCELLABLE/);
    await expectError(asUser(db, buyer2, `select public.cancel_order($1)`, [order]), /NOT_FOUND/);
  });

  it("buyer không hủy được khi đã xác nhận; admin hủy mục đã hoàn thành -> đảo carbon + nhập kho có xác nhận", async () => {
    await admin(db, `update public.listings set stock=20 where id=$1`, [l2]);
    const order = await place(buyer1, [item(l2, 3)]);
    const [it] = await itemsOf(order);
    await setStatus(farmerB, it.id, "confirmed");
    await expectError(asUser(db, buyer1, `select public.cancel_order($1)`, [order]), /NOT_CANCELLABLE/);
    await expectError(setStatus(buyer1, it.id, "cancelled"), /FORBIDDEN_TRANSITION/);
    await setStatus(farmerB, it.id, "shipping");
    await setStatus(farmerB, it.id, "completed");
    const sum = async (u: string) => Number((await admin<{ s: string }>(db, `select coalesce(sum(co2e_kg),0) s from public.carbon_ledger where user_id=$1`, [u]))[0].s);
    const b0 = await sum(buyer1);
    expect(b0).toBeGreaterThan(0);
    const adminId = await createUser(db, "buyer", "Admin X");
    await admin(db, `update public.users set role='admin' where id=$1`, [adminId]);
    await expectError(setStatus(farmerB, it.id, "cancelled"), /FORBIDDEN_TRANSITION/);
    const s0 = await stock(l2);
    await setStatus(adminId, it.id, "cancelled");
    expect(await stock(l2)).toBe(s0);
    const receive = (uid: string) => asUser(db, uid, "select public.confirm_stock_return($1)", [it.id]);
    await expectError(receive(farmerB), /FORBIDDEN/);
    await receive(adminId);
    await expectError(receive(adminId), /NO_PENDING_RETURN/);
    expect(await stock(l2)).toBe(s0 + 3);
    const rows = await admin<{ n: string }>(db, `select count(*) n from public.carbon_ledger where order_item_id=$1`, [it.id]);
    expect(Number(rows[0].n)).toBe(4); // 2 earn + 2 reverse
    expect(await sum(buyer1)).toBeCloseTo(b0 - 3 * 0.5, 4); // tổng của buyer1 giảm đúng phần đã đảo
  });

  it("chống gian lận: giới hạn số đơn cùng cặp mỗi ngày", async () => {
    await admin(db, `update public.listings set stock=500 where id=$1`, [l2]);
    const fresh = await createUser(db, "buyer", "Pair Buyer");
    const counted: boolean[] = [];
    for (let i = 0; i < 5; i++) {
      const order = await place(fresh, [item(l2, 1)]);
      const [it] = await itemsOf(order);
      await setStatus(farmerB, it.id, "confirmed");
      await setStatus(farmerB, it.id, "shipping");
      await setStatus(farmerB, it.id, "completed");
      counted.push((await itemsOf(order))[0].carbon_counted);
    }
    expect(counted).toEqual([true, true, true, false, false]);
    const n = await admin<{ n: string }>(db, `select count(*) n from public.carbon_ledger where user_id=$1`, [fresh]);
    expect(Number(n[0].n)).toBe(3);
  });

  it("đánh giá: chỉ buyer, chỉ sau khi hoàn thành, mỗi item một lần", async () => {
    await admin(db, `update public.listings set stock=50 where id=$1`, [l2]);
    const order = await place(buyer2, [item(l2, 1)]);
    const [it] = await itemsOf(order);
    await expectError(asUser(db, buyer2, `select public.submit_review($1, 5, 'tot')`, [it.id]), /NOT_COMPLETED/);
    await setStatus(farmerB, it.id, "confirmed");
    await setStatus(farmerB, it.id, "shipping");
    await setStatus(farmerB, it.id, "completed");
    await expectError(asUser(db, buyer1, `select public.submit_review($1, 5, 'x')`, [it.id]), /NOT_FOUND/);
    await expectError(asUser(db, buyer2, `select public.submit_review($1, 9, 'x')`, [it.id]), /INVALID_RATING/);
    await asUser(db, buyer2, `select public.submit_review($1, 5, 'rất tốt')`, [it.id]);
    await expectError(asUser(db, buyer2, `select public.submit_review($1, 4, 'lần 2')`, [it.id]), /ALREADY_REVIEWED/);
    const s = await asUser<{ avg_rating: string; review_count: string }>(db, null, `select * from public.get_rating_summary($1, null)`, [farmerB]);
    expect(Number(s[0].review_count)).toBe(1);
  });
});

