-- AgriCycle · Phase 3 Creative Circular-Agriculture Features
--   A. Extend shipments for actual carrier quotes, multi-stop pickups, and cargo volume (m3)
--   B. Multi-farmer consolidation plans (atomic save with duplicate-allocation & stock checks)
--   C. Seasonal supply forecasts (distinguishing declared / projected / confirmed)
-- Strictly additive. Compatible with PGlite, PostgreSQL 16, and Supabase.

-- ---------------------------------------------------------------------------
-- A. Extend shipments & upsert_shipment (backward-compatible 8-arg callers)
-- ---------------------------------------------------------------------------
alter table public.shipments
  add column if not exists quote_type text not null default 'estimated_straight_line'
    check (quote_type in ('estimated_straight_line', 'carrier_actual_quote')),
  add column if not exists actual_quote_vnd numeric(14, 0)
    check (actual_quote_vnd is null or actual_quote_vnd >= 0),
  add column if not exists pickup_stops_count int not null default 1
    check (pickup_stops_count between 1 and 50),
  add column if not exists cargo_volume_m3 numeric(10, 2)
    check (cargo_volume_m3 is null or cargo_volume_m3 >= 0);

drop function if exists public.upsert_shipment(uuid, text, text, text, numeric, text, numeric, text);

create function public.upsert_shipment(
  p_order_item_id uuid,
  p_carrier_name text,
  p_tracking_code text,
  p_vehicle_class text,
  p_distance_km numeric,
  p_distance_method text,
  p_cost_vnd numeric,
  p_status text default 'scheduled',
  p_quote_type text default 'estimated_straight_line',
  p_actual_quote_vnd numeric default null,
  p_pickup_stops_count int default 1,
  p_cargo_volume_m3 numeric default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_allowed boolean;
  v_id uuid;
  v_quote_type text := coalesce(p_quote_type, 'estimated_straight_line');
  v_stops int := coalesce(p_pickup_stops_count, 1);
begin
  if v_uid is null or public.my_role() is null then raise exception 'AUTH_REQUIRED'; end if;
  if v_quote_type not in ('estimated_straight_line', 'carrier_actual_quote') then
    raise exception 'INVALID_QUOTE_TYPE';
  end if;
  if v_stops not between 1 and 50 then
    raise exception 'INVALID_STOPS_COUNT';
  end if;
  if p_actual_quote_vnd is not null and p_actual_quote_vnd < 0 then
    raise exception 'INVALID_QUOTE_AMOUNT';
  end if;
  if p_cargo_volume_m3 is not null and p_cargo_volume_m3 < 0 then
    raise exception 'INVALID_VOLUME';
  end if;

  select exists (
    select 1 from public.order_items i
    left join public.listings l on l.id = i.listing_id
    where i.id = p_order_item_id and (
      i.farmer_id = v_uid
      or (l.organization_id is not null and public.has_org_role(l.organization_id, array['owner', 'admin', 'logistics_operator']))
      or public.is_admin()
    )
  ) into v_allowed;
  if not v_allowed then raise exception 'FORBIDDEN'; end if;

  insert into public.shipments (
    order_item_id, carrier_name, tracking_code, vehicle_class,
    estimated_distance_km, distance_method, estimated_cost_vnd, status,
    quote_type, actual_quote_vnd, pickup_stops_count, cargo_volume_m3, created_by
  ) values (
    p_order_item_id, nullif(trim(coalesce(p_carrier_name, '')), ''),
    nullif(trim(coalesce(p_tracking_code, '')), ''), coalesce(p_vehicle_class, 'truck_2_5t'),
    p_distance_km, coalesce(p_distance_method, 'haversine_straight_line'),
    p_cost_vnd, coalesce(p_status, 'scheduled'),
    v_quote_type, p_actual_quote_vnd, v_stops, p_cargo_volume_m3, v_uid
  ) on conflict (order_item_id) do update set
    carrier_name = excluded.carrier_name,
    tracking_code = excluded.tracking_code,
    vehicle_class = excluded.vehicle_class,
    estimated_distance_km = excluded.estimated_distance_km,
    distance_method = excluded.distance_method,
    estimated_cost_vnd = excluded.estimated_cost_vnd,
    status = excluded.status,
    quote_type = excluded.quote_type,
    actual_quote_vnd = excluded.actual_quote_vnd,
    pickup_stops_count = excluded.pickup_stops_count,
    cargo_volume_m3 = excluded.cargo_volume_m3
  returning id into v_id;

  insert into public.shipment_events (shipment_id, status, note, actor_id)
  values (v_id, coalesce(p_status, 'scheduled'), 'Shipment updated', v_uid);
  return v_id;
end;
$$;

revoke all on function public.upsert_shipment(uuid, text, text, text, numeric, text, numeric, text, text, numeric, int, numeric) from public, anon;
grant execute on function public.upsert_shipment(uuid, text, text, text, numeric, text, numeric, text, text, numeric, int, numeric) to authenticated;

-- ---------------------------------------------------------------------------
-- B. Multi-Farmer Consolidation Plans
-- ---------------------------------------------------------------------------
create table public.consolidation_plans (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references public.users (id) on delete cascade,
  buyer_org_id uuid references public.organizations (id) on delete set null,
  category_id uuid references public.categories (id) on delete set null,
  title text not null check (char_length(trim(title)) between 3 and 150),
  target_kg numeric(14, 2) not null check (target_kg > 0),
  allocated_kg numeric(14, 2) not null check (allocated_kg >= 0),
  shortfall_kg numeric(14, 2) not null check (shortfall_kg >= 0),
  estimated_material_vnd numeric(14, 0) not null check (estimated_material_vnd >= 0),
  estimated_logistics_vnd numeric(14, 0) check (estimated_logistics_vnd is null or estimated_logistics_vnd >= 0),
  estimated_handling_vnd numeric(14, 0) not null default 0 check (estimated_handling_vnd >= 0),
  estimated_total_vnd numeric(14, 0) not null check (estimated_total_vnd >= 0),
  delivery_region text check (delivery_region is null or char_length(delivery_region) <= 120),
  status text not null default 'draft' check (status in ('draft', 'ordered', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index consolidation_plans_buyer_idx on public.consolidation_plans (buyer_id, created_at desc);
create trigger consolidation_plans_touch before update on public.consolidation_plans
  for each row execute function public.touch_updated_at();

create table public.consolidation_plan_items (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.consolidation_plans (id) on delete cascade,
  listing_id uuid not null references public.listings (id) on delete restrict,
  farmer_id uuid not null references public.users (id),
  allocated_qty int not null check (allocated_qty between 1 and 100000),
  allocated_kg numeric(14, 2) not null check (allocated_kg > 0),
  unit_price_vnd numeric(14, 0) not null check (unit_price_vnd > 0),
  line_total_vnd numeric(14, 0) not null check (line_total_vnd > 0),
  unique (plan_id, listing_id)
);
create index consolidation_plan_items_plan_idx on public.consolidation_plan_items (plan_id);

alter table public.consolidation_plans enable row level security;
alter table public.consolidation_plan_items enable row level security;

revoke all on public.consolidation_plans, public.consolidation_plan_items from public, anon, authenticated;
grant select on public.consolidation_plans, public.consolidation_plan_items to authenticated;

create policy consolidation_plans_read on public.consolidation_plans for select to authenticated
  using (buyer_id = (select auth.uid()) or public.is_admin());

create policy consolidation_plan_items_read on public.consolidation_plan_items for select to authenticated
  using (
    exists (
      select 1 from public.consolidation_plans p
      where p.id = plan_id and (p.buyer_id = (select auth.uid()) or public.is_admin())
    )
  );

create function public.save_consolidation_plan(
  p_title text,
  p_category_id uuid,
  p_target_kg numeric,
  p_delivery_region text,
  p_logistics_vnd numeric,
  p_handling_vnd numeric,
  p_items jsonb
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_user public.users;
  v_plan_id uuid;
  v_seen uuid[] := '{}';
  v_elem jsonb;
  v_listing_id uuid;
  v_qty int;
  l record;
  v_weight numeric;
  v_item_kg numeric;
  v_unit_price numeric;
  v_line_total numeric;
  v_allocated_kg numeric := 0;
  v_material_vnd numeric := 0;
  v_logistics numeric := case when p_logistics_vnd is null then null else greatest(0, round(p_logistics_vnd, 0)) end;
  v_handling numeric := greatest(0, round(coalesce(p_handling_vnd, 0), 0));
  v_shortfall numeric;
  v_total numeric;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  select * into v_user from public.users where id = v_uid;
  if not found or v_user.is_locked or v_user.deleted_at is not null then
    raise exception 'ACCOUNT_LOCKED';
  end if;
  if char_length(trim(coalesce(p_title, ''))) not between 3 and 150 then
    raise exception 'INVALID_PLAN_TITLE';
  end if;
  if p_target_kg is null or p_target_kg <= 0 then
    raise exception 'INVALID_TARGET_KG';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 30 then
    raise exception 'EMPTY_PLAN';
  end if;

  -- Check duplicates upfront before inserting
  for v_elem in select * from jsonb_array_elements(p_items) loop
    v_listing_id := (v_elem ->> 'listing_id')::uuid;
    if v_listing_id is null then raise exception 'INVALID_LISTING'; end if;
    if v_listing_id = any (v_seen) then raise exception 'DUPLICATE_ALLOCATION'; end if;
    v_seen := v_seen || v_listing_id;
  end loop;

  insert into public.consolidation_plans (
    buyer_id, category_id, title, target_kg, allocated_kg, shortfall_kg,
    estimated_material_vnd, estimated_logistics_vnd, estimated_handling_vnd,
    estimated_total_vnd, delivery_region, status
  ) values (
    v_uid, p_category_id, trim(p_title), round(p_target_kg, 2), 0, round(p_target_kg, 2),
    0, v_logistics, v_handling, coalesce(v_logistics, 0) + v_handling,
    nullif(trim(coalesce(p_delivery_region, '')), ''), 'draft'
  ) returning id into v_plan_id;

  for v_elem in select * from jsonb_array_elements(p_items) loop
    v_listing_id := (v_elem ->> 'listing_id')::uuid;
    v_qty := (v_elem ->> 'allocated_qty')::int;
    if v_qty is null or v_qty not between 1 and 100000 then
      raise exception 'INVALID_QUANTITY';
    end if;

    select id, farmer_id, price, unit, stock, status, category_id, min_order_qty, bulk_tiers
      into l
    from public.listings
    where id = v_listing_id
    for update;

    if not found or l.status <> 'active' then raise exception 'LISTING_UNAVAILABLE:%', v_listing_id; end if;
    if l.farmer_id = v_uid then raise exception 'OWN_LISTING:%', v_listing_id; end if;
    if v_qty < l.min_order_qty then raise exception 'MIN_ORDER_QTY:%:%', v_listing_id, l.min_order_qty; end if;
    if l.stock < v_qty then raise exception 'OUT_OF_STOCK:%', v_listing_id; end if;

    v_weight := coalesce(public.unit_weight_kg(l.category_id, l.unit), 1);
    v_item_kg := round(v_qty * v_weight, 2);
    v_unit_price := public.effective_unit_price(l.price, l.bulk_tiers, v_qty);
    v_line_total := round(v_unit_price * v_qty, 0);

    insert into public.consolidation_plan_items (
      plan_id, listing_id, farmer_id, allocated_qty, allocated_kg, unit_price_vnd, line_total_vnd
    ) values (
      v_plan_id, l.id, l.farmer_id, v_qty, v_item_kg, v_unit_price, v_line_total
    );

    v_allocated_kg := v_allocated_kg + v_item_kg;
    v_material_vnd := v_material_vnd + v_line_total;
  end loop;

  v_shortfall := greatest(0, round(p_target_kg - v_allocated_kg, 2));
  v_total := v_material_vnd + coalesce(v_logistics, 0) + v_handling;

  update public.consolidation_plans set
    allocated_kg = round(v_allocated_kg, 2),
    shortfall_kg = v_shortfall,
    estimated_material_vnd = v_material_vnd,
    estimated_total_vnd = v_total
  where id = v_plan_id;

  return v_plan_id;
end;
$$;

revoke all on function public.save_consolidation_plan(text, uuid, numeric, text, numeric, numeric, jsonb) from public, anon;
grant execute on function public.save_consolidation_plan(text, uuid, numeric, text, numeric, numeric, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- C. Seasonal Supply Forecasts
-- ---------------------------------------------------------------------------
create table public.seasonal_supply_forecasts (
  id uuid primary key default gen_random_uuid(),
  farmer_id uuid not null references public.users (id) on delete cascade,
  organization_id uuid references public.organizations (id) on delete set null,
  category_id uuid references public.categories (id) on delete set null,
  title text not null check (char_length(trim(title)) between 3 and 150),
  region text not null check (char_length(trim(region)) between 2 and 100),
  area_lat numeric(5, 1) check (area_lat is null or area_lat between 8 and 23.5),
  area_lng numeric(5, 1) check (area_lng is null or area_lng between 102 and 117),
  harvest_month_start int not null check (harvest_month_start between 1 and 12),
  harvest_month_end int not null check (harvest_month_end between 1 and 12),
  season_label text check (season_label is null or char_length(season_label) <= 80),
  projected_kg numeric(14, 2) not null check (projected_kg > 0),
  data_status text not null default 'projected' check (data_status in ('declared', 'projected', 'confirmed')),
  notes text check (notes is null or char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index seasonal_forecasts_region_idx on public.seasonal_supply_forecasts (region, harvest_month_start);
create trigger seasonal_forecasts_touch before update on public.seasonal_supply_forecasts
  for each row execute function public.touch_updated_at();

alter table public.seasonal_supply_forecasts enable row level security;
revoke all on public.seasonal_supply_forecasts from public, anon, authenticated;
grant select on public.seasonal_supply_forecasts to anon, authenticated;
grant delete on public.seasonal_supply_forecasts to authenticated;

create policy seasonal_forecasts_public_read on public.seasonal_supply_forecasts
  for select to anon, authenticated using (true);
create policy seasonal_forecasts_owner_delete on public.seasonal_supply_forecasts
  for delete to authenticated
  using (farmer_id = (select auth.uid()) or public.is_admin());

create function public.create_seasonal_forecast(
  p_title text,
  p_category_id uuid,
  p_region text,
  p_lat double precision,
  p_lng double precision,
  p_month_start int,
  p_month_end int,
  p_season_label text,
  p_projected_kg numeric,
  p_data_status text default 'projected',
  p_notes text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_status text := coalesce(p_data_status, 'projected');
  v_id uuid;
begin
  if v_uid is null or coalesce(public.my_role(), '') not in ('farmer', 'admin') then
    raise exception 'FORBIDDEN';
  end if;
  if v_status not in ('declared', 'projected', 'confirmed') then
    raise exception 'INVALID_DATA_STATUS';
  end if;
  if v_status = 'confirmed' and not public.is_admin() then
    raise exception 'FORBIDDEN';
  end if;
  if char_length(trim(coalesce(p_title, ''))) not between 3 and 150 then
    raise exception 'INVALID_TITLE';
  end if;
  if char_length(trim(coalesce(p_region, ''))) not between 2 and 100 then
    raise exception 'INVALID_REGION';
  end if;
  if p_month_start is null or p_month_start not between 1 and 12
     or p_month_end is null or p_month_end not between 1 and 12 then
    raise exception 'INVALID_MONTH';
  end if;
  if p_projected_kg is null or p_projected_kg <= 0 then
    raise exception 'INVALID_QUANTITY';
  end if;
  if (p_lat is null) <> (p_lng is null)
     or (p_lat is not null and (p_lat not between 8 and 23.5 or p_lng not between 102 and 117)) then
    raise exception 'INVALID_LOCATION';
  end if;

  insert into public.seasonal_supply_forecasts (
    farmer_id, category_id, title, region, area_lat, area_lng,
    harvest_month_start, harvest_month_end, season_label,
    projected_kg, data_status, notes
  ) values (
    v_uid, p_category_id, trim(p_title), trim(p_region),
    case when p_lat is null then null else round(p_lat::numeric, 1) end,
    case when p_lng is null then null else round(p_lng::numeric, 1) end,
    p_month_start, p_month_end, nullif(trim(coalesce(p_season_label, '')), ''),
    round(p_projected_kg, 2), v_status, nullif(trim(coalesce(p_notes, '')), '')
  ) returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.create_seasonal_forecast(text, uuid, text, double precision, double precision, int, int, text, numeric, text, text) from public, anon;
grant execute on function public.create_seasonal_forecast(text, uuid, text, double precision, double precision, int, int, text, numeric, text, text) to authenticated;
