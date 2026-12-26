-- AgriCycle · Mega-Batch C3 · Program 7 (Modules I & J) + Supabase Advisors Hardening
-- Strictly additive & backward compatible. Tested on PGlite, PG 16.16, and Supabase PG 17.

-- ===========================================================================
-- PART A — Supabase Advisors Security & Performance Hardening
-- ===========================================================================

-- 1. Fix security_definer_view (lint 0010) on public.public_profiles
create or replace function public.list_public_profiles()
returns table (id uuid, full_name text, avatar_url text, role text)
language sql
stable
security definer
set search_path = ''
as $$
  select
    u.id,
    case when u.deleted_at is null then u.full_name else 'Người dùng đã xóa' end as full_name,
    u.avatar_url,
    u.role
  from public.users u
  where not u.is_locked;
$$;
revoke all on function public.list_public_profiles() from public;
grant execute on function public.list_public_profiles() to anon, authenticated;

drop view if exists public.public_profiles;
create view public.public_profiles
with (security_invoker = true) as
  select id, full_name, avatar_url, role
  from public.list_public_profiles();
grant select on public.public_profiles to anon, authenticated;

-- 2. Revoke unnecessary EXECUTE on trigger-only SECURITY DEFINER functions (lints 0028/0029)
revoke all on function
  public.check_order_buyer(),
  public.erase_pickup_on_delete(),
  public.guard_fulfillment(),
  public.handle_new_user(),
  public.order_items_after_status(),
  public.queue_payment_intent(),
  public.reprice_cancelled_lines(),
  public.reserve_online_order(),
  public.listings_set_deleted_at(),
  public.order_items_before_update(),
  public.prevent_org_audit_mutation(),
  public.prevent_shipment_event_mutation(),
  public.prevent_custody_mutation()
from public, anon, authenticated;

-- 3. Fix auth_rls_initplan (lint 0003) on public.pickup_locations
drop policy if exists pickup_owner on public.pickup_locations;
create policy pickup_owner on public.pickup_locations for select to authenticated using (
  public.my_role() in ('farmer', 'admin') and exists (
    select 1 from public.listings l
    where l.id = listing_id
      and l.farmer_id = (select auth.uid())
      and l.status in ('active', 'hidden')
  )
);

-- 4. Fix multiple_permissive_policies (lint 0006) on categories, listing_images, settings
drop policy if exists "categories_admin_write" on public.categories;
create policy "categories_admin_insert" on public.categories for insert to authenticated
  with check (public.is_admin());
create policy "categories_admin_update" on public.categories for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "categories_admin_delete" on public.categories for delete to authenticated
  using (public.is_admin());

drop policy if exists "listing_images_write" on public.listing_images;
create policy "listing_images_insert" on public.listing_images for insert to authenticated
  with check (exists (select 1 from public.listings l where l.id = listing_id and (l.farmer_id = (select auth.uid()) or public.is_admin())));
create policy "listing_images_update" on public.listing_images for update to authenticated
  using (exists (select 1 from public.listings l where l.id = listing_id and (l.farmer_id = (select auth.uid()) or public.is_admin())))
  with check (exists (select 1 from public.listings l where l.id = listing_id and (l.farmer_id = (select auth.uid()) or public.is_admin())));
create policy "listing_images_delete" on public.listing_images for delete to authenticated
  using (exists (select 1 from public.listings l where l.id = listing_id and (l.farmer_id = (select auth.uid()) or public.is_admin())));

drop policy if exists "settings_admin_write" on public.settings;
create policy "settings_admin_insert" on public.settings for insert to authenticated
  with check (public.is_admin());
create policy "settings_admin_update" on public.settings for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "settings_admin_delete" on public.settings for delete to authenticated
  using (public.is_admin());

-- 5. Add missing covering FK indexes (lint 0001)
create index if not exists reports_listing_idx on public.reports (listing_id) where listing_id is not null;
create index if not exists reports_reported_user_idx on public.reports (reported_user_id) where reported_user_id is not null;
create index if not exists reports_reporter_idx on public.reports (reporter_id);
create index if not exists reviews_buyer_idx on public.reviews (buyer_id);

-- ===========================================================================
-- PART B — Enterprise Admin Control Center (Module I)
-- ===========================================================================
create table public.feature_flags (
  key text primary key check (key ~ '^[a-z0-9._-]+$' and char_length(key) between 3 and 80),
  enabled boolean not null default false,
  description text check (description is null or char_length(description) <= 300),
  updated_by uuid references public.users (id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.feature_flags (key, enabled, description) values
  ('ai.workspace_enabled', true, 'Enable AI Agricultural Intelligence workspace (/ai)'),
  ('carbon.esg_export_enabled', true, 'Enable Carbon ESG CSV/JSON exports (/api/carbon/export)'),
  ('openapi.v1_enabled', true, 'Enable public read-only Open API v1 (/api/v1/*)'),
  ('b2b.rfq_enabled', true, 'Enable B2B RFQ & multi-round negotiation workflow'),
  ('payments.payos_live_enabled', false, 'Gate live PayOS checkout (keep false until Sandbox 1E sign-off)')
on conflict (key) do nothing;

create table public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references public.users (id),
  action text not null check (char_length(trim(action)) between 2 and 100),
  target_type text check (target_type is null or char_length(target_type) <= 60),
  target_id text check (target_id is null or char_length(target_id) <= 120),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default clock_timestamp()
);
create index admin_audit_created_idx on public.admin_audit_logs (created_at desc);

create function public.prevent_admin_audit_mutation() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'AUDIT_LOG_IMMUTABLE';
end;
$$;
revoke all on function public.prevent_admin_audit_mutation() from public, anon, authenticated;
create trigger admin_audit_immutable before update or delete on public.admin_audit_logs
  for each row execute function public.prevent_admin_audit_mutation();

alter table public.feature_flags enable row level security;
alter table public.admin_audit_logs enable row level security;
revoke all on public.feature_flags, public.admin_audit_logs from public, anon, authenticated;
grant select on public.feature_flags to anon, authenticated;
grant select on public.admin_audit_logs to authenticated;

create policy feature_flags_read on public.feature_flags for select to anon, authenticated using (true);
create policy admin_audit_read on public.admin_audit_logs for select to authenticated using (public.is_admin());

create function public.admin_log_action(
  p_action text, p_target_type text default null, p_target_id text default null, p_details jsonb default '{}'::jsonb
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
begin
  if public.is_admin() is not true then raise exception 'FORBIDDEN'; end if;
  insert into public.admin_audit_logs (actor_id, action, target_type, target_id, details)
  values (v_uid, trim(p_action), p_target_type, p_target_id, coalesce(p_details, '{}'::jsonb))
  returning id into v_id;
  return v_id;
end;
$$;

create function public.admin_set_feature_flag(
  p_key text, p_enabled boolean, p_description text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if public.is_admin() is not true then raise exception 'FORBIDDEN'; end if;
  insert into public.feature_flags (key, enabled, description, updated_by, updated_at)
  values (trim(p_key), coalesce(p_enabled, false), p_description, v_uid, now())
  on conflict (key) do update set
    enabled = excluded.enabled,
    description = coalesce(excluded.description, feature_flags.description),
    updated_by = v_uid,
    updated_at = now();
  perform public.admin_log_action(
    'feature_flag.updated', 'feature_flag', trim(p_key),
    jsonb_build_object('enabled', coalesce(p_enabled, false))
  );
end;
$$;

revoke all on function public.admin_log_action(text, text, text, jsonb),
  public.admin_set_feature_flag(text, boolean, text) from public, anon;
grant execute on function public.admin_log_action(text, text, text, jsonb),
  public.admin_set_feature_flag(text, boolean, text) to authenticated;

-- ===========================================================================
-- PART C — Knowledge Center & Material Reuse Database (Module J)
-- ===========================================================================
create table public.knowledge_articles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 100),
  category_slug text check (category_slug is null or char_length(category_slug) <= 60),
  title_vi text not null check (char_length(trim(title_vi)) between 3 and 180),
  title_en text not null check (char_length(trim(title_en)) between 3 and 180),
  summary_vi text not null check (char_length(trim(summary_vi)) between 5 and 500),
  summary_en text not null check (char_length(trim(summary_en)) between 5 and 500),
  body_vi text not null check (char_length(trim(body_vi)) >= 20),
  body_en text not null check (char_length(trim(body_en)) >= 20),
  reuse_pathways text[] not null default '{}',
  source_citation text not null check (char_length(trim(source_citation)) between 5 and 400),
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index knowledge_category_idx on public.knowledge_articles (category_slug, published);
create trigger knowledge_articles_touch before update on public.knowledge_articles
  for each row execute function public.touch_updated_at();

alter table public.knowledge_articles enable row level security;
revoke all on public.knowledge_articles from public, anon, authenticated;
grant select on public.knowledge_articles to anon, authenticated;
grant insert, update, delete on public.knowledge_articles to authenticated;

create policy knowledge_read on public.knowledge_articles for select to anon, authenticated
  using (published = true or public.is_admin());
create policy knowledge_admin_insert on public.knowledge_articles for insert to authenticated
  with check (public.is_admin());
create policy knowledge_admin_update on public.knowledge_articles for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy knowledge_admin_delete on public.knowledge_articles for delete to authenticated
  using (public.is_admin());

insert into public.knowledge_articles (
  slug, category_slug, title_vi, title_en, summary_vi, summary_en,
  body_vi, body_en, reuse_pathways, source_citation
) values
(
  'rom-ra-nam-sinh-khoi', 'rom-ra',
  'Tái sử dụng rơm rạ: trồng nấm, ép kiện sinh khối và phủ đất',
  'Rice Straw Reuse: Mushrooms, Biomass Baling, and Mulching',
  'Thay vì đốt đồng gây phát thải PM2.5 và CO₂, rơm rạ khô có thể chuyển hóa thành giá thể trồng nấm, thức ăn gia súc hoặc viên nén sinh khối.',
  'Instead of open-field burning that releases PM2.5 and CO₂, dry rice straw can be valorized into mushroom substrate, fodder, or biomass pellets.',
  'Thu gom rơm rạ trong 24–48 giờ sau gặt giúp giữ độ ẩm dưới 15–18% để tránh nấm mốc. Đóng kiện tròn hoặc vuông giúp giảm chi phí vận chuyển đường dài. Khi giao dịch B2B, nên ghi rõ độ ẩm, tỷ lệ tạp chất và quy cách kiện (kg/kiện). Các hướng tái sử dụng phổ biến gồm: trồng nấm rơm, ủ phân hữu cơ từ bã nấm, lót chuồng gia súc và ép viên nén năng lượng cho lò hơi công nghiệp.',
  'Collecting rice straw within 24–48 hours post-harvest helps keep moisture under 15–18% and limits molding. Baling reduces long-haul transport cost. For B2B trades, state moisture percentage, impurity notes, and bale weight clearly. Common circular pathways include mushroom cultivation, spent-substrate composting, livestock bedding, and industrial boiler biomass pellets.',
  array['Trồng nấm rơm / Mushroom substrate', 'Viên nén sinh khối / Biomass pellets', 'Phủ đất giữ ẩm / Mulching'],
  'IRRI — Sustainable Rice Straw Management guidelines (reference synthesis).'
),
(
  'vo-trau-nhien-lieu-biochar', 'tran',
  'Vỏ trấu làm nhiên liệu sinh khối, than sinh học (Biochar) và độn chuồng',
  'Rice Husk for Biomass Energy, Biochar, and Animal Bedding',
  'Vỏ trấu từ nhà máy xay xát có độ ẩm thấp, ổn định quanh năm và dễ chuẩn hóa theo tấn cho lò hơi, sản xuất biochar hoặc vật liệu xây dựng.',
  'Mill-sourced rice husk has low moisture, year-round supply, and standardizes cleanly by tonne for boilers, biochar, and composite materials.',
  'Nhiệt trị của vỏ trấu khô thường cao hơn rơm rời nhờ mật độ và độ ẩm ổn định. Cần bảo quản trong kho khô, tránh hút ẩm từ nền đất. Tro trấu giàu silica còn có thể thu hồi sau đốt để cải tạo đất hoặc làm phụ gia vật liệu. Người mua công nghiệp thường yêu cầu thông số độ ẩm tối đa, tỷ lệ bụi và khả năng cấp hàng định kỳ theo tháng.',
  'Dry rice husk offers consistent moisture and bulk density suitable for industrial heat recovery. Store on raised dry floors to prevent ground-moisture uptake. Silica-rich husk ash can be reclaimed after combustion for soil amendment or building additives. Industrial buyers typically specify max moisture, dust tolerance, and monthly supply continuity.',
  array['Lò hơi sinh khối / Boiler fuel', 'Biochar cải tạo đất / Soil biochar', 'Độn chuồng sinh học / Bedding'],
  'FAO — Bioenergy and agricultural residue reference overview.'
),
(
  'vo-ba-ca-phe-phan-huu-co', 'vo-ca-phe',
  'Ủ phân hữu cơ và sấy nhiên liệu từ vỏ, bã cà phê Tây Nguyên',
  'Composting and Solid Fuel Recovery from Coffee Husks & Grounds',
  'Vỏ và bã cà phê giàu chất hữu cơ và đạm — nếu xử lý hiếu khí đúng cách sẽ tạo phân bón hữu cơ chất lượng cao cho cây trồng lâu năm.',
  'Coffee husks and spent grounds are rich in organic matter and nitrogen; aerobic composting turns them into valuable soil amendments for perennial crops.',
  'Do độ ẩm vỏ cà phê tươi khá cao, cần tách nước sơ bộ hoặc phơi sân/nhà màng trước khi vận chuyển xa. Khi ủ phân hữu cơ, phối trộn với vôi nông nghiệp và chế phẩm vi sinh (Trichoderma) theo lớp giúp rút ngắn thời gian ủ và kiểm soát mùi. Với hướng ép viên nén năng lượng, cần giảm ẩm xuống dưới 12–14% để đạt hiệu suất cháy tốt.',
  'Fresh coffee husk carries high moisture; dewater or solar-dry before long-distance hauling. During composting, layer with agricultural lime and microbial inoculants (e.g., Trichoderma) to stabilize odor and speed humification. For pellet fuel applications, reduce moisture below 12–14% for clean combustion efficiency.',
  array['Phân hữu cơ vi sinh / Organic compost', 'Viên nén sinh khối / Biomass pellets', 'Cải tạo đất / Soil conditioning'],
  'WASI / Vietnam coffee-sector byproduct reuse literature (reference synthesis).'
),
(
  'phan-chuong-u-hoai-biogas', 'phan-chuong',
  'Quản lý phân chuồng an toàn: hầm biogas và ủ hiếu khí có kiểm soát',
  'Safe Livestock Manure Valorization: Biogas and Controlled Composting',
  'Ủ hoai mục đúng nhiệt độ hoặc đưa vào hệ thống biogas giúp giảm phát thải khí mê-tan (CH₄) và hạn chế ô nhiễm nguồn nước.',
  'Controlled thermophilic composting or anaerobic biogas capture helps reduce fugitive methane (CH₄) emissions and protect local waterways.',
  'Không nên bón trực tiếp phân tươi chưa qua xử lý để tránh mầm bệnh và hạt cỏ dại. Trong quy trình ủ hiếu khí, duy trì nhiệt độ đống ủ 55–65°C trong nhiều ngày kết hợp đảo trộn định kỳ giúp tiêu diệt tác nhân gây hại. Khi đăng bán trên AgriCycle, người bán nên ghi rõ loại vật nuôi, thời gian ủ, độ ẩm và quy cách đóng bao.',
  'Avoid applying untreated raw manure directly due to pathogen and weed-seed risks. Controlled aerobic composting reaching 55–65°C with periodic turning helps sanitize the output. When listing on AgriCycle, sellers should state animal source, curing duration, moisture, and bag weight.',
  array['Phân hữu cơ vi sinh / Cured organic fertilizer', 'Khí sinh học / Biogas', 'Cải tạo đất nông nghiệp / Soil restoration'],
  'IPCC 2006/2019 Guidelines — Manure management baseline concepts (reference).'
)
on conflict (slug) do nothing;
