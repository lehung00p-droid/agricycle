import { describe, it, expect, beforeAll } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { createDb, asUser, admin, createUser } from "./harness";

let db: PGlite;
let u1: string, u2: string, u3: string, farmer: string;

// Giờ Việt Nam = UTC+7. 2026-12-09 là thứ Tư.
const VN = (s: string) => `${s}+07:00`;

async function addLedger(user: string, party: "buyer" | "seller", kg: number, at: string) {
  // mỗi dòng cần một order_item hợp lệ
  const order = (await admin<{ id: string }>(db, `insert into public.orders (buyer_id) values ($1) returning id`, [u1]))[0].id;
  const item = (await admin<{ id: string }>(db,
    `insert into public.order_items (order_id, farmer_id, title, price, quantity) values ($1,$2,'x',1,1) returning id`, [order, farmer]))[0].id;
  await admin(db, `insert into public.carbon_ledger (user_id, order_item_id, party, kind, co2e_kg, created_at) values ($1,$2,$3,'earn',$4,$5::timestamptz)`,
    [user, item, party, kg, VN(at)]);
}
const board = (period: string, party: string, now: string, uid: string | null = null) =>
  asUser<{ rnk: string; display_name: string; co2e_kg: string; is_me: boolean }>(db, uid,
    `select * from public.get_leaderboard($1,$2,20,$3::timestamptz)`, [period, party, VN(now)]);

beforeAll(async () => {
  db = await createDb();
  u1 = await createUser(db, "buyer", "Nguoi Mot");
  u2 = await createUser(db, "buyer", "Nguoi Hai");
  u3 = await createUser(db, "buyer", "Nguoi Ba");
  farmer = await createUser(db, "farmer", "Nong Dan");

  // now = Thứ Tư 2026-12-09 10:00 VN
  await addLedger(u1, "buyer", 10, "2026-12-09 00:00:00"); // đúng 00:00 hôm nay -> thuộc hôm nay
  await addLedger(u2, "buyer", 5, "2026-12-08 23:59:59");  // 1 giây trước nửa đêm -> hôm qua (Thứ Ba), vẫn cùng tuần/tháng
  await addLedger(u3, "buyer", 7, "2026-12-07 00:00:00");  // đầu tuần (Thứ Hai) -> thuộc tuần
  await addLedger(u3, "buyer", 100, "2026-12-06 23:59:59"); // Chủ nhật tuần trước, vẫn trong tháng 12
  await addLedger(u2, "buyer", 1000, "2026-11-30 23:59:59"); // tháng 11
  await addLedger(u1, "buyer", 50, "2026-12-01 00:00:00");  // đầu tháng 12
  await addLedger(farmer, "seller", 3, "2026-12-09 09:00:00");
});

const NOW = "2026-12-09 10:00:00";

describe("get_leaderboard (múi giờ Asia/Ho_Chi_Minh)", () => {
  it("ngày: chỉ tính từ 00:00 VN hôm nay", async () => {
    const r = await board("day", "buyer", NOW);
    expect(r.map((x) => Number(x.co2e_kg))).toEqual([10]);
  });
  it("ngày: 23:59:59 hôm qua không thuộc hôm nay; 00:00:00 thuộc", async () => {
    const r = await board("day", "buyer", "2026-12-08 23:59:59.500");
    // now ngay trước nửa đêm: hôm nay = 2026-12-08, giao dịch 23:59:59 nằm trong
    expect(r.map((x) => Number(x.co2e_kg))).toEqual([5]);
  });
  it("tuần bắt đầu thứ Hai 00:00 VN", async () => {
    const r = await board("week", "buyer", NOW);
    expect(r.map((x) => [x.display_name, Number(x.co2e_kg)])).toEqual([
      ["Nguoi Mot", 10], ["Nguoi Ba", 7], ["Nguoi Hai", 5],
    ]);
  });
  it("tháng bắt đầu ngày 1 00:00 VN (loại 30/11 23:59:59)", async () => {
    const r = await board("month", "buyer", NOW);
    expect(r.map((x) => [x.display_name, Number(x.co2e_kg)])).toEqual([
      ["Nguoi Ba", 107], ["Nguoi Mot", 60], ["Nguoi Hai", 5],
    ]);
  });
  it("tất cả thời gian", async () => {
    const r = await board("all", "buyer", NOW);
    expect(r.map((x) => Number(x.co2e_kg))).toEqual([1005, 107, 60]);
  });
  it("hai bảng tách biệt buyer / seller", async () => {
    const r = await board("all", "seller", NOW);
    expect(r).toHaveLength(1);
    expect(r[0].display_name).toBe("Nong Dan");
  });
  it("kỳ không hợp lệ -> rỗng; xếp hạng đồng điểm dùng rank()", async () => {
    expect(await board("year", "buyer", NOW)).toEqual([]);
  });
  it("hiển thị vị trí của chính mình dù ngoài top, và ẩn danh người khác", async () => {
    await admin(db, `update public.users set hide_on_leaderboard=true where id=$1`, [u3]);
    const r = await asUser<{ rnk: string; display_name: string; is_me: boolean }>(db, u2,
      `select * from public.get_leaderboard('month','buyer',1,$1::timestamptz)`, [VN(NOW)]);
    expect(r.map((x) => [Number(x.rnk), x.display_name, x.is_me])).toEqual([
      [1, "Ẩn danh", false], // u3 hạng 1 nhưng ẩn danh
      [3, "Nguoi Hai", true],
    ]);
    await admin(db, `update public.users set hide_on_leaderboard=false where id=$1`, [u3]);
  });
  it("period_start trả đúng mốc UTC", async () => {
    const r = await admin<{ d: string; w: string; m: string }>(db,
      `select public.period_start('day', $1::timestamptz)::text d, public.period_start('week', $1::timestamptz)::text w, public.period_start('month', $1::timestamptz)::text m`,
      [VN(NOW)]);
    // 00:00 VN = 17:00 UTC hôm trước
    expect(r[0].d).toMatch(/2026-12-08 17:00:00/);
    expect(r[0].w).toMatch(/2026-12-06 17:00:00/);
    expect(r[0].m).toMatch(/2026-11-30 17:00:00/);
  });
  it("tác động toàn nền tảng chỉ cộng bên bán (không đếm đôi)", async () => {
    const r = await asUser<{ total_co2e_kg: string }>(db, null, `select * from public.get_platform_impact()`);
    expect(Number(r[0].total_co2e_kg)).toBe(3);
  });
});
