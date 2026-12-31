-- Phase 1 — Data Standardization, Security & Legal Compliance (Additive & Idempotent)
-- Covers:
--   1.1 BUG-002: buyer_demands visibility + split RLS (anon never calls is_org_member) + consistent /ai RPC
--   1.2 BUG-003: Official 34-province catalog (NQ-202-2025-QH15), aliases, non-destructive backfill, manual confirm
--   1.3 BUG-004: Standardized units ('cuộn', 'm³'), lot weight override, conversion source/precision metadata
--   1.5/1.6 BUG-006: Versioned policy_consents, privacy_requests workflow (SLA 2d/15d), anonymize_my_account sync
--   1.7 Safe additive migration; does NOT modify any historical migrations or delete original data.

-- ============================================================================
-- 1.1 BUYER DEMANDS VISIBILITY, EXPIRY & CONSISTENT RLS (fixes BUG-002)
-- ============================================================================
alter table public.buyer_demands
  add column if not exists visibility text not null default 'public';

alter table public.buyer_demands drop constraint if exists buyer_demands_visibility_check;
alter table public.buyer_demands
  add constraint buyer_demands_visibility_check
  check (visibility in ('public', 'org_only', 'private'));

create index if not exists buyer_demands_public_open_idx
  on public.buyer_demands (status, visibility, needed_by, created_at desc);

-- Split demands_select so anonymous requests NEVER evaluate is_org_member() (which lacks anon EXECUTE).
drop policy if exists demands_select on public.buyer_demands;
drop policy if exists demands_select_public on public.buyer_demands;
drop policy if exists demands_select_member on public.buyer_demands;

create policy demands_select_public on public.buyer_demands
  for select to anon, authenticated
  using (
    status = 'open'
    and visibility = 'public'
    and (needed_by is null or needed_by >= (now() at time zone 'Asia/Ho_Chi_Minh')::date)
  );

create policy demands_select_member on public.buyer_demands
  for select to authenticated
  using (
    buyer_id = (select auth.uid())
    or (buyer_org_id is not null and public.is_org_member(buyer_org_id))
    or public.is_admin()
  );

-- Keep demands_insert constrained so callers cannot forge org_only visibility without org membership
drop policy if exists demands_insert on public.buyer_demands;
create policy demands_insert on public.buyer_demands
  for insert to authenticated
  with check (
    (select public.my_role()) is not null
    and buyer_id = (select auth.uid())
    and (buyer_org_id is null or public.has_org_role(buyer_org_id, array['owner', 'admin', 'procurement_manager']))
    and (visibility <> 'org_only' or buyer_org_id is not null)
  );

-- ============================================================================
-- 1.2 OFFICIAL 34-PROVINCE CATALOG (NQ-202-2025-QH15) & ALIASES (fixes BUG-003)
-- ============================================================================
create table if not exists public.admin_regions (
  code text primary key,
  name text not null,
  unit_type text not null check (unit_type in ('city', 'province')),
  catalog_version text not null default 'NQ-202-2025-QH15',
  lat double precision not null check (lat between 8 and 23.5),
  lng double precision not null check (lng between 102 and 117)
);

create table if not exists public.admin_region_aliases (
  alias_norm text primary key,
  alias_label text not null,
  target_code text not null references public.admin_regions (code) on delete cascade,
  is_former_province boolean not null default false,
  effective_from date not null default date '2025-07-01'
);

alter table public.admin_regions enable row level security;
alter table public.admin_region_aliases enable row level security;

revoke all on public.admin_regions, public.admin_region_aliases from public, anon, authenticated;
grant select on public.admin_regions, public.admin_region_aliases to anon, authenticated;

drop policy if exists admin_regions_read on public.admin_regions;
create policy admin_regions_read on public.admin_regions for select to anon, authenticated using (true);

drop policy if exists admin_region_aliases_read on public.admin_region_aliases;
create policy admin_region_aliases_read on public.admin_region_aliases for select to anon, authenticated using (true);

-- Seed 34 official provincial-level units (6 centrally governed cities + 28 provinces)
insert into public.admin_regions (code, name, unit_type, catalog_version, lat, lng) values
  ('HN',  'TP. Hà Nội',        'city',     'NQ-202-2025-QH15', 21.0285, 105.8542),
  ('HCM', 'TP. Hồ Chí Minh',   'city',     'NQ-202-2025-QH15', 10.7769, 106.7009),
  ('HP',  'TP. Hải Phòng',     'city',     'NQ-202-2025-QH15', 20.8449, 106.6881),
  ('HUE', 'TP. Huế',           'city',     'NQ-202-2025-QH15', 16.4637, 107.5909),
  ('DN',  'TP. Đà Nẵng',       'city',     'NQ-202-2025-QH15', 16.0544, 108.2022),
  ('CT',  'TP. Cần Thơ',       'city',     'NQ-202-2025-QH15', 10.0452, 105.7469),
  ('AG',  'An Giang',          'province', 'NQ-202-2025-QH15', 10.5216, 105.1259),
  ('BN',  'Bắc Ninh',          'province', 'NQ-202-2025-QH15', 21.1861, 106.0763),
  ('CM',  'Cà Mau',            'province', 'NQ-202-2025-QH15',  9.1769, 105.1524),
  ('CB',  'Cao Bằng',          'province', 'NQ-202-2025-QH15', 22.6657, 106.2579),
  ('DL',  'Đắk Lắk',           'province', 'NQ-202-2025-QH15', 12.6667, 108.0500),
  ('DB',  'Điện Biên',         'province', 'NQ-202-2025-QH15', 21.3860, 103.0230),
  ('DNA', 'Đồng Nai',          'province', 'NQ-202-2025-QH15', 10.9574, 106.8427),
  ('DT',  'Đồng Tháp',         'province', 'NQ-202-2025-QH15', 10.4602, 105.6320),
  ('GL',  'Gia Lai',           'province', 'NQ-202-2025-QH15', 13.9833, 108.0000),
  ('HT',  'Hà Tĩnh',           'province', 'NQ-202-2025-QH15', 18.3428, 105.9057),
  ('HY',  'Hưng Yên',          'province', 'NQ-202-2025-QH15', 20.6464, 106.0511),
  ('KH',  'Khánh Hòa',         'province', 'NQ-202-2025-QH15', 12.2388, 109.1967),
  ('LCH', 'Lai Châu',          'province', 'NQ-202-2025-QH15', 22.3964, 103.4582),
  ('LD',  'Lâm Đồng',          'province', 'NQ-202-2025-QH15', 11.9404, 108.4583),
  ('LS',  'Lạng Sơn',          'province', 'NQ-202-2025-QH15', 21.8537, 106.7615),
  ('LC',  'Lào Cai',           'province', 'NQ-202-2025-QH15', 22.4856, 103.9707),
  ('NA',  'Nghệ An',           'province', 'NQ-202-2025-QH15', 18.6796, 105.6813),
  ('NB',  'Ninh Bình',         'province', 'NQ-202-2025-QH15', 20.2506, 105.9745),
  ('PT',  'Phú Thọ',           'province', 'NQ-202-2025-QH15', 21.3228, 105.4020),
  ('QNG', 'Quảng Ngãi',        'province', 'NQ-202-2025-QH15', 15.1214, 108.8044),
  ('QN',  'Quảng Ninh',        'province', 'NQ-202-2025-QH15', 20.9505, 107.0734),
  ('QT',  'Quảng Trị',         'province', 'NQ-202-2025-QH15', 16.8163, 107.1003),
  ('SL',  'Sơn La',            'province', 'NQ-202-2025-QH15', 21.3256, 103.9188),
  ('TN',  'Tây Ninh',          'province', 'NQ-202-2025-QH15', 11.3100, 106.0983),
  ('TNG', 'Thái Nguyên',       'province', 'NQ-202-2025-QH15', 21.5942, 105.8482),
  ('TH',  'Thanh Hóa',         'province', 'NQ-202-2025-QH15', 19.8067, 105.7852),
  ('TQ',  'Tuyên Quang',       'province', 'NQ-202-2025-QH15', 21.8233, 105.2180),
  ('VL',  'Vĩnh Long',         'province', 'NQ-202-2025-QH15', 10.2537, 105.9722)
on conflict (code) do update set
  name = excluded.name,
  unit_type = excluded.unit_type,
  catalog_version = excluded.catalog_version,
  lat = excluded.lat,
  lng = excluded.lng;

-- Canonical unaccented aliases for all 34 official units
insert into public.admin_region_aliases (alias_norm, alias_label, target_code, is_former_province) values
  ('ha noi', 'TP. Hà Nội', 'HN', false),
  ('ho chi minh', 'TP. Hồ Chí Minh', 'HCM', false),
  ('hcm', 'TP. Hồ Chí Minh', 'HCM', false),
  ('sai gon', 'TP. Hồ Chí Minh', 'HCM', false),
  ('binh duong', 'Bình Dương', 'HCM', true),
  ('ba ria vung tau', 'Bà Rịa - Vũng Tàu', 'HCM', true),
  ('ba ria - vung tau', 'Bà Rịa - Vũng Tàu', 'HCM', true),
  ('hai phong', 'TP. Hải Phòng', 'HP', false),
  ('hai duong', 'Hải Dương', 'HP', true),
  ('hue', 'TP. Huế', 'HUE', false),
  ('thua thien hue', 'Thừa Thiên Huế', 'HUE', true),
  ('thua thien - hue', 'Thừa Thiên - Huế', 'HUE', true),
  ('da nang', 'TP. Đà Nẵng', 'DN', false),
  ('quang nam', 'Quảng Nam', 'DN', true),
  ('can tho', 'TP. Cần Thơ', 'CT', false),
  ('soc trang', 'Sóc Trăng', 'CT', true),
  ('hau giang', 'Hậu Giang', 'CT', true),
  ('an giang', 'An Giang', 'AG', false),
  ('kien giang', 'Kiên Giang', 'AG', true),
  ('bac ninh', 'Bắc Ninh', 'BN', false),
  ('bac giang', 'Bắc Giang', 'BN', true),
  ('ca mau', 'Cà Mau', 'CM', false),
  ('bac lieu', 'Bạc Liêu', 'CM', true),
  ('cao bang', 'Cao Bằng', 'CB', false),
  ('dak lak', 'Đắk Lắk', 'DL', false),
  ('dac lac', 'Đắk Lắk', 'DL', false),
  ('phu yen', 'Phú Yên', 'DL', true),
  ('dien bien', 'Điện Biên', 'DB', false),
  ('dong nai', 'Đồng Nai', 'DNA', false),
  ('binh phuoc', 'Bình Phước', 'DNA', true),
  ('dong thap', 'Đồng Tháp', 'DT', false),
  ('tien giang', 'Tiền Giang', 'DT', true),
  ('gia lai', 'Gia Lai', 'GL', false),
  ('binh dinh', 'Bình Định', 'GL', true),
  ('ha tinh', 'Hà Tĩnh', 'HT', false),
  ('hung yen', 'Hưng Yên', 'HY', false),
  ('thai binh', 'Thái Bình', 'HY', true),
  ('khanh hoa', 'Khánh Hòa', 'KH', false),
  ('ninh thuan', 'Ninh Thuận', 'KH', true),
  ('lai chau', 'Lai Châu', 'LCH', false),
  ('lam dong', 'Lâm Đồng', 'LD', false),
  ('dak nong', 'Đắk Nông', 'LD', true),
  ('binh thuan', 'Bình Thuận', 'LD', true),
  ('lang son', 'Lạng Sơn', 'LS', false),
  ('lao cai', 'Lào Cai', 'LC', false),
  ('yen bai', 'Yên Bái', 'LC', true),
  ('nghe an', 'Nghệ An', 'NA', false),
  ('ninh binh', 'Ninh Bình', 'NB', false),
  ('ha nam', 'Hà Nam', 'NB', true),
  ('nam dinh', 'Nam Định', 'NB', true),
  ('phu tho', 'Phú Thọ', 'PT', false),
  ('vinh phuc', 'Vĩnh Phúc', 'PT', true),
  ('hoa binh', 'Hòa Bình', 'PT', true),
  ('quang ngai', 'Quảng Ngãi', 'QNG', false),
  ('kon tum', 'Kon Tum', 'QNG', true),
  ('quang ninh', 'Quảng Ninh', 'QN', false),
  ('quang tri', 'Quảng Trị', 'QT', false),
  ('quang binh', 'Quảng Bình', 'QT', true),
  ('son la', 'Sơn La', 'SL', false),
  ('tay ninh', 'Tây Ninh', 'TN', false),
  ('long an', 'Long An', 'TN', true),
  ('thai nguyen', 'Thái Nguyên', 'TNG', false),
  ('bac kan', 'Bắc Kạn', 'TNG', true),
  ('thanh hoa', 'Thanh Hóa', 'TH', false),
  ('tuyen quang', 'Tuyên Quang', 'TQ', false),
  ('ha giang', 'Hà Giang', 'TQ', true),
  ('vinh long', 'Vĩnh Long', 'VL', false),
  ('ben tre', 'Bến Tre', 'VL', true),
  ('tra vinh', 'Trà Vinh', 'VL', true)
on conflict (alias_norm) do update set
  alias_label = excluded.alias_label,
  target_code = excluded.target_code,
  is_former_province = excluded.is_former_province;

-- Normalize & resolve region strings without guessing ambiguous macro-regions like "Tây Nguyên"
create or replace function public.resolve_vietnam_region(p_raw text)
returns table (province_code text, canonical_name text, resolution_status text)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_norm text;
  v_clean text;
  v_code text;
  v_name text;
  v_former boolean;
  v_part text;
begin
  if p_raw is null or btrim(p_raw) = '' then
    return query select null::text, null::text, 'unmapped'::text;
    return;
  end if;

  v_norm := regexp_replace(
    lower(public.f_unaccent(replace(replace(btrim(p_raw), 'đ', 'd'), 'Đ', 'd'))),
    '\s+', ' ', 'g'
  );
  v_clean := btrim(regexp_replace(v_norm, '^(thanh pho|tp\.?|tinh)\s+', '', 'i'));
  v_clean := btrim(regexp_replace(v_clean, '\s+(province|city)$', '', 'i'));

  -- Never force ambiguous macro-regions into a single province
  if v_clean in (
    'tay nguyen', 'mien tay', 'dong bang song cuu long', 'dbscl', 'mekong', 'mekong delta',
    'mien bac', 'mien trung', 'mien nam', 'dong nam bo', 'bac bo', 'trung bo', 'nam bo',
    'tay bac', 'dong bac', 'bac trung bo', 'nam trung bo', 'viet nam', 'vietnam'
  ) then
    return query select null::text, null::text, 'ambiguous'::text;
    return;
  end if;

  -- Direct alias match
  select a.target_code, r.name, a.is_former_province
    into v_code, v_name, v_former
  from public.admin_region_aliases a
  join public.admin_regions r on r.code = a.target_code
  where a.alias_norm = v_clean
  limit 1;

  if v_code is not null then
    return query select v_code, v_name, case when v_former then 'mapped_from_former' else 'canonical' end;
    return;
  end if;

  -- Comma-separated address (check last segment first, e.g. "Xã Cam Lâm, Khánh Hòa")
  if strpos(p_raw, ',') > 0 then
    v_part := btrim(split_part(p_raw, ',', array_length(string_to_array(p_raw, ','), 1)));
    v_part := regexp_replace(
      lower(public.f_unaccent(replace(replace(v_part, 'đ', 'd'), 'Đ', 'd'))),
      '\s+', ' ', 'g'
    );
    v_part := btrim(regexp_replace(v_part, '^(thanh pho|tp\.?|tinh)\s+', '', 'i'));
    v_part := btrim(regexp_replace(v_part, '\s+(province|city)$', '', 'i'));
    select a.target_code, r.name, a.is_former_province
      into v_code, v_name, v_former
    from public.admin_region_aliases a
    join public.admin_regions r on r.code = a.target_code
    where a.alias_norm = v_part
    limit 1;
    if v_code is not null then
      return query select v_code, v_name, case when v_former then 'mapped_from_former' else 'canonical' end;
      return;
    end if;
  end if;

  -- Longest alias contained cleanly inside string (skip vague labels)
  select a.target_code, r.name, a.is_former_province
    into v_code, v_name, v_former
  from public.admin_region_aliases a
  join public.admin_regions r on r.code = a.target_code
  where char_length(a.alias_norm) >= 5
    and strpos(v_clean, a.alias_norm) > 0
  order by char_length(a.alias_norm) desc
  limit 1;

  if v_code is not null then
    return query select v_code, v_name, case when v_former then 'mapped_from_former' else 'canonical' end;
    return;
  end if;

  return query select null::text, null::text, 'unmapped'::text;
end;
$$;

-- Additive columns on listings (preserving historical region text intact)
alter table public.listings
  add column if not exists region_original text,
  add column if not exists province_code text references public.admin_regions (code),
  add column if not exists region_resolution_status text not null default 'unmapped',
  add column if not exists region_catalog_version text not null default 'NQ-202-2025-QH15';

alter table public.listings drop constraint if exists listings_region_resolution_check;
alter table public.listings
  add constraint listings_region_resolution_check
  check (region_resolution_status in ('canonical', 'mapped_from_former', 'ambiguous', 'unmapped', 'manual_confirmed'));

create index if not exists listings_province_code_idx on public.listings (province_code, status);

-- Sync trigger on insert / region update (preserves manual_confirmed if region unchanged)
create or replace function public.listings_sync_region_metadata()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_res record;
begin
  if tg_op = 'INSERT' then
    new.region_original := coalesce(new.region_original, new.region);
    if new.region_resolution_status <> 'manual_confirmed' or new.province_code is null then
      select * into v_res from public.resolve_vietnam_region(new.region);
      new.province_code := v_res.province_code;
      new.region_resolution_status := coalesce(v_res.resolution_status, 'unmapped');
      new.region_catalog_version := 'NQ-202-2025-QH15';
    end if;
  elsif tg_op = 'UPDATE' then
    if new.region is distinct from old.region then
      new.region_original := coalesce(old.region_original, old.region, new.region);
      select * into v_res from public.resolve_vietnam_region(new.region);
      new.province_code := v_res.province_code;
      new.region_resolution_status := coalesce(v_res.resolution_status, 'unmapped');
      new.region_catalog_version := 'NQ-202-2025-QH15';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists listings_sync_region_metadata on public.listings;
create trigger listings_sync_region_metadata
  before insert or update of region on public.listings
  for each row execute function public.listings_sync_region_metadata();

-- Idempotent backfill function returning before/after audit JSON (admin RPC + initial run)
create or replace function public.backfill_listing_regions()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_total int := 0;
  v_canonical int := 0;
  v_former int := 0;
  v_ambiguous int := 0;
  v_unmapped int := 0;
  v_samples jsonb := '[]'::jsonb;
begin
  -- Allow migration runner (v_uid is null) or admin only
  if v_uid is not null and public.is_admin() is not true then
    raise exception 'FORBIDDEN';
  end if;

  update public.listings l
  set
    region_original = coalesce(l.region_original, l.region),
    province_code = sub.province_code,
    region_resolution_status = sub.resolution_status,
    region_catalog_version = 'NQ-202-2025-QH15'
  from (
    select l2.id, r.province_code, r.resolution_status
    from public.listings l2
    cross join lateral public.resolve_vietnam_region(coalesce(l2.region, l2.region_original)) r
    where l2.region_resolution_status <> 'manual_confirmed'
  ) sub
  where l.id = sub.id;

  select
    count(*)::int,
    count(*) filter (where region_resolution_status = 'canonical')::int,
    count(*) filter (where region_resolution_status = 'mapped_from_former')::int,
    count(*) filter (where region_resolution_status = 'ambiguous')::int,
    count(*) filter (where region_resolution_status = 'unmapped')::int
    into v_total, v_canonical, v_former, v_ambiguous, v_unmapped
  from public.listings;

  select coalesce(jsonb_agg(s), '[]'::jsonb) into v_samples
  from (
    select id, region, region_resolution_status
    from public.listings
    where region_resolution_status in ('ambiguous', 'unmapped')
    order by created_at desc
    limit 20
  ) s;

  return jsonb_build_object(
    'total', v_total,
    'canonical', v_canonical,
    'mapped_from_former', v_former,
    'ambiguous', v_ambiguous,
    'unmapped', v_unmapped,
    'unmapped_samples', v_samples
  );
end;
$$;

-- Manual confirmation RPC for ambiguous/unmapped historical regions
create or replace function public.confirm_listing_region(p_listing_id uuid, p_province_code text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.listings%rowtype;
  v_reg public.admin_regions%rowtype;
begin
  if v_uid is null or coalesce(public.my_role(), '') not in ('farmer', 'admin') then
    raise exception 'FORBIDDEN';
  end if;
  select * into v_row from public.listings where id = p_listing_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if not (
    v_row.farmer_id = v_uid
    or (v_row.organization_id is not null and public.has_org_role(v_row.organization_id, array['owner', 'admin', 'sales_manager']))
    or public.is_admin()
  ) then
    raise exception 'FORBIDDEN';
  end if;
  select * into v_reg from public.admin_regions where code = upper(trim(p_province_code));
  if not found then raise exception 'INVALID_PROVINCE'; end if;

  update public.listings
  set
    region_original = coalesce(region_original, region),
    province_code = v_reg.code,
    region_resolution_status = 'manual_confirmed',
    region_catalog_version = v_reg.catalog_version
  where id = p_listing_id;

  if public.is_admin() then
    insert into public.admin_audit_logs (actor_id, action, target_type, target_id, details)
    values (v_uid, 'confirm_listing_region', 'listing', p_listing_id::text, jsonb_build_object('province_code', v_reg.code));
  end if;
end;
$$;

-- Run initial non-destructive region backfill once during migration
select public.backfill_listing_regions();

-- Update get_market_price_reference so open_demands_count ALWAYS matches /demands public active scope
create or replace function public.get_market_price_reference(
  p_category_id uuid default null,
  p_region text default null
) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_region text := nullif(lower(trim(coalesce(p_region, ''))), '');
  v_resolved_code text;
  v_count int := 0;
  v_min numeric;
  v_median numeric;
  v_avg numeric;
  v_max numeric;
  v_total_stock_kg numeric := 0;
  v_open_demands int := 0;
  v_today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
begin
  if v_region is not null then
    select r.province_code into v_resolved_code from public.resolve_vietnam_region(p_region) r limit 1;
  end if;

  with normalized as (
    select
      round(l.price / w.kg_per_unit, 0) as price_per_kg,
      l.stock * w.kg_per_unit as stock_kg
    from public.listings l
    cross join lateral (
      select nullif(coalesce(l.unit_weight_kg_override, public.unit_weight_kg(l.category_id, l.unit)), 0) as kg_per_unit
    ) w
    where l.status = 'active'
      and l.deleted_at is null
      and w.kg_per_unit is not null
      and (p_category_id is null or l.category_id = p_category_id)
      and (
        v_region is null
        or (v_resolved_code is not null and l.province_code = v_resolved_code)
        or strpos(lower(coalesce(l.region, '')), v_region) > 0
      )
  )
  select
    count(*)::int,
    min(price_per_kg),
    round(percentile_cont(0.5) within group (order by price_per_kg)::numeric, 0),
    round(avg(price_per_kg), 0),
    max(price_per_kg),
    round(coalesce(sum(stock_kg), 0), 2)
  into v_count, v_min, v_median, v_avg, v_max, v_total_stock_kg
  from normalized;

  -- EXACT same visibility + expiry rule as demands_select_public on /demands
  select count(*)::int into v_open_demands
  from public.buyer_demands d
  where d.status = 'open'
    and d.visibility = 'public'
    and (d.needed_by is null or d.needed_by >= v_today)
    and (p_category_id is null or d.category_id = p_category_id)
    and (
      v_region is null
      or strpos(lower(coalesce(d.delivery_region, '')), v_region) > 0
      or (
        v_resolved_code is not null
        and (select r2.province_code from public.resolve_vietnam_region(d.delivery_region) r2 limit 1) = v_resolved_code
      )
    );

  return jsonb_build_object(
    'sufficient_data', v_count >= 2,
    'listing_count', v_count,
    'min_vnd_per_kg', case when v_count >= 2 then v_min else null end,
    'median_vnd_per_kg', case when v_count >= 2 then v_median else null end,
    'avg_vnd_per_kg', case when v_count >= 2 then v_avg else null end,
    'max_vnd_per_kg', case when v_count >= 2 then v_max else null end,
    'total_stock_kg', v_total_stock_kg,
    'open_demands_count', v_open_demands,
    'open_demands_scope', 'public_active',
    'source', 'active_db_listings'
  );
end;
$$;

-- ============================================================================
-- 1.3 STANDARDIZED UNITS & CONVERSION PROVENANCE (fixes BUG-004)
-- ============================================================================
alter table public.listings drop constraint if exists listings_unit_check;
alter table public.listings
  add constraint listings_unit_check
  check (unit in ('kg', 'tấn', 'bó', 'trái', 'bao', 'thùng', 'cuộn', 'm³'));

alter table public.listings
  add column if not exists unit_weight_kg_override numeric(12, 4),
  add column if not exists conversion_source text not null default 'category_default',
  add column if not exists weight_precision text not null default 'estimated';

alter table public.listings drop constraint if exists listings_unit_weight_override_check;
alter table public.listings
  add constraint listings_unit_weight_override_check
  check (unit_weight_kg_override is null or unit_weight_kg_override > 0);

alter table public.listings drop constraint if exists listings_conversion_source_check;
alter table public.listings
  add constraint listings_conversion_source_check
  check (conversion_source in ('exact_kg', 'lot_declared', 'category_default', 'unconvertible'));

alter table public.listings drop constraint if exists listings_weight_precision_check;
alter table public.listings
  add constraint listings_weight_precision_check
  check (weight_precision in ('exact', 'estimated', 'unknown'));

create or replace function public.listing_unit_weight_kg(p_listing_id uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when l.unit = 'kg' then 1::numeric
    when l.unit = 'tấn' then 1000::numeric
    when l.unit_weight_kg_override is not null and l.unit_weight_kg_override > 0 then l.unit_weight_kg_override
    else public.unit_weight_kg(l.category_id, l.unit)
  end
  from public.listings l
  where l.id = p_listing_id
    and (l.status = 'active' or l.farmer_id = auth.uid() or public.is_admin());
$$;

-- Backfill conversion metadata cleanly (idempotent)
update public.listings l
set
  conversion_source = case
    when l.unit in ('kg', 'tấn') then 'exact_kg'
    when l.unit_weight_kg_override is not null then 'lot_declared'
    when public.unit_weight_kg(l.category_id, l.unit) is not null then 'category_default'
    else 'unconvertible'
  end,
  weight_precision = case
    when l.unit in ('kg', 'tấn') then 'exact'
    when l.unit_weight_kg_override is not null then 'estimated'
    when public.unit_weight_kg(l.category_id, l.unit) is not null then 'estimated'
    else 'unknown'
  end;

-- ============================================================================
-- 1.5 / 1.6 VERSIONED POLICY CONSENTS & PRIVACY RIGHTS WORKFLOW (fixes BUG-006)
-- ============================================================================
alter table public.users
  add column if not exists consent_version text;

create table if not exists public.policy_consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  policy_type text not null check (policy_type in ('privacy', 'terms')),
  policy_version text not null check (char_length(trim(policy_version)) between 1 and 40),
  source text not null default 'register' check (char_length(trim(source)) between 2 and 40),
  accepted_at timestamptz not null default now()
);

create index if not exists policy_consents_user_idx on public.policy_consents (user_id, accepted_at desc);

create or replace function public.prevent_policy_consent_mutation()
returns trigger language plpgsql set search_path = '' as $$
begin
  -- Allow parent ON DELETE CASCADE (e.g. demo cleanup / full user deletion) while blocking direct mutation
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then
    return old;
  end if;
  raise exception 'POLICY_CONSENT_IMMUTABLE';
end;
$$;

drop trigger if exists policy_consents_immutable on public.policy_consents;
create trigger policy_consents_immutable
  before update or delete on public.policy_consents
  for each row execute function public.prevent_policy_consent_mutation();

alter table public.policy_consents enable row level security;
revoke all on public.policy_consents from public, anon, authenticated;
grant select on public.policy_consents to authenticated;

drop policy if exists policy_consents_read on public.policy_consents;
create policy policy_consents_read on public.policy_consents
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

create table if not exists public.privacy_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  request_type text not null check (request_type in ('access', 'export', 'rectify', 'restrict', 'object', 'delete', 'withdraw_consent')),
  status text not null default 'submitted' check (status in ('submitted', 'verifying', 'in_progress', 'completed', 'rejected')),
  details text check (details is null or char_length(details) <= 2000),
  verification_note text check (verification_note is null or char_length(verification_note) <= 1000),
  resolution_note text check (resolution_note is null or char_length(resolution_note) <= 2000),
  due_ack_at timestamptz not null default (now() + interval '2 days'),
  due_complete_at timestamptz not null default (now() + interval '15 days'),
  handled_by uuid references public.users (id),
  handled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists privacy_requests_user_idx on public.privacy_requests (user_id, created_at desc);
create index if not exists privacy_requests_status_idx on public.privacy_requests (status, due_complete_at);

drop trigger if exists privacy_requests_touch on public.privacy_requests;
create trigger privacy_requests_touch
  before update on public.privacy_requests
  for each row execute function public.touch_updated_at();

alter table public.privacy_requests enable row level security;
revoke all on public.privacy_requests from public, anon, authenticated;
grant select on public.privacy_requests to authenticated;

drop policy if exists privacy_requests_read on public.privacy_requests;
create policy privacy_requests_read on public.privacy_requests
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

-- Update handle_new_user to record consent_version and initial immutable policy_consents rows
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_consent boolean := (new.raw_user_meta_data ->> 'consent' = 'true');
  v_version text := coalesce(nullif(trim(new.raw_user_meta_data ->> 'consent_version'), ''), '2026.1-draft');
begin
  insert into public.users (id, role, full_name, phone, consent_at, consent_version)
  values (
    new.id,
    case
      when new.raw_user_meta_data ->> 'role' in ('farmer', 'buyer')
        then new.raw_user_meta_data ->> 'role'
      else 'buyer'
    end,
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'phone'), ''),
    case when v_consent then now() else null end,
    case when v_consent then v_version else null end
  )
  on conflict (id) do nothing;

  if v_consent then
    insert into public.policy_consents (user_id, policy_type, policy_version, source)
    values
      (new.id, 'privacy', v_version, 'register'),
      (new.id, 'terms', v_version, 'register');
  end if;
  return new;
end;
$$;

create or replace function public.record_policy_consent(
  p_policy_type text,
  p_policy_version text,
  p_source text default 'profile'
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_policy_type not in ('privacy', 'terms') then raise exception 'INVALID_POLICY_TYPE'; end if;
  if p_policy_version is null or char_length(trim(p_policy_version)) not between 1 and 40 then
    raise exception 'INVALID_POLICY_VERSION';
  end if;

  insert into public.policy_consents (user_id, policy_type, policy_version, source)
  values (v_uid, p_policy_type, trim(p_policy_version), coalesce(nullif(trim(p_source), ''), 'profile'))
  returning id into v_id;

  if p_policy_type = 'privacy' then
    update public.users set consent_at = now(), consent_version = trim(p_policy_version) where id = v_uid;
  end if;
  return v_id;
end;
$$;

create or replace function public.submit_privacy_request(
  p_request_type text,
  p_details text default null
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_request_type not in ('access', 'export', 'rectify', 'restrict', 'object', 'delete', 'withdraw_consent') then
    raise exception 'INVALID_PRIVACY_REQUEST_TYPE';
  end if;

  insert into public.privacy_requests (user_id, request_type, details)
  values (v_uid, p_request_type, left(nullif(trim(coalesce(p_details, '')), ''), 2000))
  returning id into v_id;

  return v_id;
end;
$$;

create or replace function public.admin_update_privacy_request(
  p_id uuid,
  p_status text,
  p_verification_note text default null,
  p_resolution_note text default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if public.is_admin() is not true then raise exception 'FORBIDDEN'; end if;
  if p_status not in ('submitted', 'verifying', 'in_progress', 'completed', 'rejected') then
    raise exception 'INVALID_STATUS';
  end if;

  update public.privacy_requests
  set
    status = p_status,
    verification_note = coalesce(nullif(trim(p_verification_note), ''), verification_note),
    resolution_note = coalesce(nullif(trim(p_resolution_note), ''), resolution_note),
    handled_by = v_uid,
    handled_at = case when p_status in ('completed', 'rejected') then now() else handled_at end
  where id = p_id;
  if not found then raise exception 'NOT_FOUND'; end if;

  insert into public.admin_audit_logs (actor_id, action, target_type, target_id, details)
  values (v_uid, 'update_privacy_request', 'privacy_request', p_id::text, jsonb_build_object('status', p_status));
end;
$$;

-- Keep ALL settlement/reconciliation guards intact in anonymize_my_account and mark open delete requests completed
create or replace function public.anonymize_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  perform 1 from public.users where id = v_uid and not is_locked and deleted_at is null for update;
  if not found then raise exception 'ACCOUNT_LOCKED'; end if;
  perform 1 from public.listings where farmer_id = v_uid order by id for update;
  if exists (select 1 from public.order_items i where i.farmer_id = v_uid and i.status in ('pending', 'confirmed', 'shipping'))
     or exists (select 1 from public.order_items i join public.orders o on o.id = i.order_id
                where o.buyer_id = v_uid and i.status in ('pending', 'confirmed', 'shipping')) then
    raise exception 'HAS_OPEN_ORDERS';
  end if;
  if exists (
    select 1 from public.reconciliation_cases c join public.orders o on o.id = c.order_id
    where c.resolved_at is null and (o.buyer_id = v_uid or exists (
      select 1 from public.order_items i where i.order_id = o.id and i.farmer_id = v_uid))
  ) then raise exception 'OPEN_RECONCILIATION'; end if;
  update public.listings set status = 'deleted' where farmer_id = v_uid and status <> 'deleted';
  -- Only on the owner's explicit request once all transactions are closed.
  update public.orders set full_name = null, phone = null, address = null, note = null
    where buyer_id = v_uid;
  delete from public.addresses where user_id = v_uid;
  delete from public.notifications where user_id = v_uid;
  update public.privacy_requests
    set status = 'completed', resolution_note = 'Completed via self-service anonymize_my_account', handled_at = now()
    where user_id = v_uid and request_type = 'delete' and status in ('submitted', 'verifying', 'in_progress');
  update public.users
    set full_name = null, phone = null, avatar_url = null, deleted_at = now(), is_locked = true
    where id = v_uid;
end;
$$;

-- Least-privilege function grants
revoke all on function
  public.resolve_vietnam_region(text),
  public.backfill_listing_regions(),
  public.confirm_listing_region(uuid, text),
  public.listing_unit_weight_kg(uuid),
  public.record_policy_consent(text, text, text),
  public.submit_privacy_request(text, text),
  public.admin_update_privacy_request(uuid, text, text, text),
  public.get_market_price_reference(uuid, text)
from public, anon;

grant execute on function
  public.resolve_vietnam_region(text),
  public.get_market_price_reference(uuid, text),
  public.listing_unit_weight_kg(uuid)
to anon, authenticated;

grant execute on function
  public.backfill_listing_regions(),
  public.confirm_listing_region(uuid, text),
  public.record_policy_consent(text, text, text),
  public.submit_privacy_request(text, text),
  public.admin_update_privacy_request(uuid, text, text, text)
to authenticated;
