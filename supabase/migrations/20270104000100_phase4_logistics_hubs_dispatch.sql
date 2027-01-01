-- AgriCycle · Phase 4 · Logistics, Collection Hubs, Routing Metadata, Freight Quotes, Dispatch & POD
-- Strictly additive. PGlite + PostgreSQL 16 + Supabase compatible.
-- Does NOT alter public.listings or any historical migration (1..24).

-- ---------------------------------------------------------------------------
-- 1. Transport Partners (Carriers), Members & Vehicles (Req 4.1)
-- ---------------------------------------------------------------------------
create table public.carriers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations (id) on delete set null,
  created_by uuid not null references public.users (id),
  name text not null check (char_length(trim(name)) between 2 and 120),
  service_regions text[] not null default '{}',
  accepted_categories text[] not null default '{}',
  operating_hours text check (operating_hours is null or char_length(operating_hours) <= 120),
  verification_status text not null default 'unverified'
    check (verification_status in ('unverified', 'pending', 'verified', 'rejected')),
  verified_by uuid references public.users (id),
  verified_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index carriers_verification_idx on public.carriers (verification_status, active);
create trigger carriers_touch before update on public.carriers
  for each row execute function public.touch_updated_at();

create table public.carrier_members (
  carrier_id uuid not null references public.carriers (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  role text not null check (role in ('transporter', 'dispatcher', 'driver')),
  status text not null default 'active' check (status in ('active', 'inactive')),
  license_note text check (license_note is null or char_length(license_note) <= 120),
  added_by uuid references public.users (id),
  joined_at timestamptz not null default now(),
  primary key (carrier_id, user_id)
);
create index carrier_members_user_idx on public.carrier_members (user_id, status);

create table public.carrier_vehicles (
  id uuid primary key default gen_random_uuid(),
  carrier_id uuid not null references public.carriers (id) on delete cascade,
  plate_code text not null check (char_length(trim(plate_code)) between 4 and 30),
  vehicle_class text not null default 'truck_2_5t'
    check (vehicle_class in ('motorbike', 'van_1t', 'truck_2_5t', 'truck_8t', 'container_20t')),
  max_payload_kg numeric(12, 2) not null check (max_payload_kg > 0),
  max_volume_m3 numeric(10, 2) not null check (max_volume_m3 > 0),
  accepted_categories text[] not null default '{}',
  available boolean not null default true,
  next_available_at timestamptz,
  doc_refs jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (carrier_id, plate_code)
);
create index carrier_vehicles_carrier_idx on public.carrier_vehicles (carrier_id, available);
create trigger carrier_vehicles_touch before update on public.carrier_vehicles
  for each row execute function public.touch_updated_at();

-- Helper: active member check on carrier
create function public.is_carrier_member(p_carrier_id uuid, p_roles text[] default null)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.my_role() is not null and exists (
    select 1 from public.carrier_members m
    where m.carrier_id = p_carrier_id
      and m.user_id = auth.uid()
      and m.status = 'active'
      and (p_roles is null or m.role = any (p_roles))
  );
$$;

-- ---------------------------------------------------------------------------
-- 2. Collection Hubs & Warehouse Inventory / Appointments (Req 4.2)
-- ---------------------------------------------------------------------------
alter table public.collection_hubs
  add column if not exists hub_code text unique,
  add column if not exists coord_precision text not null default 'area_rounded'
    check (coord_precision in ('exact_verified', 'area_rounded', 'estimated', 'unknown')),
  add column if not exists capacity_kg numeric(14, 2)
    check (capacity_kg is null or capacity_kg > 0),
  add column if not exists capacity_m3 numeric(12, 2)
    check (capacity_m3 is null or capacity_m3 > 0),
  add column if not exists current_stock_kg numeric(14, 2) not null default 0
    check (current_stock_kg >= 0),
  add column if not exists operating_hours text
    check (operating_hours is null or char_length(operating_hours) <= 120),
  add column if not exists manager_id uuid references public.users (id) on delete set null,
  add column if not exists hub_status text not null default 'planned'
    check (hub_status in ('demo', 'planned', 'active', 'inactive'));

update public.collection_hubs
set capacity_kg = round(capacity_tons * 1000, 2)
where capacity_kg is null and capacity_tons is not null and capacity_tons > 0;

create table public.hub_inventory_ledger (
  id uuid primary key default gen_random_uuid(),
  hub_id uuid not null references public.collection_hubs (id) on delete cascade,
  direction text not null check (direction in ('in', 'out')),
  quantity_kg numeric(14, 2) not null check (quantity_kg > 0),
  balance_after_kg numeric(14, 2) not null check (balance_after_kg >= 0),
  category_id uuid references public.categories (id) on delete set null,
  batch_code text check (batch_code is null or char_length(batch_code) <= 40),
  note text check (note is null or char_length(note) <= 400),
  actor_id uuid not null references public.users (id),
  occurred_at timestamptz not null default clock_timestamp()
);
create index hub_inventory_ledger_hub_idx on public.hub_inventory_ledger (hub_id, occurred_at desc);

create function public.prevent_hub_ledger_mutation() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'CUSTODY_IMMUTABLE';
end;
$$;
create trigger hub_inventory_ledger_immutable before update or delete on public.hub_inventory_ledger
  for each row execute function public.prevent_hub_ledger_mutation();

create table public.hub_appointments (
  id uuid primary key default gen_random_uuid(),
  hub_id uuid not null references public.collection_hubs (id) on delete cascade,
  requester_id uuid not null references public.users (id),
  direction text not null check (direction in ('dropoff', 'pickup')),
  expected_kg numeric(14, 2) not null check (expected_kg > 0),
  scheduled_start timestamptz not null,
  scheduled_end timestamptz not null,
  status text not null default 'requested'
    check (status in ('requested', 'confirmed', 'completed', 'cancelled')),
  note text check (note is null or char_length(note) <= 400),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (scheduled_end > scheduled_start)
);
create index hub_appointments_hub_idx on public.hub_appointments (hub_id, scheduled_start);
create trigger hub_appointments_touch before update on public.hub_appointments
  for each row execute function public.touch_updated_at();

create function public.can_manage_hub(p_hub_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.my_role() is not null and exists (
    select 1 from public.collection_hubs h
    where h.id = p_hub_id and (
      h.created_by = auth.uid()
      or h.manager_id = auth.uid()
      or (h.organization_id is not null and public.has_org_role(h.organization_id, array['owner', 'admin', 'logistics_operator']))
      or public.is_admin()
    )
  );
$$;

-- ---------------------------------------------------------------------------
-- 3. Freight Quotes, Dispatch Trips, Events & Idempotent POD (Req 4.4, 4.6, 4.7)
-- ---------------------------------------------------------------------------
create table public.freight_quotes (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.users (id),
  carrier_id uuid not null references public.carriers (id) on delete cascade,
  order_item_id uuid references public.order_items (id) on delete set null,
  vehicle_class text not null default 'truck_2_5t'
    check (vehicle_class in ('motorbike', 'van_1t', 'truck_2_5t', 'truck_8t', 'container_20t')),
  distance_km numeric(10, 2) not null check (distance_km >= 0),
  distance_method text not null default 'haversine_straight_line'
    check (distance_method in ('road_route', 'haversine_straight_line')),
  route_provider text check (route_provider is null or char_length(route_provider) <= 60),
  weight_kg numeric(14, 2) not null check (weight_kg > 0),
  volume_m3 numeric(12, 2) not null check (volume_m3 > 0),
  trips_count int not null default 1 check (trips_count >= 1),
  base_fee_vnd numeric(14, 0) not null default 0 check (base_fee_vnd >= 0),
  distance_fee_vnd numeric(14, 0) not null default 0 check (distance_fee_vnd >= 0),
  loading_fee_vnd numeric(14, 0) not null default 0 check (loading_fee_vnd >= 0),
  toll_fee_vnd numeric(14, 0) not null default 0 check (toll_fee_vnd >= 0),
  surcharge_vnd numeric(14, 0) not null default 0 check (surcharge_vnd >= 0),
  total_vnd numeric(14, 0) not null check (total_vnd >= 0),
  assumptions text check (assumptions is null or char_length(assumptions) <= 500),
  valid_until timestamptz not null,
  status text not null default 'quoted' check (status in ('quoted', 'accepted', 'expired', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index freight_quotes_carrier_idx on public.freight_quotes (carrier_id, status);
create trigger freight_quotes_touch before update on public.freight_quotes
  for each row execute function public.touch_updated_at();

create table public.logistics_trips (
  id uuid primary key default gen_random_uuid(),
  trip_code text not null unique,
  quote_id uuid references public.freight_quotes (id) on delete set null,
  order_item_id uuid references public.order_items (id) on delete set null,
  shipment_id uuid references public.shipments (id) on delete set null,
  hub_id uuid references public.collection_hubs (id) on delete set null,
  carrier_id uuid not null references public.carriers (id) on delete restrict,
  vehicle_id uuid not null references public.carrier_vehicles (id) on delete restrict,
  driver_id uuid not null references public.users (id),
  requester_id uuid not null references public.users (id),
  pickup_public_region text not null check (char_length(trim(pickup_public_region)) between 2 and 120),
  pickup_private_address text check (pickup_private_address is null or char_length(pickup_private_address) <= 300),
  dropoff_public_region text not null check (char_length(trim(dropoff_public_region)) between 2 and 120),
  planned_weight_kg numeric(14, 2) not null check (planned_weight_kg > 0),
  planned_volume_m3 numeric(12, 2) not null check (planned_volume_m3 > 0),
  planned_distance_km numeric(10, 2) check (planned_distance_km is null or planned_distance_km >= 0),
  actual_distance_km numeric(10, 2) check (actual_distance_km is null or actual_distance_km >= 0),
  distance_source text not null default 'estimated_haversine'
    check (distance_source in ('estimated_haversine', 'road_provider', 'odometer_verified')),
  actual_weight_kg numeric(14, 2) check (actual_weight_kg is null or actual_weight_kg >= 0),
  actual_cost_vnd numeric(14, 0) check (actual_cost_vnd is null or actual_cost_vnd >= 0),
  pickup_scheduled_at timestamptz not null,
  delivery_deadline_at timestamptz not null,
  status text not null default 'assigned'
    check (status in ('assigned', 'pickup', 'in_transit', 'partial_delivered', 'delivered', 'failed', 'rescheduled')),
  incident_note text check (incident_note is null or char_length(incident_note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (delivery_deadline_at > pickup_scheduled_at)
);
create index logistics_trips_carrier_idx on public.logistics_trips (carrier_id, status);
create index logistics_trips_driver_idx on public.logistics_trips (driver_id, status);
create trigger logistics_trips_touch before update on public.logistics_trips
  for each row execute function public.touch_updated_at();

create table public.trip_events (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.logistics_trips (id) on delete cascade,
  status text not null check (status in ('assigned', 'pickup', 'in_transit', 'partial_delivered', 'delivered', 'failed', 'rescheduled')),
  location_note text check (location_note is null or char_length(location_note) <= 200),
  note text check (note is null or char_length(note) <= 500),
  actor_id uuid not null references public.users (id),
  occurred_at timestamptz not null default clock_timestamp()
);
create index trip_events_trip_idx on public.trip_events (trip_id, occurred_at);

create function public.prevent_trip_event_mutation() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'CUSTODY_IMMUTABLE';
end;
$$;
create trigger trip_events_immutable before update or delete on public.trip_events
  for each row execute function public.prevent_trip_event_mutation();

create table public.trip_pod_proofs (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.logistics_trips (id) on delete cascade,
  idempotency_key text not null check (char_length(trim(idempotency_key)) between 8 and 100),
  actor_id uuid not null references public.users (id),
  weighbridge_kg numeric(14, 2) not null check (weighbridge_kg >= 0),
  accepted_kg numeric(14, 2) not null check (accepted_kg >= 0),
  rejected_kg numeric(14, 2) not null default 0 check (rejected_kg >= 0),
  actual_distance_km numeric(10, 2) check (actual_distance_km is null or actual_distance_km >= 0),
  distance_source text not null default 'odometer_verified'
    check (distance_source in ('road_provider', 'odometer_verified')),
  pod_photo_ref text check (pod_photo_ref is null or char_length(pod_photo_ref) <= 300),
  qr_code_ref text check (qr_code_ref is null or char_length(qr_code_ref) <= 80),
  note text check (note is null or char_length(note) <= 500),
  recorded_at timestamptz not null default clock_timestamp(),
  unique (trip_id, idempotency_key),
  check (accepted_kg + rejected_kg <= weighbridge_kg)
);
create index trip_pod_proofs_trip_idx on public.trip_pod_proofs (trip_id, recorded_at desc);

create function public.can_access_trip(p_trip_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.my_role() is not null and exists (
    select 1 from public.logistics_trips t
    where t.id = p_trip_id and (
      t.driver_id = auth.uid()
      or t.requester_id = auth.uid()
      or public.is_carrier_member(t.carrier_id, array['transporter', 'dispatcher'])
      or (t.order_item_id is not null and public.can_access_shipment(t.order_item_id))
      or public.is_admin()
    )
  );
$$;

-- ---------------------------------------------------------------------------
-- 4. RLS & Privileges
-- ---------------------------------------------------------------------------
alter table public.carriers enable row level security;
alter table public.carrier_members enable row level security;
alter table public.carrier_vehicles enable row level security;
alter table public.hub_inventory_ledger enable row level security;
alter table public.hub_appointments enable row level security;
alter table public.freight_quotes enable row level security;
alter table public.logistics_trips enable row level security;
alter table public.trip_events enable row level security;
alter table public.trip_pod_proofs enable row level security;

revoke all on public.carriers, public.carrier_members, public.carrier_vehicles,
  public.hub_inventory_ledger, public.hub_appointments, public.freight_quotes,
  public.logistics_trips, public.trip_events, public.trip_pod_proofs
  from public, anon, authenticated;

grant select on public.carriers, public.carrier_members, public.carrier_vehicles,
  public.hub_inventory_ledger, public.hub_appointments, public.freight_quotes,
  public.logistics_trips, public.trip_events, public.trip_pod_proofs
  to authenticated;

create policy carriers_read on public.carriers for select to authenticated
  using (
    active = true
    or created_by = (select auth.uid())
    or public.is_carrier_member(id)
    or public.is_admin()
  );

create policy carrier_members_read on public.carrier_members for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.is_carrier_member(carrier_id, array['transporter', 'dispatcher'])
    or public.is_admin()
  );

create policy carrier_vehicles_read on public.carrier_vehicles for select to authenticated
  using (
    available = true
    or public.is_carrier_member(carrier_id)
    or public.is_admin()
  );

create policy hub_ledger_read on public.hub_inventory_ledger for select to authenticated
  using (public.can_manage_hub(hub_id));

create policy hub_appointments_read on public.hub_appointments for select to authenticated
  using (
    requester_id = (select auth.uid())
    or public.can_manage_hub(hub_id)
  );

create policy freight_quotes_read on public.freight_quotes for select to authenticated
  using (
    requester_id = (select auth.uid())
    or public.is_carrier_member(carrier_id, array['transporter', 'dispatcher'])
    or public.is_admin()
  );

create policy logistics_trips_read on public.logistics_trips for select to authenticated
  using (public.can_access_trip(id));

create policy trip_events_read on public.trip_events for select to authenticated
  using (public.can_access_trip(trip_id));

create policy trip_pod_proofs_read on public.trip_pod_proofs for select to authenticated
  using (public.can_access_trip(trip_id));

-- ---------------------------------------------------------------------------
-- 5. RPCs — Carriers & Vehicles
-- ---------------------------------------------------------------------------
create function public.create_carrier_profile(
  p_name text,
  p_service_regions text[] default '{}',
  p_accepted_categories text[] default '{}',
  p_operating_hours text default null,
  p_organization_id uuid default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
begin
  if v_uid is null or public.my_role() is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_organization_id is not null and not (public.has_org_role(p_organization_id, array['owner', 'admin', 'logistics_operator']) or public.is_admin()) then
    raise exception 'FORBIDDEN';
  end if;
  insert into public.carriers (
    organization_id, created_by, name, service_regions, accepted_categories, operating_hours, verification_status
  ) values (
    p_organization_id, v_uid, trim(p_name),
    coalesce(p_service_regions, '{}'), coalesce(p_accepted_categories, '{}'),
    nullif(trim(coalesce(p_operating_hours, '')), ''), 'unverified'
  ) returning id into v_id;

  insert into public.carrier_members (carrier_id, user_id, role, status, added_by)
  values (v_id, v_uid, 'transporter', 'active', v_uid);
  return v_id;
end;
$$;

create function public.add_carrier_member(
  p_carrier_id uuid, p_user_id uuid, p_role text, p_license_note text default null
) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or public.my_role() is null then raise exception 'AUTH_REQUIRED'; end if;
  if not (public.is_carrier_member(p_carrier_id, array['transporter', 'dispatcher']) or public.is_admin()) then
    raise exception 'FORBIDDEN';
  end if;
  if p_role not in ('transporter', 'dispatcher', 'driver') then
    raise exception 'INVALID_ROLE';
  end if;
  insert into public.carrier_members (carrier_id, user_id, role, status, license_note, added_by)
  values (p_carrier_id, p_user_id, p_role, 'active', nullif(trim(coalesce(p_license_note, '')), ''), v_uid)
  on conflict (carrier_id, user_id) do update set
    role = excluded.role,
    status = 'active',
    license_note = excluded.license_note;
end;
$$;

create function public.register_carrier_vehicle(
  p_carrier_id uuid,
  p_plate_code text,
  p_vehicle_class text,
  p_max_payload_kg numeric,
  p_max_volume_m3 numeric,
  p_accepted_categories text[] default '{}'
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
begin
  if v_uid is null or public.my_role() is null then raise exception 'AUTH_REQUIRED'; end if;
  if not (public.is_carrier_member(p_carrier_id, array['transporter', 'dispatcher']) or public.is_admin()) then
    raise exception 'FORBIDDEN';
  end if;
  insert into public.carrier_vehicles (
    carrier_id, plate_code, vehicle_class, max_payload_kg, max_volume_m3, accepted_categories
  ) values (
    p_carrier_id, upper(trim(p_plate_code)), p_vehicle_class, p_max_payload_kg, p_max_volume_m3,
    coalesce(p_accepted_categories, '{}')
  ) returning id into v_id;
  return v_id;
end;
$$;

create function public.admin_verify_carrier(
  p_carrier_id uuid, p_status text, p_note text default null
) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  if p_status not in ('verified', 'rejected', 'pending', 'unverified') then
    raise exception 'INVALID_STATE';
  end if;
  update public.carriers set
    verification_status = p_status,
    verified_by = case when p_status = 'verified' then v_uid else verified_by end,
    verified_at = case when p_status = 'verified' then now() else verified_at end
  where id = p_carrier_id;
  if not found then raise exception 'NOT_FOUND'; end if;
  insert into public.admin_audit_logs (actor_id, action, target_type, target_id, details)
  values (v_uid, 'carrier_verification', 'carrier', p_carrier_id::text, jsonb_build_object('status', p_status, 'note', coalesce(p_note, '')));
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. RPCs — Hub Stock Ledger & Appointments
-- ---------------------------------------------------------------------------
create function public.record_hub_stock_movement(
  p_hub_id uuid,
  p_direction text,
  p_quantity_kg numeric,
  p_category_id uuid default null,
  p_batch_code text default null,
  p_note text default null
) returns numeric language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  h public.collection_hubs;
  v_next numeric(14, 2);
begin
  if v_uid is null or public.my_role() is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_direction not in ('in', 'out') or p_quantity_kg is null or p_quantity_kg <= 0 then
    raise exception 'INVALID_QUANTITY';
  end if;
  select * into h from public.collection_hubs where id = p_hub_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if not public.can_manage_hub(h.id) then raise exception 'FORBIDDEN'; end if;

  if p_direction = 'in' then
    v_next := h.current_stock_kg + p_quantity_kg;
    if h.capacity_kg is not null and v_next > h.capacity_kg then
      raise exception 'HUB_CAPACITY_EXCEEDED';
    end if;
  else
    v_next := h.current_stock_kg - p_quantity_kg;
    if v_next < 0 then
      raise exception 'HUB_STOCK_INSUFFICIENT';
    end if;
  end if;

  update public.collection_hubs set current_stock_kg = v_next where id = h.id;
  insert into public.hub_inventory_ledger (
    hub_id, direction, quantity_kg, balance_after_kg, category_id, batch_code, note, actor_id
  ) values (
    h.id, p_direction, p_quantity_kg, v_next, p_category_id,
    nullif(trim(coalesce(p_batch_code, '')), ''),
    nullif(trim(coalesce(p_note, '')), ''), v_uid
  );
  return v_next;
end;
$$;

create function public.book_hub_appointment(
  p_hub_id uuid,
  p_direction text,
  p_expected_kg numeric,
  p_scheduled_start timestamptz,
  p_scheduled_end timestamptz,
  p_note text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
begin
  if v_uid is null or public.my_role() is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_scheduled_end <= p_scheduled_start then raise exception 'INVALID_DELIVERY_WINDOW'; end if;
  if not exists (select 1 from public.collection_hubs where id = p_hub_id) then raise exception 'NOT_FOUND'; end if;
  insert into public.hub_appointments (
    hub_id, requester_id, direction, expected_kg, scheduled_start, scheduled_end, status, note
  ) values (
    p_hub_id, v_uid, p_direction, p_expected_kg, p_scheduled_start, p_scheduled_end, 'requested',
    nullif(trim(coalesce(p_note, '')), '')
  ) returning id into v_id;
  return v_id;
end;
$$;

create function public.update_hub_appointment_status(
  p_appointment_id uuid, p_status text
) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  a public.hub_appointments;
begin
  if v_uid is null or public.my_role() is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_status not in ('confirmed', 'completed', 'cancelled') then raise exception 'INVALID_STATE'; end if;
  select * into a from public.hub_appointments where id = p_appointment_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if p_status = 'cancelled' then
    if not (a.requester_id = v_uid or public.can_manage_hub(a.hub_id)) then raise exception 'FORBIDDEN'; end if;
  else
    if not public.can_manage_hub(a.hub_id) then raise exception 'FORBIDDEN'; end if;
  end if;
  update public.hub_appointments set status = p_status where id = a.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. RPCs — Quotes, Dispatch Trips & Idempotent POD
-- ---------------------------------------------------------------------------
create function public.create_freight_quote(
  p_carrier_id uuid,
  p_order_item_id uuid,
  p_vehicle_class text,
  p_distance_km numeric,
  p_distance_method text,
  p_route_provider text,
  p_weight_kg numeric,
  p_volume_m3 numeric,
  p_trips_count int,
  p_base_fee_vnd numeric,
  p_distance_fee_vnd numeric,
  p_loading_fee_vnd numeric,
  p_toll_fee_vnd numeric,
  p_surcharge_vnd numeric,
  p_assumptions text,
  p_valid_until timestamptz
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_total numeric(14, 0);
  v_id uuid;
begin
  if v_uid is null or public.my_role() is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_valid_until <= now() then raise exception 'QUOTE_EXPIRED'; end if;
  if not exists (select 1 from public.carriers where id = p_carrier_id) then raise exception 'NOT_FOUND'; end if;
  v_total := coalesce(p_base_fee_vnd, 0) + coalesce(p_distance_fee_vnd, 0)
    + coalesce(p_loading_fee_vnd, 0) + coalesce(p_toll_fee_vnd, 0) + coalesce(p_surcharge_vnd, 0);
  insert into public.freight_quotes (
    requester_id, carrier_id, order_item_id, vehicle_class, distance_km, distance_method,
    route_provider, weight_kg, volume_m3, trips_count, base_fee_vnd, distance_fee_vnd,
    loading_fee_vnd, toll_fee_vnd, surcharge_vnd, total_vnd, assumptions, valid_until, status
  ) values (
    v_uid, p_carrier_id, p_order_item_id, p_vehicle_class, p_distance_km, p_distance_method,
    nullif(trim(coalesce(p_route_provider, '')), ''), p_weight_kg, p_volume_m3, greatest(1, coalesce(p_trips_count, 1)),
    coalesce(p_base_fee_vnd, 0), coalesce(p_distance_fee_vnd, 0), coalesce(p_loading_fee_vnd, 0),
    coalesce(p_toll_fee_vnd, 0), coalesce(p_surcharge_vnd, 0), v_total,
    nullif(trim(coalesce(p_assumptions, '')), ''), p_valid_until, 'quoted'
  ) returning id into v_id;
  return v_id;
end;
$$;

create function public.dispatch_trip(
  p_carrier_id uuid,
  p_vehicle_id uuid,
  p_driver_id uuid,
  p_pickup_public_region text,
  p_pickup_private_address text,
  p_dropoff_public_region text,
  p_planned_weight_kg numeric,
  p_planned_volume_m3 numeric,
  p_planned_distance_km numeric,
  p_distance_source text,
  p_pickup_scheduled_at timestamptz,
  p_delivery_deadline_at timestamptz,
  p_order_item_id uuid default null,
  p_hub_id uuid default null,
  p_quote_id uuid default null
) returns table (id uuid, trip_code text) language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v public.carrier_vehicles;
  q public.freight_quotes;
  v_id uuid;
  v_code text;
begin
  if v_uid is null or public.my_role() is null then raise exception 'AUTH_REQUIRED'; end if;
  if not (public.is_carrier_member(p_carrier_id, array['transporter', 'dispatcher']) or public.is_admin()) then
    raise exception 'FORBIDDEN';
  end if;
  if p_delivery_deadline_at <= p_pickup_scheduled_at then
    raise exception 'INVALID_DELIVERY_WINDOW';
  end if;

  select * into v from public.carrier_vehicles where carrier_vehicles.id = p_vehicle_id and carrier_id = p_carrier_id;
  if not found then raise exception 'NOT_FOUND'; end if;
  if p_planned_weight_kg > v.max_payload_kg then raise exception 'VEHICLE_OVERWEIGHT'; end if;
  if p_planned_volume_m3 > v.max_volume_m3 then raise exception 'VEHICLE_OVERVOLUME'; end if;

  if not exists (
    select 1 from public.carrier_members m
    where m.carrier_id = p_carrier_id and m.user_id = p_driver_id and m.status = 'active'
  ) then
    raise exception 'DRIVER_NOT_MEMBER';
  end if;

  if p_quote_id is not null then
    select * into q from public.freight_quotes where freight_quotes.id = p_quote_id and carrier_id = p_carrier_id;
    if not found then raise exception 'NOT_FOUND'; end if;
    if q.valid_until < now() then raise exception 'QUOTE_EXPIRED'; end if;
    update public.freight_quotes set status = 'accepted' where freight_quotes.id = q.id;
  end if;

  v_code := 'TRP-' || to_char(now() at time zone 'Asia/Ho_Chi_Minh', 'YYYYMMDD') || '-' || upper(left(replace(gen_random_uuid()::text, '-', ''), 6));

  insert into public.logistics_trips (
    trip_code, quote_id, order_item_id, hub_id, carrier_id, vehicle_id, driver_id, requester_id,
    pickup_public_region, pickup_private_address, dropoff_public_region,
    planned_weight_kg, planned_volume_m3, planned_distance_km, distance_source,
    pickup_scheduled_at, delivery_deadline_at, status
  ) values (
    v_code, p_quote_id, p_order_item_id, p_hub_id, p_carrier_id, p_vehicle_id, p_driver_id, v_uid,
    trim(p_pickup_public_region), nullif(trim(coalesce(p_pickup_private_address, '')), ''), trim(p_dropoff_public_region),
    p_planned_weight_kg, p_planned_volume_m3, p_planned_distance_km, coalesce(p_distance_source, 'estimated_haversine'),
    p_pickup_scheduled_at, p_delivery_deadline_at, 'assigned'
  ) returning logistics_trips.id into v_id;

  insert into public.trip_events (trip_id, status, location_note, note, actor_id)
  values (v_id, 'assigned', trim(p_pickup_public_region), 'Trip dispatched', v_uid);

  return query select v_id, v_code;
end;
$$;

create function public.update_trip_status(
  p_trip_id uuid,
  p_status text,
  p_location_note text default null,
  p_note text default null,
  p_new_deadline timestamptz default null
) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  t public.logistics_trips;
begin
  if v_uid is null or public.my_role() is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_status not in ('assigned', 'pickup', 'in_transit', 'partial_delivered', 'delivered', 'failed', 'rescheduled') then
    raise exception 'INVALID_STATE';
  end if;
  select * into t from public.logistics_trips where id = p_trip_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if not (
    t.driver_id = v_uid
    or public.is_carrier_member(t.carrier_id, array['transporter', 'dispatcher'])
    or public.is_admin()
  ) then
    raise exception 'FORBIDDEN';
  end if;
  if p_new_deadline is not null and p_new_deadline <= t.pickup_scheduled_at then
    raise exception 'INVALID_DELIVERY_WINDOW';
  end if;

  update public.logistics_trips set
    status = p_status,
    delivery_deadline_at = coalesce(p_new_deadline, delivery_deadline_at),
    incident_note = case when p_status in ('failed', 'rescheduled') then coalesce(nullif(trim(coalesce(p_note, '')), ''), incident_note) else incident_note end
  where id = t.id;

  insert into public.trip_events (trip_id, status, location_note, note, actor_id)
  values (t.id, p_status, nullif(trim(coalesce(p_location_note, '')), ''), nullif(trim(coalesce(p_note, '')), ''), v_uid);
end;
$$;

create function public.record_trip_pod(
  p_trip_id uuid,
  p_idempotency_key text,
  p_weighbridge_kg numeric,
  p_accepted_kg numeric,
  p_rejected_kg numeric default 0,
  p_actual_distance_km numeric default null,
  p_distance_source text default 'odometer_verified',
  p_pod_photo_ref text default null,
  p_qr_code_ref text default null,
  p_note text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  t public.logistics_trips;
  v_existing uuid;
  v_id uuid;
  v_next_status text;
  v_clean_key text := trim(coalesce(p_idempotency_key, ''));
begin
  if v_uid is null or public.my_role() is null then raise exception 'AUTH_REQUIRED'; end if;
  if char_length(v_clean_key) < 8 then raise exception 'INVALID_IDEMPOTENCY_KEY'; end if;
  if p_accepted_kg < 0 or p_rejected_kg < 0 or p_weighbridge_kg < 0 or (p_accepted_kg + p_rejected_kg) > p_weighbridge_kg then
    raise exception 'INVALID_QUANTITY';
  end if;

  select * into t from public.logistics_trips where id = p_trip_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if not (
    t.driver_id = v_uid
    or public.is_carrier_member(t.carrier_id, array['transporter', 'dispatcher'])
    or public.is_admin()
  ) then
    raise exception 'FORBIDDEN';
  end if;

  -- Idempotency: return existing POD proof on retry without duplicating
  select id into v_existing from public.trip_pod_proofs
  where trip_id = t.id and idempotency_key = v_clean_key;
  if v_existing is not null then
    return v_existing;
  end if;

  insert into public.trip_pod_proofs (
    trip_id, idempotency_key, actor_id, weighbridge_kg, accepted_kg, rejected_kg,
    actual_distance_km, distance_source, pod_photo_ref, qr_code_ref, note
  ) values (
    t.id, v_clean_key, v_uid, p_weighbridge_kg, p_accepted_kg, p_rejected_kg,
    p_actual_distance_km, coalesce(p_distance_source, 'odometer_verified'),
    nullif(trim(coalesce(p_pod_photo_ref, '')), ''),
    nullif(trim(coalesce(p_qr_code_ref, '')), ''),
    nullif(trim(coalesce(p_note, '')), '')
  ) returning id into v_id;

  v_next_status := case
    when p_accepted_kg < t.planned_weight_kg or p_rejected_kg > 0 then 'partial_delivered'
    else 'delivered'
  end;

  update public.logistics_trips set
    status = v_next_status,
    actual_weight_kg = p_accepted_kg,
    actual_distance_km = coalesce(p_actual_distance_km, actual_distance_km),
    distance_source = case when p_actual_distance_km is not null then coalesce(p_distance_source, 'odometer_verified') else distance_source end
  where id = t.id;

  insert into public.trip_events (trip_id, status, location_note, note, actor_id)
  values (t.id, v_next_status, t.dropoff_public_region, coalesce(nullif(trim(coalesce(p_note, '')), ''), 'POD recorded'), v_uid);

  -- Sync linked shipment with verified actual road distance for Phase 6 Carbon accounting
  if t.shipment_id is not null and p_actual_distance_km is not null then
    update public.shipments set
      estimated_distance_km = p_actual_distance_km,
      distance_method = 'road_route',
      status = 'delivered'
    where id = t.shipment_id;
  end if;

  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 8. Function Execute Grants
-- ---------------------------------------------------------------------------
revoke all on function
  public.is_carrier_member(uuid, text[]),
  public.can_manage_hub(uuid),
  public.can_access_trip(uuid),
  public.create_carrier_profile(text, text[], text[], text, uuid),
  public.add_carrier_member(uuid, uuid, text, text),
  public.register_carrier_vehicle(uuid, text, text, numeric, numeric, text[]),
  public.admin_verify_carrier(uuid, text, text),
  public.record_hub_stock_movement(uuid, text, numeric, uuid, text, text),
  public.book_hub_appointment(uuid, text, numeric, timestamptz, timestamptz, text),
  public.update_hub_appointment_status(uuid, text),
  public.create_freight_quote(uuid, uuid, text, numeric, text, text, numeric, numeric, int, numeric, numeric, numeric, numeric, numeric, text, timestamptz),
  public.dispatch_trip(uuid, uuid, uuid, text, text, text, numeric, numeric, numeric, text, timestamptz, timestamptz, uuid, uuid, uuid),
  public.update_trip_status(uuid, text, text, text, timestamptz),
  public.record_trip_pod(uuid, text, numeric, numeric, numeric, numeric, text, text, text, text)
  from public, anon;

grant execute on function
  public.is_carrier_member(uuid, text[]),
  public.can_manage_hub(uuid),
  public.can_access_trip(uuid),
  public.create_carrier_profile(text, text[], text[], text, uuid),
  public.add_carrier_member(uuid, uuid, text, text),
  public.register_carrier_vehicle(uuid, text, text, numeric, numeric, text[]),
  public.admin_verify_carrier(uuid, text, text),
  public.record_hub_stock_movement(uuid, text, numeric, uuid, text, text),
  public.book_hub_appointment(uuid, text, numeric, timestamptz, timestamptz, text),
  public.update_hub_appointment_status(uuid, text),
  public.create_freight_quote(uuid, uuid, text, numeric, text, text, numeric, numeric, int, numeric, numeric, numeric, numeric, numeric, text, timestamptz),
  public.dispatch_trip(uuid, uuid, uuid, text, text, text, numeric, numeric, numeric, text, timestamptz, timestamptz, uuid, uuid, uuid),
  public.update_trip_status(uuid, text, text, text, timestamptz),
  public.record_trip_pod(uuid, text, numeric, numeric, numeric, numeric, text, text, text, text)
  to authenticated;
