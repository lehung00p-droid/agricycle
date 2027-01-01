-- AgriCycle · Phase 6 · Batch Mass Conservation (Split/Merge), QR Revocation & Carbon Evidence Audit
-- Strictly additive. PGlite + PostgreSQL 16 + Supabase compatible.
-- Does NOT alter public.listings or any historical migration (1..26).

-- ---------------------------------------------------------------------------
-- 1. Material Batch Remaining Mass & QR Revocation (Req 6.1, 6.6)
-- ---------------------------------------------------------------------------
alter table public.material_batches
  add column if not exists remaining_kg numeric(14, 2),
  add column if not exists qr_revoked_at timestamptz,
  add column if not exists qr_revoked_reason text
    check (qr_revoked_reason is null or char_length(qr_revoked_reason) <= 300),
  add column if not exists qr_revoked_by uuid references public.users (id);

update public.material_batches
set remaining_kg = quantity_kg
where remaining_kg is null;

alter table public.material_batches
  alter column remaining_kg set default 0,
  alter column remaining_kg set not null;

alter table public.material_batches
  add constraint material_batches_remaining_nonneg check (remaining_kg >= 0);

create table public.batch_lineage_links (
  id uuid primary key default gen_random_uuid(),
  parent_batch_id uuid not null references public.material_batches (id) on delete cascade,
  child_batch_id uuid not null references public.material_batches (id) on delete cascade,
  operation text not null check (operation in ('split', 'merge')),
  transferred_kg numeric(14, 2) not null check (transferred_kg > 0),
  actor_id uuid not null references public.users (id),
  created_at timestamptz not null default now(),
  unique (parent_batch_id, child_batch_id, operation)
);
create index batch_lineage_parent_idx on public.batch_lineage_links (parent_batch_id);
create index batch_lineage_child_idx on public.batch_lineage_links (child_batch_id);

alter table public.batch_lineage_links enable row level security;
revoke all on public.batch_lineage_links from public, anon, authenticated;
grant select on public.batch_lineage_links to authenticated;

create policy batch_lineage_read on public.batch_lineage_links for select to authenticated
  using (
    exists (
      select 1 from public.material_batches b
      where (b.id = parent_batch_id or b.id = child_batch_id)
        and (
          b.farmer_id = (select auth.uid())
          or (b.organization_id is not null and public.is_org_member(b.organization_id))
          or public.is_admin()
        )
    )
  );

-- Update create_material_batch (same signature) to initialize remaining_kg = p_quantity_kg
create or replace function public.create_material_batch(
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
    harvest_date, origin_region, quantity_kg, remaining_kg, moisture_pct, quality_grade, reuse_pathway, status
  ) values (
    v_code, p_listing_id, v_uid, p_organization_id, p_category_id,
    p_harvest_date, trim(p_origin_region), p_quantity_kg, p_quantity_kg, p_moisture_pct,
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

create function public.split_material_batch(
  p_parent_batch_id uuid, p_parts jsonb
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  b public.material_batches;
  v_part jsonb;
  v_qty numeric(14, 2);
  v_total numeric(14, 2) := 0;
  v_child_id uuid;
  v_child_code text;
  v_hash text;
  v_details jsonb;
  v_prev_seq int;
  v_prev_hash text;
  v_out jsonb := '[]'::jsonb;
begin
  if v_uid is null or public.my_role() is null then raise exception 'AUTH_REQUIRED'; end if;
  if jsonb_typeof(p_parts) <> 'array' or jsonb_array_length(p_parts) < 1 then
    raise exception 'INVALID_QUANTITY';
  end if;
  select * into b from public.material_batches where id = p_parent_batch_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if not (
    b.farmer_id = v_uid
    or (b.organization_id is not null and public.has_org_role(b.organization_id, array['owner', 'admin', 'sales_manager', 'logistics_operator']))
    or public.is_admin()
  ) then raise exception 'FORBIDDEN'; end if;
  if b.qr_revoked_at is not null then raise exception 'BATCH_REVOKED'; end if;

  for v_part in select * from jsonb_array_elements(p_parts) loop
    v_qty := (v_part->>'quantity_kg')::numeric;
    if v_qty is null or v_qty <= 0 then raise exception 'INVALID_QUANTITY'; end if;
    v_total := v_total + v_qty;
  end loop;

  if v_total > b.remaining_kg then
    raise exception 'MASS_CONSERVATION_VIOLATION';
  end if;

  for v_part in select * from jsonb_array_elements(p_parts) loop
    v_qty := (v_part->>'quantity_kg')::numeric;
    v_child_code := 'AGC-' || to_char(b.harvest_date, 'YYYYMMDD') || '-' || upper(left(replace(gen_random_uuid()::text, '-', ''), 6));
    insert into public.material_batches (
      batch_code, listing_id, farmer_id, organization_id, category_id,
      harvest_date, origin_region, quantity_kg, remaining_kg, moisture_pct, quality_grade, reuse_pathway, status
    ) values (
      v_child_code, b.listing_id, b.farmer_id, b.organization_id, b.category_id,
      b.harvest_date, b.origin_region, v_qty, v_qty, b.moisture_pct, b.quality_grade,
      coalesce(nullif(trim(coalesce(v_part->>'reuse_pathway', '')), ''), b.reuse_pathway), 'collected'
    ) returning id into v_child_id;

    insert into public.batch_lineage_links (parent_batch_id, child_batch_id, operation, transferred_kg, actor_id)
    values (b.id, v_child_id, 'split', v_qty, v_uid);

    v_details := jsonb_build_object('split_from', b.batch_code, 'quantity_kg', v_qty);
    v_hash := public.compute_custody_hash('GENESIS', 1, 'collected', v_child_id, b.origin_region, v_details);
    insert into public.batch_custody_events (batch_id, seq, event_type, actor_id, location_region, details, prev_hash, event_hash)
    values (v_child_id, 1, 'collected', v_uid, b.origin_region, v_details, 'GENESIS', v_hash);

    v_out := v_out || jsonb_build_object('id', v_child_id, 'batch_code', v_child_code, 'quantity_kg', v_qty);
  end loop;

  update public.material_batches set remaining_kg = remaining_kg - v_total where id = b.id;

  select seq, event_hash into v_prev_seq, v_prev_hash
  from public.batch_custody_events where batch_id = b.id order by seq desc limit 1;
  v_details := jsonb_build_object('operation', 'split', 'split_total_kg', v_total, 'children', v_out);
  v_hash := public.compute_custody_hash(coalesce(v_prev_hash, 'GENESIS'), coalesce(v_prev_seq, 0) + 1, 'quality_checked', b.id, b.origin_region, v_details);
  insert into public.batch_custody_events (batch_id, seq, event_type, actor_id, location_region, details, prev_hash, event_hash)
  values (b.id, coalesce(v_prev_seq, 0) + 1, 'quality_checked', v_uid, b.origin_region, v_details, coalesce(v_prev_hash, 'GENESIS'), v_hash);

  return v_out;
end;
$$;

create function public.merge_material_batches(
  p_source_batch_ids uuid[], p_origin_region text, p_harvest_date date, p_reuse_pathway text default null
) returns table (id uuid, batch_code text, total_kg numeric) language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_src record;
  v_sum numeric(14, 2) := 0;
  v_count int := 0;
  v_farmer uuid;
  v_org uuid;
  v_cat uuid;
  v_new_id uuid;
  v_new_code text;
  v_details jsonb;
  v_hash text;
begin
  if v_uid is null or public.my_role() is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_source_batch_ids is null or array_length(p_source_batch_ids, 1) < 2 then
    raise exception 'INVALID_QUANTITY';
  end if;

  for v_src in
    select * from public.material_batches
    where material_batches.id = any (p_source_batch_ids)
    order by material_batches.id asc
    for update
  loop
    if not (
      v_src.farmer_id = v_uid
      or (v_src.organization_id is not null and public.has_org_role(v_src.organization_id, array['owner', 'admin', 'sales_manager', 'logistics_operator']))
      or public.is_admin()
    ) then raise exception 'FORBIDDEN'; end if;
    if v_src.qr_revoked_at is not null then raise exception 'BATCH_REVOKED'; end if;
    if v_src.remaining_kg <= 0 then raise exception 'MASS_CONSERVATION_VIOLATION'; end if;
    v_sum := v_sum + v_src.remaining_kg;
    v_count := v_count + 1;
    v_farmer := coalesce(v_farmer, v_src.farmer_id);
    v_org := coalesce(v_org, v_src.organization_id);
    v_cat := coalesce(v_cat, v_src.category_id);
  end loop;

  if v_count < 2 then raise exception 'NOT_FOUND'; end if;

  v_new_code := 'AGC-' || to_char(p_harvest_date, 'YYYYMMDD') || '-' || upper(left(replace(gen_random_uuid()::text, '-', ''), 6));
  insert into public.material_batches (
    batch_code, farmer_id, organization_id, category_id, harvest_date, origin_region,
    quantity_kg, remaining_kg, reuse_pathway, status
  ) values (
    v_new_code, v_farmer, v_org, v_cat, p_harvest_date, trim(p_origin_region),
    v_sum, v_sum, nullif(trim(coalesce(p_reuse_pathway, '')), ''), 'collected'
  ) returning material_batches.id into v_new_id;

  for v_src in
    select * from public.material_batches where material_batches.id = any (p_source_batch_ids) order by material_batches.id asc
  loop
    insert into public.batch_lineage_links (parent_batch_id, child_batch_id, operation, transferred_kg, actor_id)
    values (v_src.id, v_new_id, 'merge', v_src.remaining_kg, v_uid);
    update public.material_batches set remaining_kg = 0 where material_batches.id = v_src.id;
  end loop;

  v_details := jsonb_build_object('operation', 'merge', 'total_kg', v_sum, 'source_count', v_count);
  v_hash := public.compute_custody_hash('GENESIS', 1, 'collected', v_new_id, trim(p_origin_region), v_details);
  insert into public.batch_custody_events (batch_id, seq, event_type, actor_id, location_region, details, prev_hash, event_hash)
  values (v_new_id, 1, 'collected', v_uid, trim(p_origin_region), v_details, 'GENESIS', v_hash);

  return query select v_new_id, v_new_code, v_sum;
end;
$$;

create function public.revoke_material_batch_qr(p_batch_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  b public.material_batches;
  v_prev_seq int;
  v_prev_hash text;
  v_details jsonb;
  v_hash text;
begin
  if v_uid is null or public.my_role() is null then raise exception 'AUTH_REQUIRED'; end if;
  select * into b from public.material_batches where id = p_batch_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if not (
    b.farmer_id = v_uid
    or (b.organization_id is not null and public.has_org_role(b.organization_id, array['owner', 'admin']))
    or public.is_admin()
  ) then raise exception 'FORBIDDEN'; end if;

  update public.material_batches set
    qr_revoked_at = coalesce(qr_revoked_at, now()),
    qr_revoked_reason = nullif(trim(coalesce(p_reason, '')), ''),
    qr_revoked_by = v_uid
  where id = b.id;

  select seq, event_hash into v_prev_seq, v_prev_hash
  from public.batch_custody_events where batch_id = b.id order by seq desc limit 1;
  v_details := jsonb_build_object('operation', 'qr_revoked', 'reason', coalesce(trim(p_reason), ''));
  v_hash := public.compute_custody_hash(coalesce(v_prev_hash, 'GENESIS'), coalesce(v_prev_seq, 0) + 1, 'quality_checked', b.id, b.origin_region, v_details);
  insert into public.batch_custody_events (batch_id, seq, event_type, actor_id, location_region, details, prev_hash, event_hash)
  values (b.id, coalesce(v_prev_seq, 0) + 1, 'quality_checked', v_uid, b.origin_region, v_details, coalesce(v_prev_hash, 'GENESIS'), v_hash);
end;
$$;

-- Update get_material_passport (same signature) to preserve mass_balance & privacy-gated shipments
-- while surfacing remaining_kg & revocation flag with zero PII
create or replace function public.get_material_passport(p_batch_code text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  b public.material_batches;
  v_cat text;
  v_co2 numeric := 0;
  v_dispatched_kg numeric := 0;
  v_delivered_kg numeric := 0;
  v_privileged boolean := false;
  v_valid boolean := true;
  v_expected_prev text := 'GENESIS';
  v_expected_seq int := 1;
  v_ev record;
  v_events jsonb := '[]'::jsonb;
  v_shipments jsonb := '[]'::jsonb;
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
    from public.batch_custody_events where batch_id = b.id order by seq asc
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

  select
    coalesce(sum(i.co2e_kg) filter (where i.status = 'completed'), 0),
    round(coalesce(sum(i.quantity * coalesce(public.unit_weight_kg(coalesce(li.category_id, b.category_id), i.unit), 1)) filter (where i.status <> 'cancelled'), 0), 2),
    round(coalesce(sum(i.quantity * coalesce(public.unit_weight_kg(coalesce(li.category_id, b.category_id), i.unit), 1)) filter (where i.status = 'completed'), 0), 2)
  into v_co2, v_dispatched_kg, v_delivered_kg
  from public.order_items i
  left join public.listings li on li.id = i.listing_id
  where i.id in (
    select distinct e.order_item_id from public.batch_custody_events e
    where e.batch_id = b.id and e.order_item_id is not null
  );

  if v_privileged then
    select coalesce(jsonb_agg(jsonb_build_object(
      'carrier_name', s.carrier_name,
      'tracking_code', s.tracking_code,
      'vehicle_class', s.vehicle_class,
      'estimated_distance_km', s.estimated_distance_km,
      'status', s.status,
      'quote_type', s.quote_type,
      'actual_quote_vnd', s.actual_quote_vnd
    ) order by s.created_at desc), '[]'::jsonb)
    into v_shipments
    from public.shipments s
    where s.order_item_id in (
      select distinct e.order_item_id from public.batch_custody_events e
      where e.batch_id = b.id and e.order_item_id is not null
    );
  end if;

  return jsonb_build_object(
    'batch_code', b.batch_code,
    'category_name', v_cat,
    'harvest_date', b.harvest_date,
    'origin_region', b.origin_region,
    'quantity_kg', b.quantity_kg,
    'remaining_kg', b.remaining_kg,
    'moisture_pct', b.moisture_pct,
    'quality_grade', b.quality_grade,
    'reuse_pathway', b.reuse_pathway,
    'status', b.status,
    'qr_revoked', (b.qr_revoked_at is not null),
    'qr_revoked_reason', case when b.qr_revoked_at is not null then b.qr_revoked_reason else null end,
    'estimated_co2e_kg', v_co2,
    'chain_valid', v_valid,
    'privileged', v_privileged,
    'events', v_events,
    'mass_balance', jsonb_build_object(
      'input_kg', round(b.quantity_kg, 2),
      'dispatched_kg', v_dispatched_kg,
      'delivered_kg', v_delivered_kg,
      'remaining_kg', greatest(0, round(b.quantity_kg - v_dispatched_kg, 2)),
      'over_allocated_kg', greatest(0, round(v_dispatched_kg - b.quantity_kg, 2)),
      'balance_ok', v_dispatched_kg <= b.quantity_kg
    ),
    'shipments', v_shipments
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Carbon Evidence Records & Immutable Audit Trail (Req 6.2)
-- ---------------------------------------------------------------------------
create table public.carbon_evidence_records (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid references public.order_items (id) on delete set null,
  batch_id uuid references public.material_batches (id) on delete set null,
  trip_id uuid references public.logistics_trips (id) on delete set null,
  evidence_type text not null check (evidence_type in ('weighbridge', 'pod', 'processing_cert', 'transport_log')),
  submitted_by uuid not null references public.users (id),
  verified_mass_kg numeric(14, 2) check (verified_mass_kg is null or verified_mass_kg >= 0),
  verified_distance_km numeric(10, 2) check (verified_distance_km is null or verified_distance_km >= 0),
  vehicle_class text check (vehicle_class is null or char_length(vehicle_class) <= 40),
  fuel_type text check (fuel_type is null or char_length(fuel_type) <= 40),
  document_ref text check (document_ref is null or char_length(document_ref) <= 300),
  verification_status text not null default 'self_declared'
    check (verification_status in ('self_declared', 'pending', 'verified', 'rejected')),
  version int not null default 1 check (version >= 1),
  reviewed_by uuid references public.users (id),
  reviewed_at timestamptz,
  review_note text check (review_note is null or char_length(review_note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index carbon_evidence_status_idx on public.carbon_evidence_records (verification_status, created_at desc);
create trigger carbon_evidence_touch before update on public.carbon_evidence_records
  for each row execute function public.touch_updated_at();

create table public.carbon_evidence_audit (
  id uuid primary key default gen_random_uuid(),
  evidence_id uuid not null references public.carbon_evidence_records (id) on delete cascade,
  version int not null,
  action text not null check (action in ('submitted', 'amended', 'reviewed')),
  actor_id uuid not null references public.users (id),
  snapshot jsonb not null default '{}'::jsonb,
  reason text check (reason is null or char_length(reason) <= 500),
  created_at timestamptz not null default clock_timestamp()
);
create index carbon_evidence_audit_ev_idx on public.carbon_evidence_audit (evidence_id, version desc);

create function public.prevent_evidence_audit_mutation() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'AUDIT_LOG_IMMUTABLE';
end;
$$;
create trigger carbon_evidence_audit_immutable before update or delete on public.carbon_evidence_audit
  for each row execute function public.prevent_evidence_audit_mutation();

alter table public.carbon_evidence_records enable row level security;
alter table public.carbon_evidence_audit enable row level security;
revoke all on public.carbon_evidence_records, public.carbon_evidence_audit from public, anon, authenticated;
grant select on public.carbon_evidence_records, public.carbon_evidence_audit to authenticated;

create policy carbon_evidence_read on public.carbon_evidence_records for select to authenticated
  using (
    submitted_by = (select auth.uid())
    or (order_item_id is not null and public.can_access_shipment(order_item_id))
    or (batch_id is not null and exists (
      select 1 from public.material_batches b
      where b.id = batch_id and (b.farmer_id = (select auth.uid()) or (b.organization_id is not null and public.is_org_member(b.organization_id)))
    ))
    or public.is_admin()
  );

create policy carbon_evidence_audit_read on public.carbon_evidence_audit for select to authenticated
  using (exists (select 1 from public.carbon_evidence_records r where r.id = evidence_id));

create function public.submit_carbon_evidence(
  p_evidence_type text,
  p_order_item_id uuid default null,
  p_batch_id uuid default null,
  p_trip_id uuid default null,
  p_verified_mass_kg numeric default null,
  p_verified_distance_km numeric default null,
  p_vehicle_class text default null,
  p_fuel_type text default null,
  p_document_ref text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
begin
  if v_uid is null or public.my_role() is null then raise exception 'AUTH_REQUIRED'; end if;
  insert into public.carbon_evidence_records (
    order_item_id, batch_id, trip_id, evidence_type, submitted_by,
    verified_mass_kg, verified_distance_km, vehicle_class, fuel_type, document_ref,
    verification_status, version
  ) values (
    p_order_item_id, p_batch_id, p_trip_id, p_evidence_type, v_uid,
    p_verified_mass_kg, p_verified_distance_km,
    nullif(trim(coalesce(p_vehicle_class, '')), ''),
    nullif(trim(coalesce(p_fuel_type, '')), ''),
    nullif(trim(coalesce(p_document_ref, '')), ''),
    'self_declared', 1
  ) returning id into v_id;

  insert into public.carbon_evidence_audit (evidence_id, version, action, actor_id, snapshot, reason)
  values (
    v_id, 1, 'submitted', v_uid,
    jsonb_build_object('mass_kg', p_verified_mass_kg, 'distance_km', p_verified_distance_km, 'status', 'self_declared'),
    'Initial submission'
  );
  return v_id;
end;
$$;

create function public.review_carbon_evidence(
  p_evidence_id uuid, p_status text, p_note text default null
) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  r public.carbon_evidence_records;
begin
  if v_uid is null or not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  if p_status not in ('verified', 'rejected', 'pending') then raise exception 'INVALID_STATE'; end if;
  select * into r from public.carbon_evidence_records where id = p_evidence_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;

  update public.carbon_evidence_records set
    verification_status = p_status,
    reviewed_by = v_uid,
    reviewed_at = now(),
    review_note = nullif(trim(coalesce(p_note, '')), '')
  where id = r.id;

  insert into public.carbon_evidence_audit (evidence_id, version, action, actor_id, snapshot, reason)
  values (
    r.id, r.version, 'reviewed', v_uid,
    jsonb_build_object('prev_status', r.verification_status, 'new_status', p_status, 'mass_kg', r.verified_mass_kg, 'distance_km', r.verified_distance_km),
    nullif(trim(coalesce(p_note, '')), '')
  );

  insert into public.admin_audit_logs (actor_id, action, target_type, target_id, details)
  values (v_uid, 'review_carbon_evidence', 'carbon_evidence', r.id::text, jsonb_build_object('status', p_status, 'version', r.version));
end;
$$;

create function public.amend_carbon_evidence(
  p_evidence_id uuid,
  p_verified_mass_kg numeric,
  p_verified_distance_km numeric,
  p_document_ref text,
  p_reason text
) returns int language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  r public.carbon_evidence_records;
  v_next_ver int;
  v_next_status text;
begin
  if v_uid is null or public.my_role() is null then raise exception 'AUTH_REQUIRED'; end if;
  select * into r from public.carbon_evidence_records where id = p_evidence_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if not (r.submitted_by = v_uid or public.is_admin()) then raise exception 'FORBIDDEN'; end if;

  v_next_ver := r.version + 1;
  v_next_status := case when r.verification_status = 'verified' then 'pending' else r.verification_status end;

  insert into public.carbon_evidence_audit (evidence_id, version, action, actor_id, snapshot, reason)
  values (
    r.id, r.version, 'amended', v_uid,
    jsonb_build_object('mass_kg', r.verified_mass_kg, 'distance_km', r.verified_distance_km, 'document_ref', r.document_ref, 'status', r.verification_status),
    nullif(trim(coalesce(p_reason, '')), '')
  );

  update public.carbon_evidence_records set
    verified_mass_kg = p_verified_mass_kg,
    verified_distance_km = p_verified_distance_km,
    document_ref = nullif(trim(coalesce(p_document_ref, '')), ''),
    verification_status = v_next_status,
    version = v_next_ver
  where id = r.id;

  return v_next_ver;
end;
$$;

revoke all on function
  public.split_material_batch(uuid, jsonb),
  public.merge_material_batches(uuid[], text, date, text),
  public.revoke_material_batch_qr(uuid, text),
  public.submit_carbon_evidence(text, uuid, uuid, uuid, numeric, numeric, text, text, text),
  public.review_carbon_evidence(uuid, text, text),
  public.amend_carbon_evidence(uuid, numeric, numeric, text, text)
  from public, anon;

grant execute on function
  public.split_material_batch(uuid, jsonb),
  public.merge_material_batches(uuid[], text, date, text),
  public.revoke_material_batch_qr(uuid, text),
  public.submit_carbon_evidence(text, uuid, uuid, uuid, numeric, numeric, text, text, text),
  public.review_carbon_evidence(uuid, text, text),
  public.amend_carbon_evidence(uuid, numeric, numeric, text, text)
  to authenticated;
