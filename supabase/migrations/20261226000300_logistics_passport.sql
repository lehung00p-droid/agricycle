-- AgriCycle · Mega-Batch B3 · Geospatial & Logistics Intelligence (Module C)
-- + Traceability & Digital Material Passport Hash-Chained Ledger (Module D)
-- Strictly additive. PGlite + PostgreSQL 16 + Supabase compatible (see ADR #14/#15 in docs/DECISIONS.md).

-- ---------------------------------------------------------------------------
-- 1. Collection Hubs & Shipments
-- ---------------------------------------------------------------------------
create table public.collection_hubs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations (id) on delete set null,
  created_by uuid not null references public.users (id),
  name text not null check (char_length(trim(name)) between 2 and 120),
  region text not null check (char_length(trim(region)) between 2 and 100),
  area_lat numeric(5, 1) not null check (area_lat between 8 and 23.5),
  area_lng numeric(5, 1) not null check (area_lng between 102 and 117),
  capacity_tons numeric(12, 2) check (capacity_tons is null or capacity_tons > 0),
  accepted_categories text[] not null default '{}',
  verified boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index collection_hubs_region_idx on public.collection_hubs (region, verified);
create trigger collection_hubs_touch before update on public.collection_hubs
  for each row execute function public.touch_updated_at();

create table public.shipments (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid not null unique references public.order_items (id) on delete cascade,
  carrier_name text check (carrier_name is null or char_length(trim(carrier_name)) <= 120),
  tracking_code text check (tracking_code is null or char_length(trim(tracking_code)) <= 80),
  vehicle_class text not null default 'truck_2_5t'
    check (vehicle_class in ('motorbike', 'van_1t', 'truck_2_5t', 'truck_8t', 'container_20t')),
  estimated_distance_km numeric(10, 2) check (estimated_distance_km is null or estimated_distance_km >= 0),
  distance_method text not null default 'haversine_straight_line'
    check (distance_method in ('haversine_straight_line', 'road_route')),
  estimated_cost_vnd numeric(14, 0) check (estimated_cost_vnd is null or estimated_cost_vnd >= 0),
  status text not null default 'scheduled'
    check (status in ('scheduled', 'picked_up', 'in_transit', 'delivered', 'exception')),
  created_by uuid not null references public.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger shipments_touch before update on public.shipments
  for each row execute function public.touch_updated_at();

create table public.shipment_events (
  id uuid primary key default gen_random_uuid(),
  shipment_id uuid not null references public.shipments (id) on delete cascade,
  status text not null check (status in ('scheduled', 'picked_up', 'in_transit', 'delivered', 'exception')),
  location_note text check (location_note is null or char_length(location_note) <= 200),
  note text check (note is null or char_length(note) <= 500),
  actor_id uuid not null references public.users (id),
  occurred_at timestamptz not null default clock_timestamp()
);
create index shipment_events_idx on public.shipment_events (shipment_id, occurred_at);

create function public.prevent_shipment_event_mutation() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'CUSTODY_IMMUTABLE';
end;
$$;
create trigger shipment_events_immutable before update or delete on public.shipment_events
  for each row execute function public.prevent_shipment_event_mutation();

-- ---------------------------------------------------------------------------
-- 2. Material Batches & SHA-256 Hash-Chained Custody Events
-- ---------------------------------------------------------------------------
create table public.material_batches (
  id uuid primary key default gen_random_uuid(),
  batch_code text not null unique check (batch_code ~ '^AGC-[0-9]{8}-[A-Z0-9]{6}$'),
  listing_id uuid references public.listings (id) on delete set null,
  farmer_id uuid not null references public.users (id),
  organization_id uuid references public.organizations (id) on delete set null,
  category_id uuid references public.categories (id) on delete set null,
  harvest_date date not null,
  origin_region text not null check (char_length(trim(origin_region)) between 2 and 100),
  quantity_kg numeric(14, 2) not null check (quantity_kg > 0),
  moisture_pct numeric(5, 2) check (moisture_pct is null or moisture_pct between 0 and 100),
  quality_grade text check (quality_grade is null or char_length(quality_grade) <= 40),
  reuse_pathway text check (reuse_pathway is null or char_length(reuse_pathway) <= 120),
  status text not null default 'collected'
    check (status in ('collected', 'listed', 'in_transit', 'delivered', 'processed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index material_batches_farmer_idx on public.material_batches (farmer_id, created_at desc);
create index material_batches_listing_idx on public.material_batches (listing_id) where listing_id is not null;
create trigger material_batches_touch before update on public.material_batches
  for each row execute function public.touch_updated_at();

create table public.batch_custody_events (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.material_batches (id) on delete cascade,
  seq int not null check (seq >= 1),
  event_type text not null check (event_type in (
    'harvested', 'collected', 'quality_checked', 'ordered', 'dispatched', 'delivered', 'processed'
  )),
  actor_id uuid not null references public.users (id),
  order_item_id uuid references public.order_items (id) on delete set null,
  shipment_id uuid references public.shipments (id) on delete set null,
  location_region text check (location_region is null or char_length(location_region) <= 120),
  details jsonb not null default '{}'::jsonb,
  prev_hash text not null,
  event_hash text not null check (event_hash ~ '^[a-f0-9]{64}$'),
  occurred_at timestamptz not null default clock_timestamp(),
  unique (batch_id, seq)
);
create index custody_events_batch_idx on public.batch_custody_events (batch_id, seq);

create function public.prevent_custody_mutation() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'CUSTODY_IMMUTABLE';
end;
$$;
create trigger custody_immutable before update or delete on public.batch_custody_events
  for each row execute function public.prevent_custody_mutation();

create function public.compute_custody_hash(
  p_prev text, p_seq int, p_type text, p_batch uuid, p_region text, p_details jsonb
) returns text language sql immutable set search_path = '' as $$
  select encode(extensions.digest(
    convert_to(
      coalesce(p_prev, 'GENESIS') || '|' || p_seq::text || '|' || p_type || '|' || p_batch::text || '|'
      || coalesce(p_region, '') || '|' || coalesce(p_details::text, '{}'),
      'UTF8'
    ),
    'sha256'
  ), 'hex');
$$;

-- Helper: can caller access privileged shipment/batch data?
create function public.can_access_shipment(p_item uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.my_role() is not null and exists (
    select 1 from public.order_items i
    join public.orders o on o.id = i.order_id
    left join public.listings l on l.id = i.listing_id
    where i.id = p_item and (
      i.farmer_id = auth.uid()
      or o.buyer_id = auth.uid()
      or (l.organization_id is not null and public.has_org_role(l.organization_id, array['owner', 'admin', 'logistics_operator', 'sales_manager']))
      or public.is_admin()
    )
  );
$$;

-- RLS & Privileges
alter table public.collection_hubs enable row level security;
alter table public.shipments enable row level security;
alter table public.shipment_events enable row level security;
alter table public.material_batches enable row level security;
alter table public.batch_custody_events enable row level security;

revoke all on public.collection_hubs, public.shipments, public.shipment_events,
  public.material_batches, public.batch_custody_events from public, anon, authenticated;

grant select on public.collection_hubs to anon, authenticated;
grant insert on public.collection_hubs to authenticated;
grant select on public.shipments, public.shipment_events,
  public.material_batches, public.batch_custody_events to authenticated;

create policy hubs_public_read on public.collection_hubs for select to anon, authenticated using (true);
create policy hubs_insert on public.collection_hubs for insert to authenticated
  with check (
    public.my_role() in ('farmer', 'admin')
    and created_by = (select auth.uid())
    and verified = false
    and (organization_id is null or public.has_org_role(organization_id, array['owner', 'admin', 'logistics_operator']))
  );

create policy shipments_read on public.shipments for select to authenticated
  using (public.can_access_shipment(order_item_id));
create policy shipment_events_read on public.shipment_events for select to authenticated
  using (exists (select 1 from public.shipments s where s.id = shipment_id and public.can_access_shipment(s.order_item_id)));

create policy batches_read on public.material_batches for select to authenticated
  using (
    farmer_id = (select auth.uid())
    or (organization_id is not null and public.is_org_member(organization_id))
    or public.is_admin()
    or exists (
      select 1 from public.batch_custody_events e
      join public.order_items i on i.id = e.order_item_id
      join public.orders o on o.id = i.order_id
      where e.batch_id = material_batches.id and o.buyer_id = (select auth.uid())
    )
  );
create policy custody_read on public.batch_custody_events for select to authenticated
  using (exists (select 1 from public.material_batches b where b.id = batch_id));

-- ---------------------------------------------------------------------------
-- 3. Shipment RPCs
-- ---------------------------------------------------------------------------
create function public.upsert_shipment(
  p_order_item_id uuid, p_carrier_name text, p_tracking_code text,
  p_vehicle_class text, p_distance_km numeric, p_distance_method text,
  p_cost_vnd numeric, p_status text default 'scheduled'
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_allowed boolean;
  v_id uuid;
begin
  if v_uid is null or public.my_role() is null then raise exception 'AUTH_REQUIRED'; end if;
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
    estimated_distance_km, distance_method, estimated_cost_vnd, status, created_by
  ) values (
    p_order_item_id, nullif(trim(coalesce(p_carrier_name, '')), ''),
    nullif(trim(coalesce(p_tracking_code, '')), ''), coalesce(p_vehicle_class, 'truck_2_5t'),
    p_distance_km, coalesce(p_distance_method, 'haversine_straight_line'),
    p_cost_vnd, coalesce(p_status, 'scheduled'), v_uid
  ) on conflict (order_item_id) do update set
    carrier_name = excluded.carrier_name,
    tracking_code = excluded.tracking_code,
    vehicle_class = excluded.vehicle_class,
    estimated_distance_km = excluded.estimated_distance_km,
    distance_method = excluded.distance_method,
    estimated_cost_vnd = excluded.estimated_cost_vnd,
    status = excluded.status
  returning id into v_id;

  insert into public.shipment_events (shipment_id, status, note, actor_id)
  values (v_id, coalesce(p_status, 'scheduled'), 'Shipment updated', v_uid);
  return v_id;
end;
$$;

create function public.add_shipment_event(
  p_shipment_id uuid, p_status text, p_location_note text default null, p_note text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  s public.shipments;
  v_id uuid;
begin
  if v_uid is null or public.my_role() is null then raise exception 'AUTH_REQUIRED'; end if;
  select * into s from public.shipments where id = p_shipment_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if not public.can_access_shipment(s.order_item_id) then raise exception 'FORBIDDEN'; end if;
  update public.shipments set status = p_status where id = s.id;
  insert into public.shipment_events (shipment_id, status, location_note, note, actor_id)
  values (s.id, p_status, nullif(trim(coalesce(p_location_note, '')), ''), nullif(trim(coalesce(p_note, '')), ''), v_uid)
  returning id into v_id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Material Batch & Passport RPCs
-- ---------------------------------------------------------------------------
create function public.create_material_batch(
  p_origin_region text, p_harvest_date date, p_quantity_kg numeric,
  p_category_id uuid default null, p_listing_id uuid default null,
  p_organization_id uuid default null, p_moisture_pct numeric default null,
  p_quality_grade text default null, p_reuse_pathway text default null
) returns table (id uuid, batch_code text) language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
  v_code text;
  v_hash text;
  v_details jsonb;
begin
  if v_uid is null or coalesce(public.my_role(), '') not in ('farmer', 'admin') then
    raise exception 'FORBIDDEN';
  end if;
  if p_organization_id is not null and not (public.has_org_role(p_organization_id, array['owner', 'admin', 'sales_manager', 'logistics_operator']) or public.is_admin()) then
    raise exception 'FORBIDDEN';
  end if;
  v_code := 'AGC-' || to_char(p_harvest_date, 'YYYYMMDD') || '-' || upper(left(replace(gen_random_uuid()::text, '-', ''), 6));

  insert into public.material_batches (
    batch_code, listing_id, farmer_id, organization_id, category_id,
    harvest_date, origin_region, quantity_kg, moisture_pct, quality_grade, reuse_pathway, status
  ) values (
    v_code, p_listing_id, v_uid, p_organization_id, p_category_id,
    p_harvest_date, trim(p_origin_region), p_quantity_kg, p_moisture_pct,
    nullif(trim(coalesce(p_quality_grade, '')), ''),
    nullif(trim(coalesce(p_reuse_pathway, '')), ''),
    case when p_listing_id is not null then 'listed' else 'collected' end
  ) returning material_batches.id into v_id;

  v_details := jsonb_build_object('quantity_kg', p_quantity_kg, 'moisture_pct', p_moisture_pct);
  v_hash := public.compute_custody_hash('GENESIS', 1, 'collected', v_id, trim(p_origin_region), v_details);

  insert into public.batch_custody_events (batch_id, seq, event_type, actor_id, location_region, details, prev_hash, event_hash)
  values (v_id, 1, 'collected', v_uid, trim(p_origin_region), v_details, 'GENESIS', v_hash);

  return query select v_id, v_code;
end;
$$;

create function public.append_custody_event(
  p_batch_id uuid, p_event_type text, p_location_region text default null,
  p_details jsonb default '{}'::jsonb, p_order_item_id uuid default null, p_shipment_id uuid default null
) returns text language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  b public.material_batches;
  v_prev_seq int;
  v_prev_hash text;
  v_next_seq int;
  v_hash text;
  v_allowed boolean := false;
  v_new_status text;
begin
  if v_uid is null or public.my_role() is null then raise exception 'AUTH_REQUIRED'; end if;
  select * into b from public.material_batches where id = p_batch_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;

  if b.farmer_id = v_uid
     or (b.organization_id is not null and public.has_org_role(b.organization_id, array['owner', 'admin', 'sales_manager', 'logistics_operator']))
     or public.is_admin() then
    v_allowed := true;
  elsif p_event_type = 'delivered' and exists (
    select 1 from public.batch_custody_events e
    join public.order_items i on i.id = e.order_item_id
    join public.orders o on o.id = i.order_id
    where e.batch_id = b.id and o.buyer_id = v_uid
  ) then
    v_allowed := true;
  end if;
  if not v_allowed then raise exception 'FORBIDDEN'; end if;

  select seq, event_hash into v_prev_seq, v_prev_hash
  from public.batch_custody_events where batch_id = b.id order by seq desc limit 1;
  v_next_seq := coalesce(v_prev_seq, 0) + 1;
  v_prev_hash := coalesce(v_prev_hash, 'GENESIS');
  v_hash := public.compute_custody_hash(v_prev_hash, v_next_seq, p_event_type, b.id, p_location_region, coalesce(p_details, '{}'::jsonb));

  insert into public.batch_custody_events (
    batch_id, seq, event_type, actor_id, order_item_id, shipment_id,
    location_region, details, prev_hash, event_hash
  ) values (
    b.id, v_next_seq, p_event_type, v_uid, p_order_item_id, p_shipment_id,
    nullif(trim(coalesce(p_location_region, '')), ''), coalesce(p_details, '{}'::jsonb), v_prev_hash, v_hash
  );

  v_new_status := case p_event_type
    when 'dispatched' then 'in_transit'
    when 'delivered' then 'delivered'
    when 'processed' then 'processed'
    else b.status
  end;
  if v_new_status <> b.status then
    update public.material_batches set status = v_new_status where id = b.id;
  end if;
  return v_hash;
end;
$$;

-- Permission-tiered Digital Material Passport RPC (public QR summary vs privileged chain-of-custody)
create function public.get_material_passport(p_batch_code text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  b public.material_batches;
  v_cat text;
  v_co2 numeric := 0;
  v_privileged boolean := false;
  v_valid boolean := true;
  v_expected_prev text := 'GENESIS';
  v_expected_seq int := 1;
  v_ev record;
  v_events jsonb := '[]'::jsonb;
begin
  select * into b from public.material_batches where batch_code = upper(trim(coalesce(p_batch_code, '')));
  if not found then return null; end if;

  select name into v_cat from public.categories where id = b.category_id;

  if v_uid is not null and public.my_role() is not null then
    v_privileged := b.farmer_id = v_uid
      or (b.organization_id is not null and public.is_org_member(b.organization_id))
      or public.is_admin()
      or exists (
        select 1 from public.batch_custody_events e
        join public.order_items i on i.id = e.order_item_id
        join public.orders o on o.id = i.order_id
        where e.batch_id = b.id and o.buyer_id = v_uid
      );
  end if;

  for v_ev in
    select seq, event_type, location_region, details, prev_hash, event_hash, occurred_at, order_item_id, shipment_id
    from public.batch_custody_events
    where batch_id = b.id
    order by seq asc
  loop
    if v_ev.seq <> v_expected_seq
       or v_ev.prev_hash <> v_expected_prev
       or v_ev.event_hash <> public.compute_custody_hash(v_ev.prev_hash, v_ev.seq, v_ev.event_type, b.id, v_ev.location_region, v_ev.details) then
      v_valid := false;
    end if;
    v_expected_prev := v_ev.event_hash;
    v_expected_seq := v_ev.seq + 1;

    v_events := v_events || jsonb_build_object(
      'seq', v_ev.seq,
      'event_type', v_ev.event_type,
      'location_region', v_ev.location_region,
      'occurred_at', v_ev.occurred_at,
      'hash_short', left(v_ev.event_hash, 12),
      'details', case when v_privileged then v_ev.details else '{}'::jsonb end,
      'order_item_id', case when v_privileged then v_ev.order_item_id else null end,
      'shipment_id', case when v_privileged then v_ev.shipment_id else null end
    );
  end loop;

  -- Sum estimated CO2e strictly from completed linked order items
  select coalesce(sum(i.co2e_kg), 0) into v_co2
  from public.order_items i
  where i.status = 'completed' and i.id in (
    select distinct e.order_item_id from public.batch_custody_events e
    where e.batch_id = b.id and e.order_item_id is not null
  );

  return jsonb_build_object(
    'batch_code', b.batch_code,
    'category_name', v_cat,
    'harvest_date', b.harvest_date,
    'origin_region', b.origin_region,
    'quantity_kg', b.quantity_kg,
    'moisture_pct', b.moisture_pct,
    'quality_grade', b.quality_grade,
    'reuse_pathway', b.reuse_pathway,
    'status', b.status,
    'estimated_co2e_kg', v_co2,
    'chain_valid', v_valid,
    'privileged', v_privileged,
    'events', v_events
  );
end;
$$;

-- Grants
revoke all on function public.compute_custody_hash(text, int, text, uuid, text, jsonb),
  public.can_access_shipment(uuid),
  public.upsert_shipment(uuid, text, text, text, numeric, text, numeric, text),
  public.add_shipment_event(uuid, text, text, text),
  public.create_material_batch(text, date, numeric, uuid, uuid, uuid, numeric, text, text),
  public.append_custody_event(uuid, text, text, jsonb, uuid, uuid),
  public.get_material_passport(text) from public, anon;

grant execute on function public.can_access_shipment(uuid),
  public.upsert_shipment(uuid, text, text, text, numeric, text, numeric, text),
  public.add_shipment_event(uuid, text, text, text),
  public.create_material_batch(text, date, numeric, uuid, uuid, uuid, numeric, text, text),
  public.append_custody_event(uuid, text, text, jsonb, uuid, uuid) to authenticated;

grant execute on function public.get_material_passport(text) to anon, authenticated;
