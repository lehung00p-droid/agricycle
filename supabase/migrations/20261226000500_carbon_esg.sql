-- AgriCycle · Mega-Batch C2 · Program 6: Carbon Intelligence & ESG Reporting (Module E)
-- Strictly additive. Reuses existing carbon_ledger (never double-counts platform totals),
-- versions methodology openly with unverified-standard disclaimer, and audits ESG report exports.

create table public.carbon_methodology_versions (
  id uuid primary key default gen_random_uuid(),
  version_code text not null unique check (char_length(version_code) between 3 and 40),
  title text not null check (char_length(title) between 3 and 160),
  source_reference text not null check (char_length(source_reference) between 5 and 500),
  assumptions text not null check (char_length(assumptions) between 10 and 2000),
  is_verified_standard boolean not null default false,
  effective_from date not null default current_date,
  created_at timestamptz not null default now()
);

insert into public.carbon_methodology_versions (
  version_code, title, source_reference, assumptions, is_verified_standard, effective_from
) values (
  'AGC-CO2E-2026.1',
  'AgriCycle Reference Baseline (Unverified Internal Estimate)',
  'Initial reference factors inspired by IPCC waste-diversion baselines and published Vietnam agricultural byproduct studies; pending independent environmental verification.',
  'CO2e_kg = order_quantity * unit_weight_kg * category_factor. Locked on order_items at order placement. Platform aggregates sum seller-side ledger entries only (plus negative reversals) to prevent double-counting. Not a certified carbon credit or ISO 14064 assurance statement.',
  false,
  '2026-12-26'
) on conflict (version_code) do nothing;

create table public.esg_report_exports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  organization_id uuid references public.organizations (id) on delete set null,
  period_start date not null,
  period_end date not null,
  format text not null check (format in ('csv', 'json')),
  total_mass_kg numeric(14, 2) not null default 0 check (total_mass_kg >= 0),
  total_co2e_kg numeric(14, 4) not null default 0,
  methodology_version text not null references public.carbon_methodology_versions (version_code),
  created_at timestamptz not null default clock_timestamp()
);

create index esg_exports_user_idx on public.esg_report_exports (user_id, created_at desc);
create index esg_exports_org_idx on public.esg_report_exports (organization_id, created_at desc) where organization_id is not null;

alter table public.carbon_methodology_versions enable row level security;
alter table public.esg_report_exports enable row level security;

revoke all on public.carbon_methodology_versions, public.esg_report_exports from public, anon, authenticated;
grant select on public.carbon_methodology_versions to anon, authenticated;
grant select on public.esg_report_exports to authenticated;

create policy carbon_methodology_read on public.carbon_methodology_versions
  for select to anon, authenticated using (true);

create policy esg_exports_read on public.esg_report_exports
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (organization_id is not null and public.has_org_role(organization_id, array['owner', 'admin', 'finance_viewer']))
    or public.is_admin()
  );

-- Authoritative time-series & category carbon analytics RPC.
-- Platform scope sums seller-side ledger rows only (earn + reverse) to avoid double counting.
create function public.get_carbon_analytics(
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
      'recovered_mass_kg', v_total_mass,
      'completed_items', v_completed_items,
      'active_batches', v_batches
    ),
    'monthly_series', v_monthly,
    'by_category', v_by_cat,
    'methodology', v_method
  );
end;
$$;

create function public.record_esg_export(
  p_org_id uuid,
  p_period_start date,
  p_period_end date,
  p_format text,
  p_mass_kg numeric,
  p_co2e_kg numeric,
  p_version text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
begin
  if v_uid is null or public.my_role() is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_org_id is not null and not (public.is_org_member(p_org_id) or public.is_admin()) then
    raise exception 'FORBIDDEN';
  end if;
  insert into public.esg_report_exports (
    user_id, organization_id, period_start, period_end, format,
    total_mass_kg, total_co2e_kg, methodology_version
  ) values (
    v_uid, p_org_id, p_period_start, p_period_end, p_format,
    greatest(coalesce(p_mass_kg, 0), 0), coalesce(p_co2e_kg, 0), p_version
  ) returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.get_carbon_analytics(text, uuid, int),
  public.record_esg_export(uuid, date, date, text, numeric, numeric, text) from public, anon;

grant execute on function public.get_carbon_analytics(text, uuid, int) to anon, authenticated;
grant execute on function public.record_esg_export(uuid, date, date, text, numeric, numeric, text) to authenticated;
