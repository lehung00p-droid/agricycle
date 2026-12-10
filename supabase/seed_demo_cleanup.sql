-- AgriCycle · Gỡ toàn bộ dữ liệu DEMO do seed_demo.sql tạo (chỉ các id bắt đầu bằng 'de...').
-- Không đụng tới người dùng/tin đăng/đơn thật. Chạy trong Supabase SQL Editor.

do $$
begin
  delete from public.reviews          where id::text like 'de400000-%';
  delete from public.carbon_ledger    where order_item_id::text like 'de300000-%';
  delete from public.order_status_history where order_item_id::text like 'de300000-%';
  delete from public.order_items      where id::text like 'de300000-%';
  delete from public.orders           where id::text like 'de200000-%';
  delete from public.notifications    where user_id::text like 'de000000-%';
  delete from public.listings         where id::text like 'de100000-%';
  if to_regclass('auth.identities') is not null then
    delete from auth.identities where user_id::text like 'de000000-%';
  end if;
  delete from auth.users where id::text like 'de000000-%'; -- public.users xóa theo (on delete cascade)
end $$;

select
  (select count(*) from auth.users where id::text like 'de000000-%') as demo_users_left,
  (select count(*) from public.listings where id::text like 'de100000-%') as demo_listings_left;
