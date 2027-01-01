-- AgriCycle · Phase 5 · AI Evaluation Logs & Market Alert Preferences
-- Strictly additive. PGlite + PostgreSQL 16 + Supabase compatible.
-- Does NOT alter public.listings or any historical migration (1..25).

-- ---------------------------------------------------------------------------
-- 1. Market Alert Preferences (Opt-out support, Req 5.6)
-- ---------------------------------------------------------------------------
create table public.market_alert_preferences (
  user_id uuid primary key references public.users (id) on delete cascade,
  supply_match_alerts boolean not null default true,
  shortage_alerts boolean not null default true,
  price_volatility_alerts boolean not null default true,
  opted_out_all boolean not null default false,
  updated_at timestamptz not null default now()
);
create trigger market_alert_prefs_touch before update on public.market_alert_preferences
  for each row execute function public.touch_updated_at();

alter table public.market_alert_preferences enable row level security;
revoke all on public.market_alert_preferences from public, anon, authenticated;
grant select on public.market_alert_preferences to authenticated;

create policy market_alert_prefs_owner_read on public.market_alert_preferences for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

-- ---------------------------------------------------------------------------
-- 2. AI Evaluation Runs (Admin-only quality tracking, Req 5.7)
-- ---------------------------------------------------------------------------
create table public.ai_eval_runs (
  id uuid primary key default gen_random_uuid(),
  suite_version text not null check (char_length(trim(suite_version)) between 1 and 40),
  total_cases int not null check (total_cases >= 0),
  passed_cases int not null check (passed_cases >= 0 and passed_cases <= total_cases),
  refusal_accuracy numeric(5, 2) check (refusal_accuracy is null or refusal_accuracy between 0 and 100),
  avg_latency_ms int check (avg_latency_ms is null or avg_latency_ms >= 0),
  notes text check (notes is null or char_length(notes) <= 1000),
  created_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index ai_eval_runs_created_idx on public.ai_eval_runs (created_at desc);

alter table public.ai_eval_runs enable row level security;
revoke all on public.ai_eval_runs from public, anon, authenticated;
grant select on public.ai_eval_runs to authenticated;

create policy ai_eval_runs_admin_read on public.ai_eval_runs for select to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- 3. RPCs
-- ---------------------------------------------------------------------------
create function public.upsert_market_alert_preferences(
  p_supply_match boolean default true,
  p_shortage boolean default true,
  p_price_volatility boolean default true,
  p_opted_out_all boolean default false
) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or public.my_role() is null then raise exception 'AUTH_REQUIRED'; end if;
  insert into public.market_alert_preferences (
    user_id, supply_match_alerts, shortage_alerts, price_volatility_alerts, opted_out_all
  ) values (
    v_uid, coalesce(p_supply_match, true), coalesce(p_shortage, true),
    coalesce(p_price_volatility, true), coalesce(p_opted_out_all, false)
  ) on conflict (user_id) do update set
    supply_match_alerts = excluded.supply_match_alerts,
    shortage_alerts = excluded.shortage_alerts,
    price_volatility_alerts = excluded.price_volatility_alerts,
    opted_out_all = excluded.opted_out_all;
end;
$$;

create function public.should_notify_market_alert(p_user_id uuid, p_alert_kind text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  pref public.market_alert_preferences;
  v_uid uuid := auth.uid();
begin
  if v_uid is null or (v_uid <> p_user_id and not public.is_admin()) then
    raise exception 'FORBIDDEN';
  end if;
  select * into pref from public.market_alert_preferences where user_id = p_user_id;
  if not found then return true; end if;
  if pref.opted_out_all then return false; end if;
  return case p_alert_kind
    when 'supply_match' then pref.supply_match_alerts
    when 'shortage' then pref.shortage_alerts
    when 'price_volatility' then pref.price_volatility_alerts
    else false
  end;
end;
$$;

create function public.record_ai_eval_run(
  p_suite_version text,
  p_total_cases int,
  p_passed_cases int,
  p_refusal_accuracy numeric default null,
  p_avg_latency_ms int default null,
  p_notes text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
begin
  if v_uid is null or not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  insert into public.ai_eval_runs (
    suite_version, total_cases, passed_cases, refusal_accuracy, avg_latency_ms, notes, created_by
  ) values (
    trim(p_suite_version), p_total_cases, p_passed_cases, p_refusal_accuracy, p_avg_latency_ms,
    nullif(trim(coalesce(p_notes, '')), ''), v_uid
  ) returning id into v_id;
  return v_id;
end;
$$;

revoke all on function
  public.upsert_market_alert_preferences(boolean, boolean, boolean, boolean),
  public.should_notify_market_alert(uuid, text),
  public.record_ai_eval_run(text, int, int, numeric, int, text)
  from public, anon;

grant execute on function
  public.upsert_market_alert_preferences(boolean, boolean, boolean, boolean),
  public.should_notify_market_alert(uuid, text),
  public.record_ai_eval_run(text, int, int, numeric, int, text)
  to authenticated;
