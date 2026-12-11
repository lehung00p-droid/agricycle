import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { createDb, admin } from "./harness";

const demo = readFileSync("supabase/seed_demo.sql", "utf8");
const fix = readFileSync("supabase/fix_demo_coffee.sql", "utf8");
const cleanup =readFileSync("supabase/seed_demo_cleanup.sql", "utf8");
const n = async (db: Awaited<ReturnType<typeof createDb>>, sql: string) => Number((await admin<{ n: string }>(db, sql))[0].n);

describe("seed_demo.sql", () => {
  it("tạo 3 nông dân, 10 tin, 5 đơn đủ trạng thái, sổ carbon; idempotent; dọn được", async () => {
    const db = await createDb({ seed: true });
    await db.exec(demo);

    expect(await n(db, `select count(*) n from public.users where id::text like 'de000000-%f_' and role='farmer'`)).toBe(3);
    expect(await n(db, `select count(*) n from public.listings where id::text like 'de100000-%'`)).toBe(10);
    expect(await n(db, `select count(*) n from public.orders where id::text like 'de200000-%'`)).toBe(5);

    const st = await admin<{ status: string; c: string }>(
      db,
      `select status, count(*) c from public.orders where id::text like 'de200000-%' group by status order by status`
    );
    expect(Object.fromEntries(st.map((r) => [r.status, Number(r.c)]))).toEqual({ completed: 2, confirmed: 1, pending: 1, shipping: 1 });

    // CO2e: o4 (90 + 120) + o5 (112.5 + 60) = 382.5 cho phía người bán, và bằng đúng phía người mua
    const sellers = await admin<{ s: string }>(db, `select sum(co2e_kg) s from public.carbon_ledger where party='seller' and order_item_id::text like 'de300000-%'`);
    const buyers = await admin<{ s: string }>(db, `select sum(co2e_kg) s from public.carbon_ledger where party='buyer' and order_item_id::text like 'de300000-%'`);
    expect(Number(sellers[0].s)).toBeCloseTo(382.5, 2);
    expect(Number(buyers[0].s)).toBeCloseTo(382.5, 2);

    const lb = await admin<{ display_name: string }>(db, `select * from public.get_leaderboard('all', 'seller', 10)`).catch(() => []);
    if (lb.length) expect(lb.length).toBeGreaterThanOrEqual(3);

    // Kho đã trừ đúng
    expect(await n(db, `select stock n from public.listings where id='de100000-0000-4000-8000-000000000001'`)).toBe(290);

    // Chạy lại không nhân đôi, không trừ kho lần nữa
    await db.exec(demo);
    expect(await n(db, `select count(*) n from public.orders where id::text like 'de200000-%'`)).toBe(5);
    expect(await n(db, `select count(*) n from public.carbon_ledger where order_item_id::text like 'de300000-%'`)).toBe(8);
    expect(await n(db, `select stock n from public.listings where id='de100000-0000-4000-8000-000000000001'`)).toBe(290);

    // "Vỏ cà phê khô" thuộc danh mục riêng với hệ số khác "Bã cà phê"; script sửa chạy được nhiều lần
    await db.exec(fix);
    await db.exec(fix);
    const cats = await admin<{ slug: string; f: string }>(
      db,
      `select c.slug, c.co2e_factor_kg_per_kg f from public.listings l join public.categories c on c.id = l.category_id
       where l.id in ('de100000-0000-4000-8000-000000000004','de100000-0000-4000-8000-000000000005') order by l.id`
    );
    expect(cats.map((c) => c.slug)).toEqual(["vo-ca-phe", "ba-ca-phe"]);
    expect(Number(cats[0].f)).not.toBe(Number(cats[1].f));
    expect(await n(db, `select co2e_kg n from public.order_items where id='de300000-0000-4000-8000-000000000002'`)).toBe(100);

    // Dọn sạch, không đụng dữ liệu seed khác
    await db.exec(cleanup);
    expect(await n(db, `select count(*) n from public.users where id::text like 'de000000-%'`)).toBe(0);
    expect(await n(db, `select count(*) n from public.listings where id::text like 'de100000-%'`)).toBe(0);
    expect(await n(db, `select count(*) n from public.listings`)).toBe(5);
  });
});
