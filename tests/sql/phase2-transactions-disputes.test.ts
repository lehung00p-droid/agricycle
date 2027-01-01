import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { admin, asUser, createDb, createUser, expectError } from "./harness";

describe("Phase 2 SQL — State machine, pricing, receipts, COD reconciliation & disputes", () => {
  let db: PGlite;
  let buyerA: string;
  let buyerB: string;
  let sellerA: string;
  let sellerB: string;
  let sysAdmin: string;
  let catId: string;

  beforeAll(async () => {
    db = await createDb();
    buyerA = await createUser(db, "buyer", "P2 Buyer A");
    buyerB = await createUser(db, "buyer", "P2 Buyer B");
    sellerA = await createUser(db, "farmer", "P2 Seller A");
    sellerB = await createUser(db, "farmer", "P2 Seller B");
    sysAdmin = await createUser(db, "buyer", "P2 Admin");
    await admin(db, "update public.users set role = 'admin' where id = $1", [sysAdmin]);
    catId = (
      await admin<{ id: string }>(
        db,
        "insert into public.categories (slug, name, co2e_factor_kg_per_kg, weight_per_unit_kg) values ('p2-straw', 'Rơm P2', 0.2, '{\"kg\":1,\"bao\":25,\"bó\":8,\"tấn\":1000}'::jsonb) returning id"
      )
    )[0].id;
    await admin(db, "insert into public.settings (key, value) values ('shipping.flat_fee', '15000'::jsonb), ('shipping.free_over', '0'::jsonb) on conflict (key) do update set value = excluded.value");
  });

  afterAll(async () => {
    await db.close();
  });

  const addr = JSON.stringify({ full_name: "Người mua thử", phone: "0901234567", address: "123 đường Lê Lợi, Cam Lâm" });

  it("QA-02-01 & QA-02-02: enforces MOQ, price snapshot, oversell guard, state machine & cross-seller isolation", async () => {
    const lid = (
      await admin<{ id: string }>(
        db,
        "insert into public.listings (farmer_id, category_id, title, price, unit, stock, min_order_qty, region, status) values ($1, $2, 'Rơm khô QA', 4000, 'kg', 100, 10, 'Khánh Hòa', 'active') returning id",
        [sellerA, catId]
      )
    )[0].id;

    // MOQ 10: 9 kg rejected, 101 kg rejected
    await expectError(
      asUser(db, buyerA, "select public.place_order($1::jsonb, $2::jsonb, 'cod', 'ship', null, 'p2-moq-0001')", [
        JSON.stringify([{ listing_id: lid, quantity: 9 }]),
        addr,
      ]),
      /MIN_ORDER_QTY/
    );
    await expectError(
      asUser(db, buyerA, "select public.place_order($1::jsonb, $2::jsonb, 'cod', 'ship', null, 'p2-stk-0001')", [
        JSON.stringify([{ listing_id: lid, quantity: 101 }]),
        addr,
      ]),
      /OUT_OF_STOCK/
    );

    // Buyer A buys 70 kg, Buyer B tries 70 kg -> rejected (only 30 left)
    const orderA = (
      await asUser<{ id: string }>(
        db,
        buyerA,
        "select public.place_order($1::jsonb, $2::jsonb, 'cod', 'ship', null, 'p2-buy-70-01') as id",
        [JSON.stringify([{ listing_id: lid, quantity: 70 }]), addr]
      )
    )[0].id;
    await expectError(
      asUser(db, buyerB, "select public.place_order($1::jsonb, $2::jsonb, 'cod', 'ship', null, 'p2-buy-70-02')", [
        JSON.stringify([{ listing_id: lid, quantity: 70 }]),
        addr,
      ]),
      /OUT_OF_STOCK/
    );

    // Snapshot preserved after listing price changes
    await admin(db, "update public.listings set price = 9999 where id = $1", [lid]);
    const itemA = (
      await admin<{ id: string; price: string; payable_amount: string }>(
        db,
        "select id, price, payable_amount from public.order_items where order_id = $1",
        [orderA]
      )
    )[0];
    expect(Number(itemA.price)).toBe(4000);
    expect(Number(itemA.payable_amount)).toBe(280000);

    // Invalid state jump pending -> completed & cross-seller update blocked
    await expectError(
      asUser(db, sellerA, "select public.update_order_item_status($1, 'completed')", [itemA.id]),
      /FORBIDDEN_TRANSITION|INVALID_TRANSITION/
    );
    await expectError(
      asUser(db, sellerB, "select public.update_order_item_status($1, 'confirmed')", [itemA.id]),
      /FORBIDDEN|NOT_FOUND/
    );

    // Valid history recorded
    await asUser(db, sellerA, "select public.update_order_item_status($1, 'confirmed')", [itemA.id]);
    const hist = await admin<{ to_status: string }>(
      db,
      "select to_status from public.order_status_history where order_item_id = $1 order by created_at",
      [itemA.id]
    );
    expect(hist.map((h) => h.to_status)).toEqual(["pending", "confirmed"]);
  });

  it("QA-02-03: computes 25kg * 4000 + 15000 = 115000, multi-seller split & idempotent retry", async () => {
    const lid1 = (
      await asUser<{ id: string }>(
        db,
        sellerA,
        "insert into public.listings (farmer_id, category_id, title, price, unit, stock, region, status) values ($1, $2, 'Vỏ xoài A', 4000, 'kg', 100, 'Khánh Hòa', 'active') returning id",
        [sellerA, catId]
      )
    )[0].id;
    const lid2 = (
      await asUser<{ id: string }>(
        db,
        sellerB,
        "insert into public.listings (farmer_id, category_id, title, price, unit, stock, region, status) values ($1, $2, 'Trấu B', 2000, 'kg', 100, 'Đồng Tháp', 'active') returning id",
        [sellerB, catId]
      )
    )[0].id;

    // Exact 25 kg * 4,000 + 15,000 = 115,000 with retry idempotency
    const items1 = JSON.stringify([{ listing_id: lid1, quantity: 25 }]);
    const o1 = (await asUser<{ id: string }>(db, buyerA, "select public.place_order($1::jsonb, $2::jsonb, 'cod', 'ship', null, 'p2-idem-115k') as id", [items1, addr]))[0].id;
    const o1Retry = (await asUser<{ id: string }>(db, buyerA, "select public.place_order($1::jsonb, $2::jsonb, 'cod', 'ship', null, 'p2-idem-115k') as id", [items1, addr]))[0].id;
    expect(o1Retry).toBe(o1);
    const total1 = (await admin<{ total_amount: string }>(db, "select total_amount from public.orders where id = $1", [o1]))[0];
    expect(Number(total1.total_amount)).toBe(115000);
    const stock1 = (await admin<{ stock: number }>(db, "select stock from public.listings where id = $1", [lid1]))[0].stock;
    expect(stock1).toBe(75);

    // Payload mismatch rejected
    await expectError(
      asUser(db, buyerA, "select public.place_order($1::jsonb, $2::jsonb, 'cod', 'ship', null, 'p2-idem-115k')", [
        JSON.stringify([{ listing_id: lid1, quantity: 30 }]),
        addr,
      ]),
      /IDEMPOTENCY_CONFLICT/
    );

    // Multi-seller split order creates 2 items & 2 COD settlements
    const oMulti = (
      await asUser<{ id: string }>(
        db,
        buyerA,
        "select public.place_order($1::jsonb, $2::jsonb, 'cod', 'ship', null, 'p2-multi-0001') as id",
        [JSON.stringify([{ listing_id: lid1, quantity: 10 }, { listing_id: lid2, quantity: 10 }]), addr]
      )
    )[0].id;
    const codRows = await admin<{ farmer_id: string; expected_amount: string }>(
      db,
      "select farmer_id, expected_amount from public.cod_settlements where order_id = $1",
      [oMulti]
    );
    expect(codRows.length).toBe(2);
  });

  it("QA-02-04 & QA-02-07: handles 100kg order -> 80kg delivered -> 10kg rejected -> 70kg payable, scaled CO2e & single stock return", async () => {
    const lid = (
      await asUser<{ id: string }>(
        db,
        sellerA,
        "insert into public.listings (farmer_id, category_id, title, price, unit, stock, region, status) values ($1, $2, 'Phụ phẩm cân', 4000, 'kg', 100, 'Khánh Hòa', 'active') returning id",
        [sellerA, catId]
      )
    )[0].id;
    const orderId = (
      await asUser<{ id: string }>(
        db,
        buyerA,
        "select public.place_order($1::jsonb, $2::jsonb, 'cod', 'ship', null, 'p2-rec-100kg') as id",
        [JSON.stringify([{ listing_id: lid, quantity: 100 }]), addr]
      )
    )[0].id;
    const item = (await admin<{ id: string; co2e_kg: string }>(db, "select id, co2e_kg from public.order_items where order_id = $1", [orderId]))[0];
    const origCo2 = Number(item.co2e_kg);

    await asUser(db, sellerA, "select public.update_order_item_status($1, 'confirmed')", [item.id]);
    await asUser(db, sellerA, "select public.update_order_item_status($1, 'shipping')", [item.id]);

    // Seller submits 80 kg delivered; buyer requests revision first (stays shipping)
    await asUser(db, sellerA, "select public.submit_delivery_receipt($1, 80, 79.5, '{}', 'Độ ẩm ổn')", [item.id]);
    const revRes = (await asUser<{ r: { status: string; item_status: string } }>(
      db,
      buyerA,
      "select public.confirm_delivery_receipt($1, 0, 'request_revision', 'Cần bổ sung ảnh cân') as r",
      [item.id]
    ))[0].r;
    expect(revRes.status).toBe("revision_requested");
    expect(revRes.item_status).toBe("shipping");

    // Seller re-submits 80 kg; buyer partial_accept 70 kg (10 kg rejected)
    await asUser(db, sellerA, "select public.submit_delivery_receipt($1, 80, 80, '{}', 'Đã kiểm tra lại')", [item.id]);
    const accRes = (await asUser<{ r: { accepted_qty: number; rejected_qty: number; unshipped_qty: number; payable_amount: number; co2e_kg: number } }>(
      db,
      buyerA,
      "select public.confirm_delivery_receipt($1, 70, 'partial_accept', '10 kg ẩm mốc') as r",
      [item.id]
    ))[0].r;
    expect(accRes.accepted_qty).toBe(70);
    expect(accRes.rejected_qty).toBe(10);
    expect(accRes.unshipped_qty).toBe(20);
    expect(Number(accRes.payable_amount)).toBe(280000);
    expect(Number(accRes.co2e_kg)).toBeCloseTo(origCo2 * 0.7, 3);

    // Carbon ledger records scaled CO2e exactly once per party (2 rows total)
    const ledger = await admin<{ party: string; co2e_kg: string }>(
      db,
      "select party, co2e_kg from public.carbon_ledger where order_item_id = $1",
      [item.id]
    );
    expect(ledger.length).toBe(2);
    expect(Number(ledger[0].co2e_kg)).toBeCloseTo(origCo2 * 0.7, 3);

    // Single stock return of 30 kg succeeds; second attempt rejected
    await asUser(db, sellerA, "select public.confirm_receipt_stock_return($1, 30)", [item.id]);
    expect((await admin<{ stock: number }>(db, "select stock from public.listings where id = $1", [lid]))[0].stock).toBe(30);
    await expectError(
      asUser(db, sellerA, "select public.confirm_receipt_stock_return($1, 10)", [item.id]),
      /RETURN_ALREADY_CONFIRMED/
    );
    await expectError(
      asUser(db, sysAdmin, "select public.confirm_stock_return($1)", [item.id]),
      /NO_PENDING_RETURN|no rows/i
    );
  });

  it("QA-02-05: reconciles COD collection, discrepancy detection, and audited admin adjustment", async () => {
    const lid = (
      await asUser<{ id: string }>(
        db,
        sellerA,
        "insert into public.listings (farmer_id, category_id, title, price, unit, stock, region, status) values ($1, $2, 'Bã mía COD', 4000, 'kg', 50, 'Khánh Hòa', 'active') returning id",
        [sellerA, catId]
      )
    )[0].id;
    const orderId = (
      await asUser<{ id: string }>(
        db,
        buyerA,
        "select public.place_order($1::jsonb, $2::jsonb, 'cod', 'ship', null, 'p2-cod-0001') as id",
        [JSON.stringify([{ listing_id: lid, quantity: 25 }]), addr]
      )
    )[0].id;
    const itemId = (await admin<{ id: string }>(db, "select id from public.order_items where order_id = $1", [orderId]))[0].id;
    await asUser(db, sellerA, "select public.update_order_item_status($1, 'confirmed')", [itemId]);
    await asUser(db, sellerA, "select public.update_order_item_status($1, 'shipping')", [itemId]);

    // Short collection flags discrepancy
    const sId = (
      await asUser<{ id: string }>(db, sellerA, "select public.record_cod_collection($1, 90000, 'COD-001') as id", [itemId])
    )[0].id;
    const row1 = (await admin<{ status: string; discrepancy_amount: string }>(db, "select status, discrepancy_amount from public.cod_settlements where id = $1", [sId]))[0];
    expect(row1.status).toBe("discrepancy");
    expect(Number(row1.discrepancy_amount)).toBe(-10000);

    // Non-admin blocked
    await expectError(
      asUser(db, sellerA, "select public.admin_adjust_cod_settlement($1, 0, 'settled', 'xac nhan')", [sId]),
      /FORBIDDEN/
    );

    // Admin adjusts & writes audit log
    await asUser(db, sysAdmin, "select public.admin_adjust_cod_settlement($1, 0, 'adjusted', 'Đã đối chiếu biên lai giao thiếu')", [sId]);
    const audit = await admin(db, "select action from public.admin_audit_logs where action = 'adjust_cod_settlement'");
    expect(audit.length).toBe(1);
  });

  it("QA-02-06: isolates disputes per participant, logs admin resolution, and blocks invalid reviews", async () => {
    const lid = (
      await asUser<{ id: string }>(
        db,
        sellerA,
        "insert into public.listings (farmer_id, category_id, title, price, unit, stock, region, status) values ($1, $2, 'Vỏ dừa QA', 5000, 'kg', 50, 'Khánh Hòa', 'active') returning id",
        [sellerA, catId]
      )
    )[0].id;
    const orderId = (
      await asUser<{ id: string }>(
        db,
        buyerA,
        "select public.place_order($1::jsonb, $2::jsonb, 'cod', 'ship', null, 'p2-disp-0001') as id",
        [JSON.stringify([{ listing_id: lid, quantity: 10 }]), addr]
      )
    )[0].id;
    const itemId = (await admin<{ id: string }>(db, "select id from public.order_items where order_id = $1", [orderId]))[0].id;

    // Review before completed rejected
    await expectError(asUser(db, buyerA, "select public.submit_review($1, 5, 'Tot')", [itemId]), /NOT_COMPLETED/);

    // Buyer opens dispute + posts message
    const dId = (
      await asUser<{ id: string }>(
        db,
        buyerA,
        "select public.open_order_dispute($1, 'short_delivery', 'Đơn hàng giao thiếu so với phiếu xuất kho', array['EV-01']) as id",
        [itemId]
      )
    )[0].id;
    await asUser(db, buyerA, "select public.add_dispute_message($1, 'Đính kèm mã biên nhận EV-01')", [dId]);

    // Unrelated seller B cannot see or post to dispute
    expect((await asUser(db, sellerB, "select id from public.order_disputes")).length).toBe(0);
    await expectError(asUser(db, sellerB, "select public.add_dispute_message($1, 'Xam nhap')", [dId]), /FORBIDDEN/);

    // Admin resolves with audit log
    await asUser(db, sysAdmin, "select public.admin_resolve_order_dispute($1, 'resolved_buyer', 'Đã đối chiếu và chấp thuận hoàn bù')", [dId]);
    const audit = await admin(db, "select action from public.admin_audit_logs where action = 'resolve_order_dispute'");
    expect(audit.length).toBe(1);

    // Complete item -> first review succeeds, duplicate review rejected
    await asUser(db, sellerA, "select public.update_order_item_status($1, 'confirmed')", [itemId]);
    await asUser(db, sellerA, "select public.update_order_item_status($1, 'shipping')", [itemId]);
    await asUser(db, buyerA, "select public.update_order_item_status($1, 'completed')", [itemId]);
    await asUser(db, buyerA, "select public.submit_review($1, 5, 'Giao đúng hẹn')", [itemId]);
    await expectError(asUser(db, buyerA, "select public.submit_review($1, 4, 'Gui trung')", [itemId]), /ALREADY_REVIEWED/);
  });
});
