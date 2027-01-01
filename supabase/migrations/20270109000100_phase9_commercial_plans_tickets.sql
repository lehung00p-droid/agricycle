-- AgriCycle · Phase 9 · Commercial Fee Configs, Subscription Plans/Entitlements, Org API Keys & Support Tickets SLA
-- Strictly additive & backward compatible. Does NOT modify public.listings or migrations 1-27.
-- Keeps live_charging_enabled = false and live_billing_enabled = false by default (COD-only pilot).

-- ---------------------------------------------------------------------------
-- 1. Support Tickets & SLA / Escalation
-- ---------------------------------------------------------------------------
create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.users (id) on delete cascade,
  org_id uuid references public.organizations (id) on delete set null,
  category text not null check (category in (
    'onboarding', 'order', 'dispute', 'logistics', 'billing', 'esg', 'technical', 'other'
  )),
  subject text not null check (char_length(trim(subject)) between 3 and 200),
  description text not null check (char_length(trim(description)) between 5 and 4000),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),
  status text not null default 'open' check (status in (
    'open', 'triaged', 'in_progress', 'waiting_user', 'resolved', 'closed'
  )),
  assigned_to uuid references public.users (id) on delete set null,
  sla_due_at timestamptz not null,
  escalated_at timestamptz,
  resolution_note text check (resolution_note is null or char_length(resolution_note) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists support_tickets_requester_idx
  on public.support_tickets (requester_id, created_at desc);
create index if not exists support_tickets_org_idx
  on public.support_tickets (org_id) where org_id is not null;
create index if not exists support_tickets_assigned_idx
  on public.support_tickets (assigned_to) where assigned_to is not null;
create index if not exists support_tickets_status_sla_idx
  on public.support_tickets (status, sla_due_at);

drop trigger if exists support_tickets_touch on public.support_tickets;
create trigger support_tickets_touch before update on public.support_tickets
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 2. Commercial Fee Configs & Order Fee Snapshots
-- ---------------------------------------------------------------------------
create table if not exists public.commercial_fee_configs (
  id uuid primary key default gen_random_uuid(),
  version text not null unique check (char_length(trim(version)) between 3 and 40),
  fee_type text not null check (fee_type in (
    'platform_commission', 'logistics_service', 'esg_report', 'api_usage'
  )),
  rate_bps integer not null check (rate_bps between 0 and 3000),
  payer text not null check (payer in ('seller', 'buyer', 'split')),
  waiver_pct integer not null default 0 check (waiver_pct between 0 and 100),
  live_charging_enabled boolean not null default false,
  effective_from timestamptz not null default now(),
  notes text check (notes is null or char_length(notes) <= 1000),
  created_at timestamptz not null default now()
);

insert into public.commercial_fee_configs (
  version, fee_type, rate_bps, payer, waiver_pct, live_charging_enabled, effective_from, notes
) values (
  'FEE-2027.1-PILOT',
  'platform_commission',
  200,
  'seller',
  100,
  false,
  now(),
  'Pilot policy: 2.00% reference rate, 100% pilot waiver, live_charging_enabled=false'
) on conflict (version) do nothing;

create table if not exists public.order_fee_snapshots (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  fee_config_id uuid not null references public.commercial_fee_configs (id),
  fee_version text not null,
  gross_vnd bigint not null check (gross_vnd >= 0),
  rate_bps integer not null check (rate_bps between 0 and 3000),
  waiver_pct integer not null default 0 check (waiver_pct between 0 and 100),
  calculated_fee_vnd bigint not null check (calculated_fee_vnd >= 0),
  waived_vnd bigint not null default 0 check (waived_vnd >= 0),
  net_fee_vnd bigint not null check (net_fee_vnd >= 0),
  payer text not null check (payer in ('seller', 'buyer', 'split')),
  charged_live boolean not null default false,
  created_at timestamptz not null default now(),
  unique (order_id, fee_config_id)
);

create index if not exists order_fee_snapshots_order_idx
  on public.order_fee_snapshots (order_id);
create index if not exists order_fee_snapshots_config_idx
  on public.order_fee_snapshots (fee_config_id);

-- ---------------------------------------------------------------------------
-- 3. Subscription Plans, Organization Subscriptions & Org API Keys
-- ---------------------------------------------------------------------------
create table if not exists public.subscription_plans (
  code text primary key check (code ~ '^[a-z0-9_]+$' and char_length(code) between 2 and 40),
  name_vi text not null,
  name_en text not null,
  monthly_price_vnd bigint not null default 0 check (monthly_price_vnd >= 0),
  max_members integer not null check (max_members >= 1),
  max_api_keys integer not null default 0 check (max_api_keys >= 0),
  daily_api_quota integer not null default 0 check (daily_api_quota >= 0),
  esg_export_enabled boolean not null default false,
  bulk_csv_enabled boolean not null default false,
  live_billing_enabled boolean not null default false,
  created_at timestamptz not null default now()
);

insert into public.subscription_plans (
  code, name_vi, name_en, monthly_price_vnd, max_members, max_api_keys, daily_api_quota,
  esg_export_enabled, bulk_csv_enabled, live_billing_enabled
) values
  ('free', 'Gói Miễn phí (Hộ dân / Thử nghiệm)', 'Free (Household / Starter)', 0, 5, 0, 0, false, false, false),
  ('coop_pro', 'Gói Hợp tác xã (Pilot)', 'Cooperative Pro (Pilot)', 0, 25, 2, 1000, true, true, false),
  ('enterprise', 'Gói Doanh nghiệp (Tùy chỉnh)', 'Enterprise (Custom)', 0, 200, 10, 10000, true, true, false)
on conflict (code) do nothing;

create table if not exists public.organization_subscriptions (
  org_id uuid primary key references public.organizations (id) on delete cascade,
  plan_code text not null references public.subscription_plans (code),
  status text not null default 'trial' check (status in ('trial', 'active', 'expired', 'downgraded')),
  trial_ends_at timestamptz,
  current_period_end timestamptz,
  updated_by uuid references public.users (id) on delete set null,
  updated_at timestamptz not null default now()
);

create index if not exists org_subscriptions_plan_idx
  on public.organization_subscriptions (plan_code);
create index if not exists org_subscriptions_updated_by_idx
  on public.organization_subscriptions (updated_by) where updated_by is not null;

create table if not exists public.org_api_keys (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  key_prefix text not null check (char_length(key_prefix) between 4 and 16),
  key_hash text not null unique check (key_hash ~ '^[a-f0-9]{64}$'),
  scopes text[] not null default array['read:listings']::text[] check (cardinality(scopes) >= 1),
  daily_quota integer not null default 100 check (daily_quota between 1 and 100000),
  revoked_at timestamptz,
  created_by uuid not null references public.users (id),
  created_at timestamptz not null default now()
);

create index if not exists org_api_keys_org_idx
  on public.org_api_keys (org_id, created_at desc);
create index if not exists org_api_keys_created_by_idx
  on public.org_api_keys (created_by);

-- ---------------------------------------------------------------------------
-- 4. Feature Flags (Safe Defaults)
-- ---------------------------------------------------------------------------
insert into public.feature_flags (key, enabled, description) values
  ('commercial.live_charging_enabled', false, 'Gate live transaction fee charging (must remain false until approval)'),
  ('commercial.live_billing_enabled', false, 'Gate live SaaS subscription billing (must remain false until approval)'),
  ('pilot.cam_lam_straw_enabled', true, 'Enable Cam Lam / Khanh Hoa pilot scope configuration')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- 5. RLS & Least-Privilege Grants
-- ---------------------------------------------------------------------------
alter table public.support_tickets enable row level security;
alter table public.commercial_fee_configs enable row level security;
alter table public.order_fee_snapshots enable row level security;
alter table public.subscription_plans enable row level security;
alter table public.organization_subscriptions enable row level security;
alter table public.org_api_keys enable row level security;

revoke all on table public.support_tickets from public, anon, authenticated;
revoke all on table public.commercial_fee_configs from public, anon, authenticated;
revoke all on table public.order_fee_snapshots from public, anon, authenticated;
revoke all on table public.subscription_plans from public, anon, authenticated;
revoke all on table public.organization_subscriptions from public, anon, authenticated;
revoke all on table public.org_api_keys from public, anon, authenticated;

grant select on table public.support_tickets to authenticated;
grant select on table public.commercial_fee_configs to anon, authenticated;
grant insert, update, delete on table public.commercial_fee_configs to authenticated;
grant select on table public.order_fee_snapshots to authenticated;
grant select on table public.subscription_plans to anon, authenticated;
grant insert, update, delete on table public.subscription_plans to authenticated;
grant select on table public.organization_subscriptions to authenticated;
grant select on table public.org_api_keys to authenticated;

drop policy if exists support_tickets_select on public.support_tickets;
create policy support_tickets_select on public.support_tickets for select to authenticated using (
  requester_id = (select auth.uid())
  or assigned_to = (select auth.uid())
  or (org_id is not null and public.is_org_member(org_id))
  or public.is_admin()
);

drop policy if exists commercial_fee_configs_select on public.commercial_fee_configs;
create policy commercial_fee_configs_select on public.commercial_fee_configs for select to anon, authenticated using (true);
drop policy if exists commercial_fee_configs_insert on public.commercial_fee_configs;
create policy commercial_fee_configs_insert on public.commercial_fee_configs for insert to authenticated with check (public.is_admin());
drop policy if exists commercial_fee_configs_update on public.commercial_fee_configs;
create policy commercial_fee_configs_update on public.commercial_fee_configs for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists commercial_fee_configs_delete on public.commercial_fee_configs;
create policy commercial_fee_configs_delete on public.commercial_fee_configs for delete to authenticated using (public.is_admin());

drop policy if exists order_fee_snapshots_select on public.order_fee_snapshots;
create policy order_fee_snapshots_select on public.order_fee_snapshots for select to authenticated using (
  public.is_admin()
  or exists (select 1 from public.orders o where o.id = order_id and o.buyer_id = (select auth.uid()))
  or exists (select 1 from public.order_items oi where oi.order_id = order_id and oi.farmer_id = (select auth.uid()))
);

drop policy if exists subscription_plans_select on public.subscription_plans;
create policy subscription_plans_select on public.subscription_plans for select to anon, authenticated using (true);
drop policy if exists subscription_plans_insert on public.subscription_plans;
create policy subscription_plans_insert on public.subscription_plans for insert to authenticated with check (public.is_admin());
drop policy if exists subscription_plans_update on public.subscription_plans;
create policy subscription_plans_update on public.subscription_plans for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists subscription_plans_delete on public.subscription_plans;
create policy subscription_plans_delete on public.subscription_plans for delete to authenticated using (public.is_admin());

drop policy if exists org_subscriptions_select on public.organization_subscriptions;
create policy org_subscriptions_select on public.organization_subscriptions for select to authenticated using (
  public.is_org_member(org_id) or public.is_admin()
);

drop policy if exists org_api_keys_select on public.org_api_keys;
create policy org_api_keys_select on public.org_api_keys for select to authenticated using (
  public.has_org_role(org_id, array['owner', 'admin']) or public.is_admin()
);

-- ---------------------------------------------------------------------------
-- 6. SECURITY DEFINER RPCs
-- ---------------------------------------------------------------------------
create or replace function public.create_support_ticket(
  p_category text,
  p_subject text,
  p_description text,
  p_priority text default 'normal',
  p_org_id uuid default null
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_sla_hours integer;
  v_id uuid;
begin
  if v_uid is null or public.my_role() is null then
    raise exception 'AUTH_REQUIRED';
  end if;
  if p_org_id is not null and not (public.is_org_member(p_org_id) or public.is_admin()) then
    raise exception 'FORBIDDEN_ORG';
  end if;
  v_sla_hours := case p_priority
    when 'urgent' then 4
    when 'high' then 12
    when 'low' then 72
    else 48
  end;
  insert into public.support_tickets (
    requester_id, org_id, category, subject, description, priority, status, sla_due_at
  ) values (
    v_uid, p_org_id, p_category, trim(p_subject), trim(p_description), p_priority, 'open',
    now() + make_interval(hours => v_sla_hours)
  ) returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.update_support_ticket_status(
  p_ticket_id uuid,
  p_status text,
  p_assigned_to uuid default null,
  p_resolution_note text default null,
  p_escalate boolean default false
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.support_tickets;
begin
  if not public.is_admin() then
    raise exception 'ADMIN_ONLY';
  end if;
  update public.support_tickets
  set status = p_status,
      assigned_to = coalesce(p_assigned_to, assigned_to),
      resolution_note = coalesce(p_resolution_note, resolution_note),
      escalated_at = case when p_escalate then coalesce(escalated_at, now()) else escalated_at end
  where id = p_ticket_id
  returning * into v_row;
  if v_row.id is null then
    raise exception 'TICKET_NOT_FOUND';
  end if;
  insert into public.admin_audit_logs (actor_id, action, target_type, target_id, details)
  values (
    v_uid,
    case when p_escalate then 'support_ticket.escalated' else 'support_ticket.updated' end,
    'support_ticket',
    v_row.id::text,
    jsonb_build_object(
      'status', v_row.status,
      'assigned_to', v_row.assigned_to,
      'escalated', p_escalate
    )
  );
  return to_jsonb(v_row);
end;
$$;

create or replace function public.set_organization_plan(
  p_org_id uuid,
  p_plan_code text,
  p_status text default 'active',
  p_trial_ends_at timestamptz default null,
  p_period_end timestamptz default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.organization_subscriptions;
begin
  if not public.is_admin() then
    raise exception 'ADMIN_ONLY';
  end if;
  if not exists (select 1 from public.subscription_plans where code = p_plan_code) then
    raise exception 'INVALID_PLAN';
  end if;
  if not exists (select 1 from public.organizations where id = p_org_id) then
    raise exception 'ORG_NOT_FOUND';
  end if;
  insert into public.organization_subscriptions (
    org_id, plan_code, status, trial_ends_at, current_period_end, updated_by, updated_at
  ) values (
    p_org_id, p_plan_code, p_status, p_trial_ends_at, p_period_end, v_uid, now()
  )
  on conflict (org_id) do update set
    plan_code = excluded.plan_code,
    status = excluded.status,
    trial_ends_at = excluded.trial_ends_at,
    current_period_end = excluded.current_period_end,
    updated_by = excluded.updated_by,
    updated_at = now()
  returning * into v_row;

  insert into public.admin_audit_logs (actor_id, action, target_type, target_id, details)
  values (
    v_uid, 'org_plan.updated', 'organization', p_org_id::text,
    jsonb_build_object('plan_code', p_plan_code, 'status', p_status, 'trial_ends_at', p_trial_ends_at, 'period_end', p_period_end)
  );
  insert into public.organization_audit_logs (org_id, actor_id, action, target_type, target_id, details)
  values (
    p_org_id, v_uid, 'subscription.updated', 'subscription_plan', p_plan_code,
    jsonb_build_object('status', p_status, 'trial_ends_at', p_trial_ends_at, 'period_end', p_period_end)
  );
  return to_jsonb(v_row);
end;
$$;

create or replace function public.check_org_entitlement(
  p_org_id uuid,
  p_feature text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sub public.organization_subscriptions;
  v_plan public.subscription_plans;
  v_effective_plan text := 'free';
  v_effective_status text := 'none';
  v_reason text := 'no_subscription';
  v_allowed boolean := false;
begin
  if auth.uid() is null or not (public.is_org_member(p_org_id) or public.is_admin()) then
    raise exception 'FORBIDDEN_ORG';
  end if;

  select * into v_sub from public.organization_subscriptions where org_id = p_org_id;
  if v_sub.org_id is not null then
    if v_sub.status in ('expired', 'downgraded') then
      v_effective_plan := 'free';
      v_effective_status := v_sub.status;
      v_reason := 'subscription_' || v_sub.status;
    elsif v_sub.status = 'trial' and v_sub.trial_ends_at is not null and v_sub.trial_ends_at < now() then
      v_effective_plan := 'free';
      v_effective_status := 'expired';
      v_reason := 'trial_expired';
    elsif v_sub.status = 'active' and v_sub.current_period_end is not null and v_sub.current_period_end < now() then
      v_effective_plan := 'free';
      v_effective_status := 'expired';
      v_reason := 'period_expired';
    else
      v_effective_plan := v_sub.plan_code;
      v_effective_status := v_sub.status;
      v_reason := 'active';
    end if;
  end if;

  select * into v_plan from public.subscription_plans where code = v_effective_plan;
  v_allowed := case p_feature
    when 'api_access' then (v_plan.max_api_keys > 0 and v_plan.daily_api_quota > 0)
    when 'esg_export' then v_plan.esg_export_enabled
    when 'bulk_csv' then v_plan.bulk_csv_enabled
    else false
  end;

  return jsonb_build_object(
    'allowed', v_allowed,
    'feature', p_feature,
    'effective_plan', v_effective_plan,
    'status', v_effective_status,
    'max_members', v_plan.max_members,
    'max_api_keys', v_plan.max_api_keys,
    'daily_api_quota', v_plan.daily_api_quota,
    'reason', v_reason
  );
end;
$$;

create or replace function public.issue_org_api_key(
  p_org_id uuid,
  p_key_prefix text,
  p_key_hash text,
  p_scopes text[],
  p_daily_quota integer default null
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_ent jsonb;
  v_active_cnt integer;
  v_max_keys integer;
  v_max_quota integer;
  v_quota integer;
  v_id uuid;
begin
  if v_uid is null or not (public.has_org_role(p_org_id, array['owner', 'admin']) or public.is_admin()) then
    raise exception 'FORBIDDEN_ORG_ROLE';
  end if;

  v_ent := public.check_org_entitlement(p_org_id, 'api_access');
  if not coalesce((v_ent->>'allowed')::boolean, false) then
    raise exception 'PLAN_ENTITLEMENT_DENIED';
  end if;

  v_max_keys := (v_ent->>'max_api_keys')::integer;
  v_max_quota := (v_ent->>'daily_api_quota')::integer;

  select count(*)::integer into v_active_cnt
  from public.org_api_keys
  where org_id = p_org_id and revoked_at is null;

  if v_active_cnt >= v_max_keys then
    raise exception 'API_KEY_LIMIT_REACHED';
  end if;

  v_quota := coalesce(p_daily_quota, v_max_quota);
  if v_quota < 1 or v_quota > v_max_quota then
    raise exception 'API_QUOTA_EXCEEDS_PLAN';
  end if;

  insert into public.org_api_keys (org_id, key_prefix, key_hash, scopes, daily_quota, created_by)
  values (p_org_id, p_key_prefix, p_key_hash, p_scopes, v_quota, v_uid)
  returning id into v_id;

  insert into public.organization_audit_logs (org_id, actor_id, action, target_type, target_id, details)
  values (
    p_org_id, v_uid, 'api_key.issued', 'org_api_key', v_id::text,
    jsonb_build_object('key_prefix', p_key_prefix, 'daily_quota', v_quota, 'scopes', p_scopes)
  );
  return v_id;
end;
$$;

create or replace function public.revoke_org_api_key(
  p_key_id uuid
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_org_id uuid;
  v_updated integer;
begin
  select org_id into v_org_id from public.org_api_keys where id = p_key_id;
  if v_org_id is null then
    raise exception 'API_KEY_NOT_FOUND';
  end if;
  if v_uid is null or not (public.has_org_role(v_org_id, array['owner', 'admin']) or public.is_admin()) then
    raise exception 'FORBIDDEN_ORG_ROLE';
  end if;

  update public.org_api_keys
  set revoked_at = now()
  where id = p_key_id and revoked_at is null;
  get diagnostics v_updated = row_count;

  if v_updated > 0 then
    insert into public.organization_audit_logs (org_id, actor_id, action, target_type, target_id, details)
    values (v_org_id, v_uid, 'api_key.revoked', 'org_api_key', p_key_id::text, '{}'::jsonb);
  end if;
  return v_updated > 0;
end;
$$;

revoke all on function public.create_support_ticket(text, text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.create_support_ticket(text, text, text, text, uuid) to authenticated;

revoke all on function public.update_support_ticket_status(uuid, text, uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.update_support_ticket_status(uuid, text, uuid, text, boolean) to authenticated;

revoke all on function public.set_organization_plan(uuid, text, text, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.set_organization_plan(uuid, text, text, timestamptz, timestamptz) to authenticated;

revoke all on function public.check_org_entitlement(uuid, text) from public, anon, authenticated;
grant execute on function public.check_org_entitlement(uuid, text) to authenticated;

revoke all on function public.issue_org_api_key(uuid, text, text, text[], integer) from public, anon, authenticated;
grant execute on function public.issue_org_api_key(uuid, text, text, text[], integer) to authenticated;

revoke all on function public.revoke_org_api_key(uuid) from public, anon, authenticated;
grant execute on function public.revoke_org_api_key(uuid) to authenticated;
