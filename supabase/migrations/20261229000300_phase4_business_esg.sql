-- AgriCycle · Phase 4 Business Value, Market Price Board, Carbon ESG & QR Mass Balance
--   A. Duplicate carbon-credit guard + immutable carbon_adjustments audit log + allow xls/pdf export logs
--   B. Enhanced get_carbon_analytics (transport/processing emissions, adjustments, net CO2e, evidence count)
--   C. Enhanced get_material_passport (mass_balance + permission-gated shipment info)
--   D. Market price board RPC (get_market_price_board: real asking vs completed transaction medians)
-- Strictly additive. Compatible with PGlite, PostgreSQL 16, and Supabase.

-- ---------------------------------------------------------------------------
-- A. Carbon duplicate-credit guard, xls/pdf export format & adjustments log
-- ---------------------------------------------------------------------------
create unique index if not exists carbon_ledger_unique_entry_idx
  on public.carbon_ledger (order_item_id, party, kind);

do $$
declare
  v_con text;
begin
  for v_con in
    select conname
    from pg_constraint
    where conrelid = 'public.esg_report_exports'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%format%'
  loop
    execute format('alter table public.esg_report_exports drop constraint %I', v_con);
  end loop;
end $$;

alter table public.esg_report_exports
  add constraint esg_report_exports_format_check
  check (format in ('csv', 'json', 'xls', 'pdf'));

create table public.carbon_adjustments (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid references public.order_items (id) on delete set null,
  organization_id uuid references public.organizations (id) on delete set null,
  delta_co2e_kg numeric(14, 4) not null default 0,
  transport_emissions_kg numeric(14, 4) not null default 0 check (transport_emissions_kg >= 0),
  processing_emissions_kg numeric(14, 4) not null default 0 check (processing_emissions_kg >= 0),
  reason text not null check (char_length(trim(reason)) between 5 and 500),
  evidence_ref text check (evidence_ref is null or char_length(evidence_ref) <= 200),
  created_by uuid not null references public.users (id),
  created_at timestamptz not null default clock_timestamp()
);
create index carbon_adjustments_org_idx on public.carbon_adjustments (organization_id, created_at desc);

create function public.prevent_carbon_adjustment_mutation() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'ADJUSTMENT_IMMUTABLE';
end;
$$;
create trigger carbon_adjustments_immutable before update or delete on public.carbon_adjustments
  for each row execute function public.prevent_carbon_adjustment_mutation();

alter table public.carbon_adjustments enable row level security;
revoke all on public.carbon_adjustments from public, anon, authenticated;
grant select on public.carbon_adjustments to authenticated;

create policy carbon_adjustments_read on public.carbon_adjustments
  for select to authenticated
  using (
    public.is_admin()
    or (organization_id is not null and public.is_org_member(organization_id))
  );

create function public.record_carbon_adjustment(
  p_order_item_id uuid,
  p_org_id uuid,
  p_delta_co2e_kg numeric,
  p_transport_emissions_kg numeric,
  p_processing_emissions_kg numeric,
  p_reason text,
  p_evidence_ref text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
begin
  if v_uid is null or not public.is_admin() then
    raise exception 'FORBIDDEN';
  end if;
  if coalesce(p_transport_emissions_kg, 0) < 0 or coalesce(p_processing_emissions_kg, 0) < 0 then
    raise exception 'INVALID_EMISSIONS';
  end if;
  if char_length(trim(coalesce(p_reason, ''))) not between 5 and 500 then
    raise exception 'INVALID_REASON';
  end if;

  insert into public.carbon_adjustments (
    order_item_id, organization_id, delta_co2e_kg,
    transport_emissions_kg, processing_emissions_kg,
    reason, evidence_ref, created_by
  ) values (
    p_order_item_id, p_org_id, coalesce(p_delta_co2e_kg, 0),
    coalesce(p_transport_emissions_kg, 0), coalesce(p_processing_emissions_kg, 0),
    trim(p_reason), nullif(trim(coalesce(p_evidence_ref, '')), ''), v_uid
  ) returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.record_carbon_adjustment(uuid, uuid, numeric, numeric, numeric, text, text) from public, anon;
grant execute on function public.record_carbon_adjustment(uuid, uuid, numeric, numeric, numeric, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- B. Enhanced get_carbon_analytics (backward-compatible + Phase 4 net CO2e)
-- ---------------------------------------------------------------------------
create or replace function public.get_carbon_analytics(
  p_scope text default 'platform',
  p_org_id uuid default null,
  p_months int default 12
) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_months int := least(greatest(coalesce(p_months, 12), 1), 36);
  v_since timestamptz := date_trunc('month', now() at time zone 'Asia/Ho_Chi_Minh') at time zone 'Asia/Ho_Chi_Minh'
    - make_interval(months => v_months - 1);
  v_total_co2 numeric := 0;
  v_total_mass numeric := 0;
  v_completed_items bigint := 0;
  v_batches bigint := 0;
  v_ship_emissions numeric := 0;
  v_ship_covered bigint := 0;
  v_evidence_items bigint := 0;
  v_adj_delta numeric := 0;
  v_adj_transport numeric := 0;
  v_adj_processing numeric := 0;
  v_adjustments jsonb := '[]'::jsonb;
  v_monthly jsonb := '[]'::jsonb;
  v_by_cat jsonb := '[]'::jsonb;
  v_method jsonb;
begin
  if p_scope not in ('platform', 'me', 'organization') then
    raise exception 'INVALID_SCOPE';
  end if;
  if p_scope = 'me' and (v_uid is null or public.my_role() is null) then
    raise exception 'AUTH_REQUIRED';
  end if;
  if p_scope = 'organization' then
    if p_org_id is null then raise exception 'INVALID_SCOPE'; end if;
    if v_uid is null or not (public.is_org_member(p_org_id) or public.is_admin()) then
      raise exception 'FORBIDDEN';
    end if;
  end if;

  select jsonb_build_object(
    'version_code', m.version_code,
    'title', m.title,
    'source_reference', m.source_reference,
    'assumptions', m.assumptions,
    'is_verified_standard', m.is_verified_standard,
    'effective_from', m.effective_from
  )
  into v_method
  from public.carbon_methodology_versions m
  order by m.effective_from desc, m.created_at desc
  limit 1;

  with scoped_ledger as (
    select
      l.created_at,
      l.order_item_id,
      l.co2e_kg,
      case when l.kind = 'earn' then i.quantity * coalesce(public.unit_weight_kg(li.category_id, i.unit), 0)
           else -i.quantity * coalesce(public.unit_weight_kg(li.category_id, i.unit), 0) end as mass_kg,
      coalesce(c.name, 'Khác') as category_name,
      coalesce(c.co2e_factor_kg_per_kg, 0) as factor_kg_per_kg
    from public.carbon_ledger l
    join public.order_items i on i.id = l.order_item_id
    left join public.listings li on li.id = i.listing_id
    left join public.categories c on c.id = li.category_id
    where l.created_at >= v_since
      and (
        (p_scope = 'platform' and l.party = 'seller')
        or (p_scope = 'me' and l.user_id = v_uid)
        or (p_scope = 'organization' and l.party = 'seller' and li.organization_id = p_org_id)
      )
  )
  select
    round(coalesce(sum(co2e_kg), 0), 4),
    round(coalesce(sum(mass_kg), 0), 2),
    count(distinct order_item_id) filter (where co2e_kg > 0)
  into v_total_co2, v_total_mass, v_completed_items
  from scoped_ledger;

  -- Transport emissions derived strictly from completed items with linked shipment distance
  -- Reference heavy-truck factor: 0.12 kg CO2e per tonne-km
  with active_items as (
    select distinct
      l.order_item_id,
      (i.quantity * coalesce(public.unit_weight_kg(li.category_id, i.unit), 0)) as mass_kg
    from public.carbon_ledger l
    join public.order_items i on i.id = l.order_item_id
    left join public.listings li on li.id = i.listing_id
    where l.created_at >= v_since
      and i.status = 'completed'
      and (
        (p_scope = 'platform' and l.party = 'seller')
        or (p_scope = 'me' and l.user_id = v_uid)
        or (p_scope = 'organization' and l.party = 'seller' and li.organization_id = p_org_id)
      )
  )
  select
    round(coalesce(sum((a.mass_kg / 1000.0) * s.estimated_distance_km * 0.12) filter (where s.estimated_distance_km > 0), 0), 4),
    count(distinct a.order_item_id) filter (where s.estimated_distance_km > 0),
    count(distinct a.order_item_id) filter (
      where s.id is not null
         or exists (
           select 1 from public.batch_custody_events e
           where e.order_item_id = a.order_item_id and e.event_type = 'delivered'
         )
    )
  into v_ship_emissions, v_ship_covered, v_evidence_items
  from active_items a
  left join public.shipments s on s.order_item_id = a.order_item_id;

  -- Immutable manual adjustments (admin-recorded)
  select
    round(coalesce(sum(ca.delta_co2e_kg), 0), 4),
    round(coalesce(sum(ca.transport_emissions_kg), 0), 4),
    round(coalesce(sum(ca.processing_emissions_kg), 0), 4)
  into v_adj_delta, v_adj_transport, v_adj_processing
  from public.carbon_adjustments ca
  where ca.created_at >= v_since
    and (
      p_scope = 'platform'
      or (p_scope = 'organization' and ca.organization_id = p_org_id)
      or (p_scope = 'me' and exists (
        select 1 from public.order_items i
        join public.orders o on o.id = i.order_id
        where i.id = ca.order_item_id and (i.farmer_id = v_uid or o.buyer_id = v_uid)
      ))
    );

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', x.id,
    'delta_co2e_kg', x.delta_co2e_kg,
    'transport_emissions_kg', x.transport_emissions_kg,
    'processing_emissions_kg', x.processing_emissions_kg,
    'reason', x.reason,
    'evidence_ref', x.evidence_ref,
    'created_at', x.created_at
  ) order by x.created_at desc), '[]'::jsonb)
  into v_adjustments
  from (
    select ca.*
    from public.carbon_adjustments ca
    where ca.created_at >= v_since
      and (
        p_scope = 'platform'
        or (p_scope = 'organization' and ca.organization_id = p_org_id)
        or (p_scope = 'me' and exists (
          select 1 from public.order_items i
          join public.orders o on o.id = i.order_id
          where i.id = ca.order_item_id and (i.farmer_id = v_uid or o.buyer_id = v_uid)
        ))
      )
    order by ca.created_at desc
    limit 20
  ) x;

  with scoped_ledger as (
    select
      to_char(l.created_at at time zone 'Asia/Ho_Chi_Minh', 'YYYY-MM') as ym,
      l.order_item_id,
      l.co2e_kg,
      case when l.kind = 'earn' then i.quantity * coalesce(public.unit_weight_kg(li.category_id, i.unit), 0)
           else -i.quantity * coalesce(public.unit_weight_kg(li.category_id, i.unit), 0) end as mass_kg
    from public.carbon_ledger l
    join public.order_items i on i.id = l.order_item_id
    left join public.listings li on li.id = i.listing_id
    where l.created_at >= v_since
      and (
        (p_scope = 'platform' and l.party = 'seller')
        or (p_scope = 'me' and l.user_id = v_uid)
        or (p_scope = 'organization' and l.party = 'seller' and li.organization_id = p_org_id)
      )
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'month', m.ym,
    'co2e_kg', round(m.co2e_kg, 2),
    'mass_kg', round(m.mass_kg, 2),
    'items', m.items
  ) order by m.ym), '[]'::jsonb)
  into v_monthly
  from (
    select ym, sum(co2e_kg) as co2e_kg, sum(mass_kg) as mass_kg,
           count(distinct order_item_id) filter (where co2e_kg > 0) as items
    from scoped_ledger
    group by ym
  ) m;

  with scoped_ledger as (
    select
      coalesce(c.name, 'Khác') as category_name,
      coalesce(c.co2e_factor_kg_per_kg, 0) as factor_kg_per_kg,
      l.co2e_kg,
      case when l.kind = 'earn' then i.quantity * coalesce(public.unit_weight_kg(li.category_id, i.unit), 0)
           else -i.quantity * coalesce(public.unit_weight_kg(li.category_id, i.unit), 0) end as mass_kg
    from public.carbon_ledger l
    join public.order_items i on i.id = l.order_item_id
    left join public.listings li on li.id = i.listing_id
    left join public.categories c on c.id = li.category_id
    where l.created_at >= v_since
      and (
        (p_scope = 'platform' and l.party = 'seller')
        or (p_scope = 'me' and l.user_id = v_uid)
        or (p_scope = 'organization' and l.party = 'seller' and li.organization_id = p_org_id)
      )
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'category_name', b.category_name,
    'factor_kg_per_kg', b.factor_kg_per_kg,
    'mass_kg', round(b.mass_kg, 2),
    'co2e_kg', round(b.co2e_kg, 2)
  ) order by b.co2e_kg desc), '[]'::jsonb)
  into v_by_cat
  from (
    select category_name, max(factor_kg_per_kg) as factor_kg_per_kg,
           sum(mass_kg) as mass_kg, sum(co2e_kg) as co2e_kg
    from scoped_ledger
    group by category_name
  ) b;

  select count(*) into v_batches
  from public.material_batches b
  where (p_scope = 'platform')
     or (p_scope = 'me' and b.farmer_id = v_uid)
     or (p_scope = 'organization' and b.organization_id = p_org_id);

  return jsonb_build_object(
    'scope', p_scope,
    'months', v_months,
    'period_start', (v_since at time zone 'Asia/Ho_Chi_Minh')::date,
    'period_end', (now() at time zone 'Asia/Ho_Chi_Minh')::date,
    'summary', jsonb_build_object(
      'total_co2e_kg', v_total_co2,
      'gross_co2e_kg', v_total_co2,
      'recovered_mass_kg', v_total_mass,
      'eligible_mass_kg', v_total_mass,
      'completed_items', v_completed_items,
      'active_batches', v_batches,
      'transport_emissions_kg', round(v_ship_emissions + v_adj_transport, 4),
      'transport_covered_items', v_ship_covered,
      'processing_emissions_kg', v_adj_processing,
      'adjustment_co2e_kg', v_adj_delta,
      'net_co2e_kg', round(v_total_co2 + v_adj_delta - v_ship_emissions - v_adj_transport - v_adj_processing, 4),
      'evidence_items_count', v_evidence_items
    ),
    'monthly_series', v_monthly,
    'by_category', v_by_cat,
    'adjustments', v_adjustments,
    'methodology', v_method
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- C. Enhanced get_material_passport (mass balance + privacy-gated shipments)
-- ---------------------------------------------------------------------------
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

  -- Sum estimated CO2e and mass balance strictly from linked order items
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
    'moisture_pct', b.moisture_pct,
    'quality_grade', b.quality_grade,
    'reuse_pathway', b.reuse_pathway,
    'status', b.status,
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
-- D. Byproduct Market Price Board RPC (no synthetic prices when samples < 2)
-- ---------------------------------------------------------------------------
create function public.get_market_price_board(
  p_category_id uuid default null,
  p_region text default null,
  p_months int default 6
) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_months int := least(greatest(coalesce(p_months, 6), 1), 24);
  v_since timestamptz := date_trunc('month', now() at time zone 'Asia/Ho_Chi_Minh') at time zone 'Asia/Ho_Chi_Minh'
    - make_interval(months => v_months - 1);
  v_region text := nullif(trim(coalesce(p_region, '')), '');
  v_by_cat jsonb := '[]'::jsonb;
  v_by_region jsonb := '[]'::jsonb;
  v_monthly jsonb := '[]'::jsonb;
begin
  with ask_rows as (
    select
      l.category_id,
      coalesce(c.name, 'Khác') as category_name,
      coalesce(nullif(trim(l.region), ''), 'Chưa rõ khu vực') as region,
      to_char(l.created_at at time zone 'Asia/Ho_Chi_Minh', 'YYYY-MM') as ym,
      (l.price / w.kg_per_unit) as vnd_per_kg
    from public.listings l
    left join public.categories c on c.id = l.category_id
    cross join lateral (select public.unit_weight_kg(l.category_id, l.unit) as kg_per_unit) w
    where l.status = 'active'
      and l.stock > 0
      and w.kg_per_unit is not null
      and w.kg_per_unit > 0
      and (p_category_id is null or l.category_id = p_category_id)
      and (v_region is null or l.region ilike '%' || v_region || '%')
  ),
  tx_rows as (
    select
      li.category_id,
      coalesce(c.name, 'Khác') as category_name,
      coalesce(nullif(trim(li.region), ''), 'Chưa rõ khu vực') as region,
      to_char(coalesce(i.completed_at, i.created_at) at time zone 'Asia/Ho_Chi_Minh', 'YYYY-MM') as ym,
      (i.price / w.kg_per_unit) as vnd_per_kg
    from public.order_items i
    join public.listings li on li.id = i.listing_id
    left join public.categories c on c.id = li.category_id
    cross join lateral (select public.unit_weight_kg(li.category_id, i.unit) as kg_per_unit) w
    where i.status = 'completed'
      and coalesce(i.completed_at, i.created_at) >= v_since
      and w.kg_per_unit is not null
      and w.kg_per_unit > 0
      and (p_category_id is null or li.category_id = p_category_id)
      and (v_region is null or li.region ilike '%' || v_region || '%')
  ),
  ask_cat as (
    select category_id, category_name,
           count(*)::int as ask_samples,
           round(min(vnd_per_kg), 0) as ask_min,
           round((percentile_cont(0.5) within group (order by vnd_per_kg))::numeric, 0) as ask_median,
           round(max(vnd_per_kg), 0) as ask_max
    from ask_rows group by category_id, category_name
  ),
  tx_cat as (
    select category_id, category_name,
           count(*)::int as tx_samples,
           round(min(vnd_per_kg), 0) as tx_min,
           round((percentile_cont(0.5) within group (order by vnd_per_kg))::numeric, 0) as tx_median,
           round(max(vnd_per_kg), 0) as tx_max
    from tx_rows group by category_id, category_name
  ),
  merged_cat as (
    select
      coalesce(a.category_id, t.category_id) as category_id,
      coalesce(a.category_name, t.category_name) as category_name,
      coalesce(a.ask_samples, 0) as ask_samples,
      case when coalesce(a.ask_samples, 0) >= 2 then a.ask_min else null end as ask_min,
      case when coalesce(a.ask_samples, 0) >= 2 then a.ask_median else null end as ask_median,
      case when coalesce(a.ask_samples, 0) >= 2 then a.ask_max else null end as ask_max,
      coalesce(a.ask_samples, 0) >= 2 as ask_sufficient,
      coalesce(t.tx_samples, 0) as tx_samples,
      case when coalesce(t.tx_samples, 0) >= 2 then t.tx_min else null end as tx_min,
      case when coalesce(t.tx_samples, 0) >= 2 then t.tx_median else null end as tx_median,
      case when coalesce(t.tx_samples, 0) >= 2 then t.tx_max else null end as tx_max,
      coalesce(t.tx_samples, 0) >= 2 as tx_sufficient
    from ask_cat a
    full outer join tx_cat t on a.category_id is not distinct from t.category_id and a.category_name = t.category_name
  )
  select coalesce(jsonb_agg(to_jsonb(mc) order by (mc.tx_samples + mc.ask_samples) desc, mc.category_name asc), '[]'::jsonb)
  into v_by_cat from merged_cat mc;

  with ask_rows as (
    select
      coalesce(nullif(trim(l.region), ''), 'Chưa rõ khu vực') as region,
      (l.price / w.kg_per_unit) as vnd_per_kg
    from public.listings l
    cross join lateral (select public.unit_weight_kg(l.category_id, l.unit) as kg_per_unit) w
    where l.status = 'active' and l.stock > 0 and w.kg_per_unit > 0
      and (p_category_id is null or l.category_id = p_category_id)
      and (v_region is null or l.region ilike '%' || v_region || '%')
  ),
  tx_rows as (
    select
      coalesce(nullif(trim(li.region), ''), 'Chưa rõ khu vực') as region,
      (i.price / w.kg_per_unit) as vnd_per_kg
    from public.order_items i
    join public.listings li on li.id = i.listing_id
    cross join lateral (select public.unit_weight_kg(li.category_id, i.unit) as kg_per_unit) w
    where i.status = 'completed' and coalesce(i.completed_at, i.created_at) >= v_since and w.kg_per_unit > 0
      and (p_category_id is null or li.category_id = p_category_id)
      and (v_region is null or li.region ilike '%' || v_region || '%')
  ),
  ar as (
    select region, count(*)::int as ask_samples,
           round((percentile_cont(0.5) within group (order by vnd_per_kg))::numeric, 0) as ask_median
    from ask_rows group by region
  ),
  tr as (
    select region, count(*)::int as tx_samples,
           round((percentile_cont(0.5) within group (order by vnd_per_kg))::numeric, 0) as tx_median
    from tx_rows group by region
  ),
  mr as (
    select
      coalesce(ar.region, tr.region) as region,
      coalesce(ar.ask_samples, 0) as ask_samples,
      case when coalesce(ar.ask_samples, 0) >= 2 then ar.ask_median else null end as ask_median,
      coalesce(tr.tx_samples, 0) as tx_samples,
      case when coalesce(tr.tx_samples, 0) >= 2 then tr.tx_median else null end as tx_median
    from ar full outer join tr on ar.region = tr.region
  )
  select coalesce(jsonb_agg(to_jsonb(mr) order by (mr.tx_samples + mr.ask_samples) desc, mr.region asc), '[]'::jsonb)
  into v_by_region from mr;

  with ask_rows as (
    select
      to_char(l.created_at at time zone 'Asia/Ho_Chi_Minh', 'YYYY-MM') as ym,
      (l.price / w.kg_per_unit) as vnd_per_kg
    from public.listings l
    cross join lateral (select public.unit_weight_kg(l.category_id, l.unit) as kg_per_unit) w
    where l.status = 'active' and l.stock > 0 and l.created_at >= v_since and w.kg_per_unit > 0
      and (p_category_id is null or l.category_id = p_category_id)
      and (v_region is null or l.region ilike '%' || v_region || '%')
  ),
  tx_rows as (
    select
      to_char(coalesce(i.completed_at, i.created_at) at time zone 'Asia/Ho_Chi_Minh', 'YYYY-MM') as ym,
      (i.price / w.kg_per_unit) as vnd_per_kg
    from public.order_items i
    join public.listings li on li.id = i.listing_id
    cross join lateral (select public.unit_weight_kg(li.category_id, i.unit) as kg_per_unit) w
    where i.status = 'completed' and coalesce(i.completed_at, i.created_at) >= v_since and w.kg_per_unit > 0
      and (p_category_id is null or li.category_id = p_category_id)
      and (v_region is null or li.region ilike '%' || v_region || '%')
  ),
  am as (
    select ym, count(*)::int as ask_samples,
           round((percentile_cont(0.5) within group (order by vnd_per_kg))::numeric, 0) as ask_median
    from ask_rows group by ym
  ),
  tm as (
    select ym, count(*)::int as tx_samples,
           round((percentile_cont(0.5) within group (order by vnd_per_kg))::numeric, 0) as tx_median
    from tx_rows group by ym
  ),
  mm as (
    select
      coalesce(am.ym, tm.ym) as month,
      coalesce(am.ask_samples, 0) as ask_samples,
      case when coalesce(am.ask_samples, 0) >= 2 then am.ask_median else null end as ask_median,
      coalesce(tm.tx_samples, 0) as tx_samples,
      case when coalesce(tm.tx_samples, 0) >= 2 then tm.tx_median else null end as tx_median
    from am full outer join tm on am.ym = tm.ym
  )
  select coalesce(jsonb_agg(to_jsonb(mm) order by mm.month asc), '[]'::jsonb)
  into v_monthly from mm;

  return jsonb_build_object(
    'updated_at', now(),
    'months', v_months,
    'data_source', 'AgriCycle live listings & completed order_items',
    'by_category', v_by_cat,
    'by_region', v_by_region,
    'monthly_trend', v_monthly
  );
end;
$$;

revoke all on function public.get_market_price_board(uuid, text, int) from public;
grant execute on function public.get_market_price_board(uuid, text, int) to anon, authenticated;
