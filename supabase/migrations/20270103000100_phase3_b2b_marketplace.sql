-- Phase 3 — B2B Marketplace, Quality Specifications, Plans/Contracts & Private Org Verification
-- Additive & idempotent. Does NOT modify any of the 23 historical migrations.

-- ============================================================================
-- 3.1 QUALITY SPECIFICATIONS ON public.listings + EXPLICIT COLUMN GRANTS
-- ============================================================================
alter table public.listings
  add column if not exists impurity_pct numeric(5, 2),
  add column if not exists harvest_date date,
  add column if not exists available_until date,
  add column if not exists storage_method text,
  add column if not exists quality_grade text,
  add column if not exists certifications text[] not null default '{}',
  add column if not exists quality_verification_status text not null default 'self_declared';

alter table public.listings drop constraint if exists listings_impurity_pct_check;
alter table public.listings add constraint listings_impurity_pct_check
  check (impurity_pct is null or impurity_pct between 0 and 100);

alter table public.listings drop constraint if exists listings_storage_method_check;
alter table public.listings add constraint listings_storage_method_check
  check (storage_method is null or storage_method in ('dry_covered', 'open_air', 'silo', 'baled_wrapped', 'cold_storage', 'other'));

alter table public.listings drop constraint if exists listings_quality_grade_check;
alter table public.listings add constraint listings_quality_grade_check
  check (quality_grade is null or quality_grade in ('A', 'B', 'C', 'ungraded'));

alter table public.listings drop constraint if exists listings_quality_verif_check;
alter table public.listings add constraint listings_quality_verif_check
  check (quality_verification_status in ('self_declared', 'org_checked', 'lab_verified'));

alter table public.listings drop constraint if exists listings_available_window_check;
alter table public.listings add constraint listings_available_window_check
  check (available_until is null or harvest_date is null or available_until >= harvest_date);

-- CRITICAL: public.listings uses column-level SELECT grants to keep private lat/lng hidden.
grant select (
  impurity_pct,
  harvest_date,
  available_until,
  storage_method,
  quality_grade,
  certifications,
  quality_verification_status
) on public.listings to anon, authenticated;

-- Extend edit_listing (create_listing delegates to edit_listing)
create or replace function public.edit_listing(
  p_id uuid, p_expected timestamptz, p_fields jsonb, p_images text[]
) returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  current_listing public.listings%rowtype;
  x double precision := (p_fields->>'lat')::double precision;
  y double precision := (p_fields->>'lng')::double precision;
  share boolean := coalesce((p_fields->>'share_area')::boolean, false);
  v_price numeric := (p_fields->>'price')::numeric;
  v_org uuid := case when p_fields ? 'organization_id' then nullif(p_fields->>'organization_id', '')::uuid else null end;
  v_moq int := case when p_fields ? 'min_order_qty' then coalesce((p_fields->>'min_order_qty')::int, 1) else null end;
  v_moisture numeric := case when p_fields ? 'moisture_pct' then nullif(p_fields->>'moisture_pct', '')::numeric else null end;
  v_impurity numeric := case when p_fields ? 'impurity_pct' then nullif(p_fields->>'impurity_pct', '')::numeric else null end;
  v_unit_wt numeric := case when p_fields ? 'unit_weight_kg_override' then nullif(p_fields->>'unit_weight_kg_override', '')::numeric else null end;
  v_harvest date := case when p_fields ? 'harvest_date' then nullif(p_fields->>'harvest_date', '')::date else null end;
  v_avail date := case when p_fields ? 'available_until' then nullif(p_fields->>'available_until', '')::date else null end;
  v_storage text := case when p_fields ? 'storage_method' then nullif(trim(coalesce(p_fields->>'storage_method', '')), '') else null end;
  v_grade text := case when p_fields ? 'quality_grade' then nullif(trim(coalesce(p_fields->>'quality_grade', '')), '') else null end;
  v_tiers jsonb := case when p_fields ? 'bulk_tiers' then public.validate_bulk_tiers(v_price, p_fields->'bulk_tiers') else null end;
begin
  if uid is null or coalesce(public.my_role(), '') not in ('farmer', 'admin') then
    raise exception 'FORBIDDEN';
  end if;
  select * into current_listing from public.listings
    where id = p_id and (
      farmer_id = uid
      or (organization_id is not null and public.has_org_role(organization_id, array['owner', 'admin', 'sales_manager']))
    ) and status in ('active', 'hidden') for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if current_listing.updated_at is distinct from p_expected then raise exception 'STALE_LISTING'; end if;
  if p_images is null or cardinality(p_images) > 6 or exists (
    select from unnest(p_images) path where path is null
      or path !~* ('^' || current_listing.farmer_id::text || '/[a-z0-9_-]+[.](jpe?g|png|webp)$')
  ) then raise exception 'INVALID_IMAGES'; end if;
  if coalesce(p_fields->>'status', '') not in ('active', 'hidden')
     or (p_fields->>'stock')::int not between 0 and 10000000
     or v_price not between 1 and 1000000000 then
    raise exception 'INVALID_LISTING';
  end if;
  if v_org is not null and not (public.has_org_role(v_org, array['owner', 'admin', 'sales_manager']) or public.is_admin()) then
    raise exception 'FORBIDDEN';
  end if;
  if v_moq is not null and v_moq not between 1 and 100000 then raise exception 'INVALID_LISTING'; end if;
  if v_moisture is not null and v_moisture not between 0 and 100 then raise exception 'INVALID_LISTING'; end if;
  if v_impurity is not null and v_impurity not between 0 and 100 then raise exception 'INVALID_LISTING'; end if;
  if v_unit_wt is not null and v_unit_wt <= 0 then raise exception 'INVALID_LISTING'; end if;
  if v_harvest is not null and v_avail is not null and v_avail < v_harvest then raise exception 'INVALID_LISTING'; end if;
  if v_storage is not null and v_storage not in ('dry_covered', 'open_air', 'silo', 'baled_wrapped', 'cold_storage', 'other') then
    raise exception 'INVALID_LISTING';
  end if;
  if v_grade is not null and v_grade not in ('A', 'B', 'C', 'ungraded') then
    raise exception 'INVALID_LISTING';
  end if;
  if (x is null) <> (y is null) or (share and x is null)
     or (x is not null and (x not between 8 and 23.5 or y not between 102 and 117))
    then raise exception 'INVALID_PICKUP_LOCATION'; end if;
  if x is not null then
    insert into public.pickup_locations(listing_id, lat, lng, share_area) values (p_id, x, y, share)
    on conflict(listing_id) do update set lat = x, lng = y, share_area = share, recorded_at = clock_timestamp();
  elsif p_fields ? 'lat' and p_fields ? 'lng' then
    delete from public.pickup_locations where listing_id = p_id;
  elsif exists(select from public.pickup_locations where listing_id = p_id) then
    raise exception 'REFRESH_LOCATION_FORM';
  end if;
  update public.listings set
    area_lat = case when share then round(x::numeric, 1) end,
    area_lng = case when share then round(y::numeric, 1) end,
    location_precision = case when share then 'area' else 'unknown' end,
    location_source = case when share then 'seller' else 'none' end,
    title = p_fields->>'title',
    category_id = (p_fields->>'category_id')::uuid,
    description = p_fields->>'description',
    price = v_price,
    unit = p_fields->>'unit',
    stock = (p_fields->>'stock')::int,
    region = p_fields->>'region',
    status = p_fields->>'status',
    image_url = p_images[1],
    organization_id = case when p_fields ? 'organization_id' then v_org else organization_id end,
    min_order_qty = coalesce(v_moq, min_order_qty),
    moisture_pct = case when p_fields ? 'moisture_pct' then v_moisture else moisture_pct end,
    impurity_pct = case when p_fields ? 'impurity_pct' then v_impurity else impurity_pct end,
    unit_weight_kg_override = case when p_fields ? 'unit_weight_kg_override' then v_unit_wt else unit_weight_kg_override end,
    harvest_date = case when p_fields ? 'harvest_date' then v_harvest else harvest_date end,
    available_until = case when p_fields ? 'available_until' then v_avail else available_until end,
    storage_method = case when p_fields ? 'storage_method' then v_storage else storage_method end,
    quality_grade = case when p_fields ? 'quality_grade' then v_grade else quality_grade end,
    packaging_type = case when p_fields ? 'packaging_type' then nullif(trim(coalesce(p_fields->>'packaging_type', '')), '') else packaging_type end,
    harvest_window = case when p_fields ? 'harvest_window' then nullif(trim(coalesce(p_fields->>'harvest_window', '')), '') else harvest_window end,
    bulk_tiers = coalesce(v_tiers, bulk_tiers)
  where id = p_id;
  delete from public.listing_images where listing_id = p_id;
  insert into public.listing_images(listing_id, path, position)
    select p_id, path, ord - 1 from unnest(p_images) with ordinality as paths(path, ord);
end;
$$;

-- ============================================================================
-- 3.2 SAVED SEARCHES
-- ============================================================================
create table if not exists public.saved_searches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 100),
  filters jsonb not null default '{}'::jsonb,
  alert_enabled boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists saved_searches_user_idx on public.saved_searches (user_id, created_at desc);

alter table public.saved_searches enable row level security;
revoke all on public.saved_searches from public, anon, authenticated;
grant select, insert, update, delete on public.saved_searches to authenticated;

drop policy if exists saved_searches_owner on public.saved_searches;
create policy saved_searches_owner on public.saved_searches
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ============================================================================
-- 3.3 RFQ PHASE 2 INTEGRATION (SNAPSHOTS & COD SETTLEMENT INIT)
-- ============================================================================
alter table public.rfq_requests
  add column if not exists sample_requested boolean not null default false,
  add column if not exists demand_id uuid references public.buyer_demands (id) on delete set null;

create or replace function public.accept_rfq_and_create_order(
  p_rfq_id uuid, p_address jsonb, p_payment_method text default 'cod'
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  r public.rfq_requests;
  o public.rfq_offers;
  l record;
  v_order uuid;
  v_item_id uuid;
  v_subtotal numeric;
  v_fee numeric;
  v_weight numeric;
  v_factor numeric;
  v_co2 numeric;
  v_name text; v_phone text; v_addr text;
  v_is_buyer boolean;
begin
  if v_uid is null or public.my_role() is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_payment_method not in ('cod', 'payos', 'vnpay', 'mock') then raise exception 'INVALID_PAYMENT_METHOD'; end if;

  select * into r from public.rfq_requests where id = p_rfq_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  v_is_buyer := r.buyer_id = v_uid or (r.buyer_org_id is not null and public.has_org_role(r.buyer_org_id, array['owner', 'admin', 'procurement_manager']));
  if not v_is_buyer then raise exception 'FORBIDDEN'; end if;
  if r.status = 'converted' or r.converted_order_id is not null then raise exception 'ALREADY_CONVERTED'; end if;
  if r.status not in ('quoted', 'countered', 'accepted') then raise exception 'RFQ_CLOSED'; end if;
  if r.expires_at <= now() then
    update public.rfq_requests set status = 'expired' where id = r.id;
    raise exception 'RFQ_EXPIRED';
  end if;

  if r.accepted_offer_id is not null then
    select * into o from public.rfq_offers where id = r.accepted_offer_id and rfq_id = r.id;
  else
    select * into o from public.rfq_offers where rfq_id = r.id order by round_no desc limit 1;
    if o.proposed_by = v_uid then raise exception 'SELF_ACCEPT_FORBIDDEN'; end if;
  end if;
  if not found or o.valid_until <= now() then raise exception 'RFQ_EXPIRED'; end if;

  v_name := trim(coalesce(p_address ->> 'full_name', ''));
  v_phone := trim(coalesce(p_address ->> 'phone', ''));
  v_addr := trim(coalesce(p_address ->> 'address', ''));
  if char_length(v_name) < 2 or char_length(v_name) > 100 then raise exception 'INVALID_NAME'; end if;
  if v_phone !~ '^(0|\+84)[0-9]{9,10}$' then raise exception 'INVALID_PHONE'; end if;
  if r.delivery_method = 'ship' and char_length(v_addr) < 5 then raise exception 'INVALID_ADDRESS'; end if;
  if r.delivery_method = 'pickup' and v_addr = '' then v_addr := 'Nhận tại chỗ'; end if;

  select li.id, li.farmer_id, li.title, li.unit, li.image_url, li.stock, li.status,
         li.category_id, li.unit_weight_kg_override, c.co2e_factor_kg_per_kg as factor
    into l
  from public.listings li
  left join public.categories c on c.id = li.category_id
  where li.id = r.listing_id
  for update of li;
  if not found or l.status <> 'active' then raise exception 'LISTING_UNAVAILABLE'; end if;
  if l.stock < o.quantity then raise exception 'OUT_OF_STOCK'; end if;

  update public.listings set stock = stock - o.quantity where id = l.id;

  insert into public.orders (buyer_id, status, payment_method, delivery_method, full_name, phone, address, note)
  values (v_uid, 'pending', p_payment_method, r.delivery_method, v_name, v_phone, v_addr, 'RFQ #' || upper(left(r.id::text, 8)))
  returning id into v_order;

  v_weight := coalesce(l.unit_weight_kg_override, public.unit_weight_kg(l.category_id, l.unit), 0);
  v_factor := coalesce(l.factor, 0);
  v_co2 := round(o.quantity * v_weight * v_factor, 4);
  v_subtotal := o.unit_price * o.quantity;
  v_fee := case when r.delivery_method = 'pickup' then 0 else o.shipping_fee end;

  insert into public.order_items (
    order_id, listing_id, farmer_id, title, price, unit, image_url, quantity,
    co2e_kg, status, unit_weight_kg_snapshot, co2e_factor_snapshot, payable_amount
  ) values (
    v_order, l.id, l.farmer_id, l.title, o.unit_price, l.unit, l.image_url, o.quantity,
    v_co2, 'pending', v_weight, v_factor, v_subtotal
  ) returning id into v_item_id;

  insert into public.order_status_history (order_item_id, from_status, to_status, changed_by, reason)
  values (v_item_id, null, 'pending', v_uid, 'rfq_conversion');

  if p_payment_method = 'cod' then
    insert into public.cod_settlements (order_id, order_item_id, farmer_id, expected_amount, status)
    values (v_order, v_item_id, l.farmer_id, v_subtotal, 'pending')
    on conflict (order_item_id) do nothing;
  end if;

  update public.orders
     set subtotal = v_subtotal, shipping_fee = v_fee, total_amount = v_subtotal + v_fee
   where id = v_order;

  update public.rfq_requests
     set status = 'converted', accepted_offer_id = o.id, converted_order_id = v_order
   where id = r.id;

  perform public.push_notification(l.farmer_id, 'order_new', 'Đơn hàng từ RFQ đã chốt',
    'Đơn #' || upper(left(v_order::text, 8)) || ' được tạo từ RFQ #' || upper(left(r.id::text, 8)), '/farmer/orders');
  perform public.push_notification(v_uid, 'rfq', 'Đã chuyển RFQ thành đơn hàng',
    'Đơn #' || upper(left(v_order::text, 8)), '/profile/orders/' || v_order);
  return v_order;
end;
$$;

-- ============================================================================
-- 3.4 PROCUREMENT PLANS, SUPPLY CONTRACTS & DELIVERY SCHEDULES
-- ============================================================================
create table if not exists public.procurement_plans (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  created_by uuid not null references public.users (id),
  title text not null check (char_length(trim(title)) between 3 and 160),
  category_id uuid references public.categories (id) on delete set null,
  period_type text not null check (period_type in ('monthly', 'quarterly')),
  period_start date not null,
  period_end date not null,
  target_kg numeric(14, 2) not null check (target_kg > 0),
  budget_limit_vnd numeric(16, 0) not null check (budget_limit_vnd >= 0),
  approval_threshold_vnd numeric(16, 0) not null default 50000000 check (approval_threshold_vnd >= 0),
  backup_suppliers text check (backup_suppliers is null or char_length(backup_suppliers) <= 1000),
  status text not null default 'draft' check (status in ('draft', 'pending_approval', 'approved', 'locked', 'closed')),
  approved_by uuid references public.users (id),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (period_end >= period_start)
);

create index if not exists procurement_plans_org_idx on public.procurement_plans (org_id, period_start desc);

drop trigger if exists procurement_plans_touch on public.procurement_plans;
create trigger procurement_plans_touch before update on public.procurement_plans
  for each row execute function public.touch_updated_at();

alter table public.procurement_plans enable row level security;
revoke all on public.procurement_plans from public, anon, authenticated;
grant select on public.procurement_plans to authenticated;

drop policy if exists procurement_plans_select on public.procurement_plans;
create policy procurement_plans_select on public.procurement_plans
  for select to authenticated
  using (public.is_org_member(org_id) or public.is_admin());

create table if not exists public.supply_contracts (
  id uuid primary key default gen_random_uuid(),
  buyer_org_id uuid not null references public.organizations (id) on delete cascade,
  seller_org_id uuid references public.organizations (id) on delete set null,
  seller_id uuid references public.users (id) on delete set null,
  plan_id uuid references public.procurement_plans (id) on delete set null,
  title text not null check (char_length(trim(title)) between 3 and 160),
  version integer not null default 1 check (version >= 1),
  total_quantity_kg numeric(14, 2) not null check (total_quantity_kg > 0),
  agreed_unit_price_vnd numeric(14, 0) not null check (agreed_unit_price_vnd > 0),
  total_value_vnd numeric(16, 0) generated always as (round(total_quantity_kg * agreed_unit_price_vnd, 0)) stored,
  attachment_refs text[] not null default '{}',
  status text not null default 'draft' check (status in ('draft', 'pending_approval', 'active', 'amended', 'completed', 'terminated')),
  approved_by uuid references public.users (id),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists supply_contracts_buyer_org_idx on public.supply_contracts (buyer_org_id, created_at desc);

drop trigger if exists supply_contracts_touch on public.supply_contracts;
create trigger supply_contracts_touch before update on public.supply_contracts
  for each row execute function public.touch_updated_at();

alter table public.supply_contracts enable row level security;
revoke all on public.supply_contracts from public, anon, authenticated;
grant select on public.supply_contracts to authenticated;

drop policy if exists supply_contracts_select on public.supply_contracts;
create policy supply_contracts_select on public.supply_contracts
  for select to authenticated
  using (
    public.is_org_member(buyer_org_id)
    or (seller_org_id is not null and public.is_org_member(seller_org_id))
    or seller_id = (select auth.uid())
    or public.is_admin()
  );

create table if not exists public.contract_deliveries (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references public.supply_contracts (id) on delete cascade,
  schedule_no integer not null check (schedule_no > 0),
  scheduled_date date not null,
  planned_kg numeric(14, 2) not null check (planned_kg > 0),
  order_id uuid references public.orders (id) on delete set null,
  status text not null default 'scheduled' check (status in ('scheduled', 'confirmed_to_order', 'delivered', 'cancelled')),
  created_at timestamptz not null default now(),
  unique (contract_id, schedule_no)
);

alter table public.contract_deliveries enable row level security;
revoke all on public.contract_deliveries from public, anon, authenticated;
grant select on public.contract_deliveries to authenticated;

drop policy if exists contract_deliveries_select on public.contract_deliveries;
create policy contract_deliveries_select on public.contract_deliveries
  for select to authenticated
  using (
    exists (
      select 1 from public.supply_contracts c
      where c.id = contract_id
        and (
          public.is_org_member(c.buyer_org_id)
          or (c.seller_org_id is not null and public.is_org_member(c.seller_org_id))
          or c.seller_id = (select auth.uid())
          or public.is_admin()
        )
    )
  );

-- ============================================================================
-- 3.7 PRIVATE ORGANIZATION VERIFICATION SUBMISSIONS
-- ============================================================================
alter table public.organizations
  add column if not exists verification_expires_at timestamptz;

create table if not exists public.org_verification_submissions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  submitted_by uuid not null references public.users (id),
  document_refs text[] not null check (cardinality(document_refs) between 1 and 10),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'expired')),
  reviewer_id uuid references public.users (id),
  review_reason text check (review_reason is null or char_length(review_reason) <= 1000),
  reviewed_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists org_verif_org_idx on public.org_verification_submissions (org_id, created_at desc);

alter table public.org_verification_submissions enable row level security;
revoke all on public.org_verification_submissions from public, anon, authenticated;
grant select on public.org_verification_submissions to authenticated;

drop policy if exists org_verif_select on public.org_verification_submissions;
create policy org_verif_select on public.org_verification_submissions
  for select to authenticated
  using (public.has_org_role(org_id, array['owner', 'admin']) or public.is_admin());

-- ============================================================================
-- PHASE 3 RPCs (TENANT-SCOPED & AUDITED)
-- ============================================================================
create or replace function public.create_procurement_plan(
  p_org_id uuid, p_title text, p_category_id uuid, p_period_type text,
  p_period_start date, p_period_end date, p_target_kg numeric,
  p_budget_limit_vnd numeric, p_backup_suppliers text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_id uuid;
begin
  if not (public.has_org_role(p_org_id, array['owner', 'admin', 'procurement_manager']) or public.is_admin()) then
    raise exception 'FORBIDDEN';
  end if;
  insert into public.procurement_plans (
    org_id, created_by, title, category_id, period_type, period_start, period_end,
    target_kg, budget_limit_vnd, backup_suppliers
  ) values (
    p_org_id, v_uid, trim(p_title), p_category_id, p_period_type, p_period_start, p_period_end,
    p_target_kg, p_budget_limit_vnd, nullif(trim(coalesce(p_backup_suppliers, '')), '')
  ) returning id into v_id;
  perform public.log_org_event(p_org_id, v_uid, 'plan.created', 'procurement_plan', v_id::text, jsonb_build_object('budget_vnd', p_budget_limit_vnd));
  return v_id;
end;
$$;

create or replace function public.update_procurement_plan(
  p_plan_id uuid, p_title text, p_target_kg numeric, p_budget_limit_vnd numeric, p_backup_suppliers text default null
) returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_p public.procurement_plans;
begin
  select * into v_p from public.procurement_plans where id = p_plan_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if not (public.has_org_role(v_p.org_id, array['owner', 'admin', 'procurement_manager']) or public.is_admin()) then
    raise exception 'FORBIDDEN';
  end if;
  if v_p.status in ('approved', 'locked', 'closed') then
    raise exception 'PLAN_LOCKED';
  end if;
  update public.procurement_plans
    set title = trim(p_title), target_kg = p_target_kg, budget_limit_vnd = p_budget_limit_vnd,
        backup_suppliers = nullif(trim(coalesce(p_backup_suppliers, '')), '')
    where id = p_plan_id;
  perform public.log_org_event(v_p.org_id, v_uid, 'plan.updated', 'procurement_plan', p_plan_id::text, '{}'::jsonb);
end;
$$;

create or replace function public.approve_procurement_plan(p_plan_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_p public.procurement_plans;
begin
  select * into v_p from public.procurement_plans where id = p_plan_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if v_p.status not in ('draft', 'pending_approval') then raise exception 'INVALID_STATE'; end if;
  if v_p.budget_limit_vnd > v_p.approval_threshold_vnd then
    if not (public.has_org_role(v_p.org_id, array['owner', 'admin']) or public.is_admin()) then
      raise exception 'BUDGET_APPROVAL_REQUIRED';
    end if;
  elsif not (public.has_org_role(v_p.org_id, array['owner', 'admin', 'procurement_manager']) or public.is_admin()) then
    raise exception 'FORBIDDEN';
  end if;
  update public.procurement_plans set status = 'approved', approved_by = v_uid, approved_at = now() where id = p_plan_id;
  perform public.log_org_event(v_p.org_id, v_uid, 'plan.approved', 'procurement_plan', p_plan_id::text, jsonb_build_object('budget_vnd', v_p.budget_limit_vnd));
end;
$$;

create or replace function public.create_supply_contract(
  p_buyer_org_id uuid, p_title text, p_total_quantity_kg numeric, p_agreed_unit_price_vnd numeric,
  p_plan_id uuid default null, p_seller_org_id uuid default null, p_seller_id uuid default null,
  p_attachment_refs text[] default '{}'
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_id uuid;
begin
  if not (public.has_org_role(p_buyer_org_id, array['owner', 'admin', 'procurement_manager']) or public.is_admin()) then
    raise exception 'FORBIDDEN';
  end if;
  insert into public.supply_contracts (
    buyer_org_id, seller_org_id, seller_id, plan_id, title,
    total_quantity_kg, agreed_unit_price_vnd, attachment_refs
  ) values (
    p_buyer_org_id, p_seller_org_id, p_seller_id, p_plan_id, trim(p_title),
    p_total_quantity_kg, p_agreed_unit_price_vnd, coalesce(p_attachment_refs, '{}')
  ) returning id into v_id;
  perform public.log_org_event(p_buyer_org_id, v_uid, 'contract.created', 'supply_contract', v_id::text, jsonb_build_object('qty_kg', p_total_quantity_kg));
  return v_id;
end;
$$;

create or replace function public.add_contract_delivery(
  p_contract_id uuid, p_schedule_no integer, p_scheduled_date date, p_planned_kg numeric
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_c public.supply_contracts; v_id uuid;
begin
  select * into v_c from public.supply_contracts where id = p_contract_id;
  if not found then raise exception 'NOT_FOUND'; end if;
  if not (public.has_org_role(v_c.buyer_org_id, array['owner', 'admin', 'procurement_manager']) or public.is_admin()) then
    raise exception 'FORBIDDEN';
  end if;
  insert into public.contract_deliveries (contract_id, schedule_no, scheduled_date, planned_kg)
  values (p_contract_id, p_schedule_no, p_scheduled_date, p_planned_kg) returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.submit_org_verification(p_org_id uuid, p_document_refs text[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_id uuid;
begin
  if not (public.has_org_role(p_org_id, array['owner', 'admin']) or public.is_admin()) then
    raise exception 'FORBIDDEN';
  end if;
  insert into public.org_verification_submissions (org_id, submitted_by, document_refs)
  values (p_org_id, v_uid, p_document_refs) returning id into v_id;
  update public.organizations set verification_status = 'pending', updated_at = now() where id = p_org_id;
  perform public.log_org_event(p_org_id, v_uid, 'verification.submitted', 'org_verification', v_id::text, '{}'::jsonb);
  return v_id;
end;
$$;

create or replace function public.admin_review_org_verification(
  p_submission_id uuid, p_status text, p_reason text default null, p_valid_days integer default 365
) returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_s public.org_verification_submissions; v_exp timestamptz;
begin
  if public.is_admin() is not true then raise exception 'FORBIDDEN'; end if;
  if p_status not in ('approved', 'rejected', 'expired') then raise exception 'INVALID_STATE'; end if;
  v_exp := case when p_status = 'approved' then now() + make_interval(days => greatest(1, coalesce(p_valid_days, 365))) else null end;
  update public.org_verification_submissions
    set status = p_status, reviewer_id = v_uid, review_reason = nullif(trim(coalesce(p_reason, '')), ''),
        reviewed_at = now(), expires_at = v_exp
    where id = p_submission_id returning * into v_s;
  if not found then raise exception 'NOT_FOUND'; end if;
  update public.organizations
    set verification_status = case when p_status = 'approved' then 'verified' when p_status = 'rejected' then 'rejected' else 'unverified' end,
        verification_expires_at = v_exp,
        updated_at = now()
    where id = v_s.org_id;
  insert into public.admin_audit_logs (actor_id, action, target_type, target_id, details)
  values (v_uid, 'review_org_verification', 'org_verification', p_submission_id::text, jsonb_build_object('org_id', v_s.org_id, 'status', p_status));
end;
$$;

-- Least-privilege grants
revoke all on function
  public.create_procurement_plan(uuid, text, uuid, text, date, date, numeric, numeric, text),
  public.update_procurement_plan(uuid, text, numeric, numeric, text),
  public.approve_procurement_plan(uuid),
  public.create_supply_contract(uuid, text, numeric, numeric, uuid, uuid, uuid, text[]),
  public.add_contract_delivery(uuid, integer, date, numeric),
  public.submit_org_verification(uuid, text[]),
  public.admin_review_org_verification(uuid, text, text, integer)
from public, anon;

grant execute on function
  public.create_procurement_plan(uuid, text, uuid, text, date, date, numeric, numeric, text),
  public.update_procurement_plan(uuid, text, numeric, numeric, text),
  public.approve_procurement_plan(uuid),
  public.create_supply_contract(uuid, text, numeric, numeric, uuid, uuid, uuid, text[]),
  public.add_contract_delivery(uuid, integer, date, numeric),
  public.submit_org_verification(uuid, text[]),
  public.admin_review_org_verification(uuid, text, text, integer)
to authenticated;
