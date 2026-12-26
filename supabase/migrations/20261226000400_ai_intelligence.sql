-- AgriCycle · Mega-Batch C1 · Program 4: AI Agricultural Intelligence (Module B)
-- Strictly additive. Stores structured AI invocation audit logs (never raw base64 images or PII)
-- and computes real DB market price benchmarks from active listings & open buyer demands.

create table public.ai_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  organization_id uuid references public.organizations (id) on delete set null,
  task_type text not null check (task_type in (
    'classify_byproduct', 'draft_listing', 'reuse_advisor', 'supply_assistant', 'buyer_match'
  )),
  provider text not null check (provider in ('gemini', 'openai', 'unconfigured')),
  model text check (model is null or char_length(model) <= 100),
  status text not null check (status in ('ok', 'error', 'unconfigured', 'rate_limited')),
  latency_ms int check (latency_ms is null or latency_ms >= 0),
  input_summary jsonb not null default '{}'::jsonb,
  output_payload jsonb not null default '{}'::jsonb,
  error_code text check (error_code is null or char_length(error_code) <= 80),
  created_at timestamptz not null default clock_timestamp()
);

create index ai_runs_user_idx on public.ai_runs (user_id, created_at desc);
create index ai_runs_created_idx on public.ai_runs (created_at desc);
create index ai_runs_org_idx on public.ai_runs (organization_id) where organization_id is not null;

alter table public.ai_runs enable row level security;
revoke all on public.ai_runs from public, anon, authenticated;
grant select on public.ai_runs to authenticated;

create policy ai_runs_select on public.ai_runs for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

create function public.log_ai_run(
  p_task_type text,
  p_provider text,
  p_model text,
  p_status text,
  p_latency_ms int,
  p_input_summary jsonb,
  p_output_payload jsonb,
  p_error_code text default null,
  p_org_id uuid default null
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
begin
  if v_uid is null or public.my_role() is null then
    raise exception 'AUTH_REQUIRED';
  end if;
  if p_org_id is not null and not (public.is_org_member(p_org_id) or public.is_admin()) then
    raise exception 'FORBIDDEN';
  end if;
  insert into public.ai_runs (
    user_id, organization_id, task_type, provider, model, status,
    latency_ms, input_summary, output_payload, error_code
  ) values (
    v_uid, p_org_id, p_task_type, p_provider,
    nullif(trim(coalesce(p_model, '')), ''), p_status,
    greatest(coalesce(p_latency_ms, 0), 0),
    coalesce(p_input_summary, '{}'::jsonb),
    coalesce(p_output_payload, '{}'::jsonb),
    nullif(trim(coalesce(p_error_code, '')), '')
  ) returning id into v_id;
  return v_id;
end;
$$;

-- Real statistical market reference computed ONLY from active listings & open buyer demands.
-- Returns sufficient_data = false when fewer than 2 active normalized listings exist.
create function public.get_market_price_reference(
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
  v_count int := 0;
  v_min numeric;
  v_median numeric;
  v_avg numeric;
  v_max numeric;
  v_total_stock_kg numeric := 0;
  v_open_demands int := 0;
begin
  with normalized as (
    select
      round(l.price / w.kg_per_unit, 0) as price_per_kg,
      l.stock * w.kg_per_unit as stock_kg
    from public.listings l
    cross join lateral (
      select nullif(public.unit_weight_kg(l.category_id, l.unit), 0) as kg_per_unit
    ) w
    where l.status = 'active'
      and l.deleted_at is null
      and w.kg_per_unit is not null
      and (p_category_id is null or l.category_id = p_category_id)
      and (v_region is null or strpos(lower(coalesce(l.region, '')), v_region) > 0)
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

  select count(*)::int into v_open_demands
  from public.buyer_demands d
  where d.status = 'open'
    and (p_category_id is null or d.category_id = p_category_id)
    and (v_region is null or strpos(lower(coalesce(d.delivery_region, '')), v_region) > 0);

  return jsonb_build_object(
    'sufficient_data', v_count >= 2,
    'listing_count', v_count,
    'min_vnd_per_kg', case when v_count >= 2 then v_min else null end,
    'median_vnd_per_kg', case when v_count >= 2 then v_median else null end,
    'avg_vnd_per_kg', case when v_count >= 2 then v_avg else null end,
    'max_vnd_per_kg', case when v_count >= 2 then v_max else null end,
    'total_stock_kg', v_total_stock_kg,
    'open_demands_count', v_open_demands,
    'source', 'active_db_listings'
  );
end;
$$;

revoke all on function public.log_ai_run(text, text, text, text, int, jsonb, jsonb, text, uuid),
  public.get_market_price_reference(uuid, text) from public, anon;

grant execute on function public.log_ai_run(text, text, text, text, int, jsonb, jsonb, text, uuid) to authenticated;
grant execute on function public.get_market_price_reference(uuid, text) to anon, authenticated;
