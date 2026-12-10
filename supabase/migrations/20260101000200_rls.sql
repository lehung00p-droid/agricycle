-- AgriCycle · Migration 2 · RLS cho MỌI bảng + storage
-- Nguyên tắc: ghi vào orders/order_items/carbon_ledger/reviews CHỈ qua RPC (security definer).

-- Hàm trợ giúp (security definer -> không đệ quy RLS giữa orders và order_items)
create or replace function public.is_order_buyer(p_order uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.orders o where o.id = p_order and o.buyer_id = auth.uid()); $$;

create or replace function public.is_order_farmer(p_order uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.order_items i where i.order_id = p_order and i.farmer_id = auth.uid()); $$;

-- ---------------------------------------------------------------------------
-- Bật RLS
-- ---------------------------------------------------------------------------
alter table public.users enable row level security;
alter table public.categories enable row level security;
alter table public.settings enable row level security;
alter table public.listings enable row level security;
alter table public.listing_images enable row level security;
alter table public.addresses enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_status_history enable row level security;
alter table public.carbon_ledger enable row level security;
alter table public.notifications enable row level security;
alter table public.reviews enable row level security;
alter table public.reports enable row level security;

-- ---------------------------------------------------------------------------
-- Quyền mức bảng (lớp phòng thủ thứ hai bên cạnh RLS)
-- ---------------------------------------------------------------------------
revoke all on public.users from anon;
revoke insert, update, delete on public.users from authenticated;
grant select on public.users to authenticated;
grant update (full_name, phone, avatar_url, hide_on_leaderboard) on public.users to authenticated;

grant select on public.public_profiles to anon, authenticated;

revoke insert, update, delete on public.orders, public.order_items, public.order_status_history,
  public.carbon_ledger, public.reviews from anon, authenticated;
revoke all on public.orders, public.order_items, public.order_status_history, public.carbon_ledger from anon;
revoke insert, delete on public.notifications from anon, authenticated;
revoke update on public.notifications from anon, authenticated;
grant update (read_at) on public.notifications to authenticated;
grant delete on public.notifications to authenticated;
revoke all on public.notifications, public.addresses, public.reports from anon;

-- ---------------------------------------------------------------------------
-- users
-- ---------------------------------------------------------------------------
drop policy if exists "users_select_own" on public.users;
create policy "users_select_own" on public.users for select to authenticated
  using (id = (select auth.uid()) or public.is_admin());

drop policy if exists "users_update_own" on public.users;
create policy "users_update_own" on public.users for update to authenticated
  using (id = (select auth.uid()) and not is_locked)
  with check (id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- categories / settings
-- ---------------------------------------------------------------------------
drop policy if exists "categories_select" on public.categories;
create policy "categories_select" on public.categories for select to anon, authenticated
  using (is_active or public.is_admin());

drop policy if exists "categories_admin_write" on public.categories;
create policy "categories_admin_write" on public.categories for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "settings_select" on public.settings;
create policy "settings_select" on public.settings for select to anon, authenticated
  using (is_public or public.is_admin());

drop policy if exists "settings_admin_write" on public.settings;
create policy "settings_admin_write" on public.settings for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- listings
-- ---------------------------------------------------------------------------
drop policy if exists "listings_select" on public.listings;
create policy "listings_select" on public.listings for select to anon, authenticated
  using (status = 'active' or farmer_id = (select auth.uid()) or public.is_admin());

drop policy if exists "listings_insert" on public.listings;
create policy "listings_insert" on public.listings for insert to authenticated
  with check (
    farmer_id = (select auth.uid())
    and public.my_role() in ('farmer', 'admin')
    and status in ('active', 'hidden')
  );

drop policy if exists "listings_update" on public.listings;
create policy "listings_update" on public.listings for update to authenticated
  using ((farmer_id = (select auth.uid()) and status <> 'blocked' and public.my_role() is not null) or public.is_admin())
  with check (
    (farmer_id = (select auth.uid()) and status in ('active', 'hidden', 'deleted'))
    or public.is_admin()
  );
-- Không có policy delete: dùng xóa mềm (status = 'deleted').

-- ---------------------------------------------------------------------------
-- listing_images
-- ---------------------------------------------------------------------------
drop policy if exists "listing_images_select" on public.listing_images;
create policy "listing_images_select" on public.listing_images for select to anon, authenticated
  using (exists (select 1 from public.listings l where l.id = listing_id));

drop policy if exists "listing_images_write" on public.listing_images;
create policy "listing_images_write" on public.listing_images for all to authenticated
  using (exists (select 1 from public.listings l where l.id = listing_id and (l.farmer_id = (select auth.uid()) or public.is_admin())))
  with check (exists (select 1 from public.listings l where l.id = listing_id and (l.farmer_id = (select auth.uid()) or public.is_admin())));

-- ---------------------------------------------------------------------------
-- addresses
-- ---------------------------------------------------------------------------
drop policy if exists "addresses_own" on public.addresses;
create policy "addresses_own" on public.addresses for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- orders / order_items / history: chỉ SELECT
-- ---------------------------------------------------------------------------
drop policy if exists "orders_select" on public.orders;
create policy "orders_select" on public.orders for select to authenticated
  using (buyer_id = (select auth.uid()) or public.is_order_farmer(id) or public.is_admin());

drop policy if exists "order_items_select" on public.order_items;
create policy "order_items_select" on public.order_items for select to authenticated
  using (farmer_id = (select auth.uid()) or public.is_order_buyer(order_id) or public.is_admin());

drop policy if exists "order_history_select" on public.order_status_history;
create policy "order_history_select" on public.order_status_history for select to authenticated
  using (exists (select 1 from public.order_items i where i.id = order_item_id));

-- ---------------------------------------------------------------------------
-- carbon_ledger / notifications / reviews / reports
-- ---------------------------------------------------------------------------
drop policy if exists "carbon_ledger_select" on public.carbon_ledger;
create policy "carbon_ledger_select" on public.carbon_ledger for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

drop policy if exists "notifications_select" on public.notifications;
create policy "notifications_select" on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "notifications_update" on public.notifications;
create policy "notifications_update" on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "notifications_delete" on public.notifications;
create policy "notifications_delete" on public.notifications for delete to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "reviews_select" on public.reviews;
create policy "reviews_select" on public.reviews for select to anon, authenticated
  using (true);

drop policy if exists "reports_insert" on public.reports;
create policy "reports_insert" on public.reports for insert to authenticated
  with check (reporter_id = (select auth.uid()) and status = 'open');

drop policy if exists "reports_select" on public.reports;
create policy "reports_select" on public.reports for select to authenticated
  using (reporter_id = (select auth.uid()) or public.is_admin());

drop policy if exists "reports_admin_update" on public.reports;
create policy "reports_admin_update" on public.reports for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Realtime cho thông báo (bỏ qua nếu publication chưa có)
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.notifications;
    exception when duplicate_object then null;
    end;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Storage: bucket listings (công khai đọc) và avatars. Giới hạn 5 MB, chỉ ảnh.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('listings', 'listings', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types,
      public = excluded.public;

-- Supabase hosted đã bật sẵn RLS và không cho role postgres ALTER bảng này.
do $$
begin
  if not (select relrowsecurity from pg_class where oid = 'storage.objects'::regclass) then
    alter table storage.objects enable row level security;
  end if;
end $$;

-- Đọc công khai ảnh trong 2 bucket
drop policy if exists "agri_public_read" on storage.objects;
create policy "agri_public_read" on storage.objects for select to anon, authenticated
  using (bucket_id in ('listings', 'avatars'));

-- Ghi/sửa/xóa chỉ trong thư mục mang uid của chính mình: {user_id}/...
drop policy if exists "agri_insert_own_folder" on storage.objects;
create policy "agri_insert_own_folder" on storage.objects for insert to authenticated
  with check (
    bucket_id in ('listings', 'avatars')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "agri_update_own_folder" on storage.objects;
create policy "agri_update_own_folder" on storage.objects for update to authenticated
  using (bucket_id in ('listings', 'avatars') and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id in ('listings', 'avatars') and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "agri_delete_own_folder" on storage.objects;
create policy "agri_delete_own_folder" on storage.objects for delete to authenticated
  using (bucket_id in ('listings', 'avatars') and (storage.foldername(name))[1] = (select auth.uid())::text);
