import { describe, it, expect, beforeAll } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { createDb, asUser, admin, createUser, expectError, ADDRESS } from "./harness";

let db: PGlite;
let farmerA: string, farmerB: string, buyer1: string, buyer2: string, adminId: string;
let l1: string, l2: string, order1: string;

beforeAll(async () => {
  db = await createDb();
  farmerA = await createUser(db, "farmer", "Farmer A");
  farmerB = await createUser(db, "farmer", "Farmer B");
  buyer1 = await createUser(db, "buyer", "Buyer One");
  buyer2 = await createUser(db, "buyer", "Buyer Two");
  adminId = await createUser(db, "buyer", "Admin");
  await admin(db, `update public.users set role='admin' where id=$1`, [adminId]);
  l1 = (await admin<{ id: string }>(db, `insert into public.listings (farmer_id, title, price, unit, stock) values ($1,'Tin A',1000,'kg',50) returning id`, [farmerA]))[0].id;
  l2 = (await admin<{ id: string }>(db, `insert into public.listings (farmer_id, title, price, unit, stock) values ($1,'Tin B',1000,'kg',50) returning id`, [farmerB]))[0].id;
  order1 = (await asUser<{ place_order: string }>(db, buyer1,
    `select public.place_order($1::jsonb,$2::jsonb)`,
    [JSON.stringify([{ listing_id: l1, quantity: 1 }]), JSON.stringify(ADDRESS)]))[0].place_order;
});

describe("users", () => {
  it("handle_new_user: mặc định buyer, không cho tự đặt admin", async () => {
    const r = await admin<{ id: string }>(db,
      `insert into auth.users (email, raw_user_meta_data) values ('x@t.local', '{"role":"admin"}') returning id`);
    const u = await admin<{ role: string }>(db, `select role from public.users where id=$1`, [r[0].id]);
    expect(u[0].role).toBe("buyer");
  });
  it("A không đọc được hồ sơ của B; anon không đọc được users", async () => {
    const rows = await asUser(db, buyer1, `select id from public.users`);
    expect(rows).toHaveLength(1);
    await expectError(asUser(db, null, `select id from public.users`), /permission denied/);
  });
  it("không tự nâng quyền / mở khóa / sửa hồ sơ người khác", async () => {
    await expectError(asUser(db, buyer1, `update public.users set role='admin' where id=$1`, [buyer1]), /permission denied/);
    await expectError(asUser(db, buyer1, `update public.users set is_locked=false where id=$1`, [buyer1]), /permission denied/);
    const r = await asUser(db, buyer1, `update public.users set full_name='Hacked' where id=$1 returning id`, [buyer2]);
    expect(r).toHaveLength(0);
    const ok = await asUser(db, buyer1, `update public.users set full_name='Tên mới' where id=$1 returning id`, [buyer1]);
    expect(ok).toHaveLength(1);
  });
  it("public_profiles không lộ SĐT", async () => {
    const cols = await asUser<{ column_name: string }>(db, null,
      `select column_name from information_schema.columns where table_name='public_profiles'`);
    expect(cols.map((c) => c.column_name)).not.toContain("phone");
  });
});

describe("orders / order_items", () => {
  it("buyer chỉ đọc đơn của mình", async () => {
    expect(await asUser(db, buyer1, `select id from public.orders`)).toHaveLength(1);
    expect(await asUser(db, buyer2, `select id from public.orders`)).toHaveLength(0);
    expect(await asUser(db, buyer2, `select id from public.order_items`)).toHaveLength(0);
    expect(await asUser(db, buyer2, `select id from public.order_status_history`)).toHaveLength(0);
    await expectError(asUser(db, null, `select id from public.orders`), /permission denied/);
  });
  it("farmer chỉ thấy item/đơn của mình", async () => {
    expect(await asUser(db, farmerA, `select id from public.order_items`)).toHaveLength(1);
    expect(await asUser(db, farmerA, `select id from public.orders`)).toHaveLength(1);
    expect(await asUser(db, farmerB, `select id from public.order_items`)).toHaveLength(0);
    expect(await asUser(db, farmerB, `select id from public.orders`)).toHaveLength(0);
  });
  it("admin thấy tất cả", async () => {
    expect(await asUser(db, adminId, `select id from public.orders`)).toHaveLength(1);
  });
  it("người ngoài cuộc không đổi được trạng thái item của người khác (IDOR)", async () => {
    const [it] = await admin<{ id: string }>(db, `select id from public.order_items limit 1`);
    await expectError(asUser(db, buyer2, `select public.update_order_item_status($1,'cancelled')`, [it.id]), /NOT_FOUND/);
    await expectError(asUser(db, farmerB, `select public.update_order_item_status($1,'confirmed')`, [it.id]), /NOT_FOUND/);
    await expectError(asUser(db, buyer2, `select public.cancel_order($1)`, [order1]), /NOT_FOUND/);
  });
  it("service_role-only: client không gọi được mark_order_paid", async () => {
    await expectError(asUser(db, buyer1, `select public.mark_order_paid($1,'x')`, [order1]), /permission denied/);
  });
});

describe("listings", () => {
  it("public chỉ thấy tin active; chủ thấy cả tin ẩn", async () => {
    await admin(db, `insert into public.listings (farmer_id, title, price, unit, stock, status) values ($1,'Tin ẩn',1000,'kg',1,'hidden')`, [farmerA]);
    const anon = await asUser<{ title: string }>(db, null, `select title from public.listings`);
    expect(anon.map((r) => r.title)).not.toContain("Tin ẩn");
    const own = await asUser<{ title: string }>(db, farmerA, `select title from public.listings`);
    expect(own.map((r) => r.title)).toContain("Tin ẩn");
    const other = await asUser<{ title: string }>(db, farmerB, `select title from public.listings`);
    expect(other.map((r) => r.title)).not.toContain("Tin ẩn");
  });
  it("farmer không sửa/xóa tin của farmer khác; buyer không đăng tin", async () => {
    expect(await asUser(db, farmerB, `update public.listings set price=1 where id=$1 returning id`, [l1])).toHaveLength(0);
    expect(await asUser(db, farmerB, `delete from public.listings where id=$1 returning id`, [l1])).toHaveLength(0);
    await expectError(
      asUser(db, buyer1, `insert into public.listings (farmer_id,title,price,unit,stock) values ($1,'Lậu',1000,'kg',1)`, [buyer1]),
      /row-level security/);
    await expectError(
      asUser(db, farmerA, `insert into public.listings (farmer_id,title,price,unit,stock) values ($1,'Giả mạo',1000,'kg',1)`, [farmerB]),
      /row-level security/);
  });
  it("farmer không tự bỏ chặn tin bị admin blocked", async () => {
    await admin(db, `update public.listings set status='blocked' where id=$1`, [l2]);
    expect(await asUser(db, farmerB, `update public.listings set status='active' where id=$1 returning id`, [l2])).toHaveLength(0);
    await admin(db, `update public.listings set status='active' where id=$1`, [l2]);
  });
  it("farmer không tự đặt status = blocked, nhưng xóa mềm được", async () => {
    await expectError(asUser(db, farmerA, `update public.listings set status='blocked' where id=$1`, [l1]), /row-level security/);
    const r = await asUser(db, farmerA, `update public.listings set status='hidden' where id=$1 returning id`, [l1]);
    expect(r).toHaveLength(1);
    await asUser(db, farmerA, `update public.listings set status='active' where id=$1`, [l1]);
  });
  it("tìm kiếm không dấu tiếng Việt", async () => {
    await admin(db, `insert into public.listings (farmer_id, title, price, unit, stock) values ($1,'Bã cà phê Đắk Lắk',1000,'kg',1)`, [farmerA]);
    const r = await asUser<{ title: string }>(db, null, `select title from public.listings where search_text like '%ba ca phe dak lak%'`);
    expect(r).toHaveLength(1);
  });
});

describe("bảng riêng tư", () => {
  it("địa chỉ, thông báo, sổ carbon chỉ chủ sở hữu thấy", async () => {
    await asUser(db, buyer1, `insert into public.addresses (user_id, full_name, phone, address_line) values ($1,'A','0912345678','abc xyz')`, [buyer1]);
    expect(await asUser(db, buyer2, `select id from public.addresses`)).toHaveLength(0);
    await expectError(
      asUser(db, buyer2, `insert into public.addresses (user_id, full_name, phone, address_line) values ($1,'A','0912345678','abc xyz')`, [buyer1]),
      /row-level security/);
    // thông báo: buyer1 chưa có, farmerA có (đơn mới)
    expect((await asUser(db, farmerA, `select id from public.notifications`)).length).toBeGreaterThan(0);
    expect(await asUser(db, buyer2, `select id from public.notifications`)).toHaveLength(0);
    await expectError(asUser(db, buyer1, `insert into public.notifications (user_id,type,title) values ($1,'x','y')`, [buyer1]), /permission denied/);
    await expectError(asUser(db, buyer1, `insert into public.carbon_ledger (user_id,order_item_id,party,co2e_kg) select $1,id,'buyer',999 from public.order_items limit 1`, [buyer1]), /permission denied/);
    await expectError(asUser(db, buyer1, `insert into public.reviews (order_item_id,farmer_id,buyer_id,rating) select id,farmer_id,$1,5 from public.order_items limit 1`, [buyer1]), /permission denied/);
  });
  it("báo cáo: chỉ người báo và admin đọc; chỉ admin sửa", async () => {
    await asUser(db, buyer1, `insert into public.reports (reporter_id, listing_id, reason) values ($1,$2,'Lừa đảo')`, [buyer1, l1]);
    expect(await asUser(db, buyer2, `select id from public.reports`)).toHaveLength(0);
    expect(await asUser(db, adminId, `select id from public.reports`)).toHaveLength(1);
    expect(await asUser(db, buyer1, `update public.reports set status='resolved' returning id`)).toHaveLength(0);
    expect(await asUser(db, adminId, `update public.reports set status='resolved' returning id`)).toHaveLength(1);
  });
  it("categories/settings: chỉ admin ghi; settings riêng tư ẩn với người thường", async () => {
    await expectError(asUser(db, farmerA, `insert into public.categories (slug,name) values ('hack','Hack')`), /row-level security/);
    await asUser(db, adminId, `insert into public.categories (slug,name,co2e_factor_kg_per_kg) values ('moi','Mới',0.1)`);
    const keys = (await asUser<{ key: string }>(db, buyer1, `select key from public.settings`)).map((r) => r.key);
    expect(keys).toContain("shipping.flat_fee");
    expect(keys).not.toContain("fraud.max_orders_per_pair_per_day");
    expect(await asUser(db, buyer1, `update public.settings set value='0' where key='shipping.flat_fee' returning key`)).toHaveLength(0);
  });
  it("khóa người dùng chỉ admin, tin của họ bị chặn", async () => {
    await expectError(asUser(db, buyer1, `select public.admin_set_user_locked($1,true)`, [farmerB]), /FORBIDDEN/);
    await asUser(db, adminId, `select public.admin_set_user_locked($1,true)`, [farmerB]);
    expect((await admin<{ status: string }>(db, `select status from public.listings where id=$1`, [l2]))[0].status).toBe("blocked");
    await asUser(db, adminId, `select public.admin_set_user_locked($1,false)`, [farmerB]);
  });
  it("storage: chỉ ghi vào thư mục có uid của mình", async () => {
    await asUser(db, farmerA, `insert into storage.objects (bucket_id, name, owner) values ('listings', $1 || '/a.jpg', $1::uuid)`, [farmerA]);
    await expectError(
      asUser(db, farmerA, `insert into storage.objects (bucket_id, name, owner) values ('listings', $1 || '/b.jpg', $2::uuid)`, [farmerB, farmerA]),
      /row-level security/);
    await expectError(asUser(db, null, `insert into storage.objects (bucket_id, name) values ('listings','x/y.jpg')`), /row-level security|permission denied/);
  });
  it("mọi bảng public đều bật RLS", async () => {
    const r = await admin<{ relname: string }>(db,
      `select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace
       where n.nspname='public' and c.relkind='r' and not c.relrowsecurity`);
    expect(r).toEqual([]);
  });
});

