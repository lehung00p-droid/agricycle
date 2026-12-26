-- AgriCycle · Mega-Batch B1 · Organizations / HTX RBAC (Module F) + Marketplace B2B (Module A)
-- Strictly additive. Preserves all Program 1C payment, stock, location and RLS invariants.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- 1. Organizations & Team RBAC
-- ---------------------------------------------------------------------------
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 80),
  name text not null check (char_length(trim(name)) between 2 and 120),
  org_type text not null check (org_type in (
    'cooperative', 'agribusiness', 'processing_plant',
    'buyer_enterprise', 'supplier_enterprise', 'logistics_partner'
  )),
  tax_code text check (tax_code is null or char_length(trim(tax_code)) between 4 and 40),
  region text check (region is null or char_length(trim(region)) <= 100),
  description text check (description is null or char_length(description) <= 2000),
  verification_status text not null default 'unverified'
    check (verification_status in ('unverified', 'pending', 'verified', 'rejected')),
  verified_by uuid references public.users (id),
  verified_at timestamptz,
  created_by uuid not null references public.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index organizations_type_idx on public.organizations (org_type, verification_status);
create index organizations_region_idx on public.organizations (region);
create trigger organizations_touch before update on public.organizations
  for each row execute function public.touch_updated_at();

create table public.organization_members (
  org_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  role text not null check (role in (
    'owner', 'admin', 'sales_manager', 'procurement_manager',
    'logistics_operator', 'finance_viewer', 'member'
  )),
  status text not null default 'active' check (status in ('active', 'suspended')),
  invited_by uuid references public.users (id),
  joined_at timestamptz not null default now(),
  primary key (org_id, user_id)
);
create index org_members_user_idx on public.organization_members (user_id, status);

create table public.organization_invitations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  email text not null check (char_length(trim(email)) between 5 and 200),
  role text not null check (role in (
    'admin', 'sales_manager', 'procurement_manager',
    'logistics_operator', 'finance_viewer', 'member'
  )),
  token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  invited_by uuid not null references public.users (id),
  expires_at timestamptz not null,
  accepted_by uuid references public.users (id),
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);
create index org_invitations_org_idx on public.organization_invitations (org_id, accepted_at);

create table public.organization_audit_logs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  actor_id uuid references public.users (id),
  action text not null check (char_length(action) between 2 and 80),
  target_type text,
  target_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default clock_timestamp()
);
create index org_audit_org_idx on public.organization_audit_logs (org_id, created_at desc);

create table public.favorite_suppliers (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references public.users (id) on delete cascade,
  farmer_id uuid references public.users (id) on delete cascade,
  organization_id uuid references public.organizations (id) on delete cascade,
  created_at timestamptz not null default now(),
  check ((farmer_id is not null) <> (organization_id is not null))
);
create unique index fav_suppliers_farmer_uniq on public.favorite_suppliers (buyer_id, farmer_id) where farmer_id is not null;
create unique index fav_suppliers_org_uniq on public.favorite_suppliers (buyer_id, organization_id) where organization_id is not null;
create index fav_suppliers_buyer_idx on public.favorite_suppliers (buyer_id, created_at desc);

-- Append-only guard for organization audit logs
create function public.prevent_org_audit_mutation() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'AUDIT_LOG_IMMUTABLE';
end;
$$;
create trigger org_audit_immutable before update or delete on public.organization_audit_logs
  for each row execute function public.prevent_org_audit_mutation();

-- Helper functions (security definer avoids RLS recursion)
create function public.is_org_member(p_org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.my_role() is not null and exists (
    select 1 from public.organization_members m
    where m.org_id = p_org and m.user_id = auth.uid() and m.status = 'active'
  );
$$;

create function public.has_org_role(p_org uuid, p_roles text[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.my_role() is not null and exists (
    select 1 from public.organization_members m
    where m.org_id = p_org and m.user_id = auth.uid() and m.status = 'active'
      and m.role = any (p_roles)
  );
$$;

create function public.log_org_event(
  p_org uuid, p_actor uuid, p_action text, p_target_type text, p_target_id text, p_details jsonb default '{}'::jsonb
) returns void language sql security definer set search_path = '' as $$
  insert into public.organization_audit_logs (org_id, actor_id, action, target_type, target_id, details)
  values (p_org, p_actor, p_action, p_target_type, p_target_id, coalesce(p_details, '{}'::jsonb));
$$;
revoke all on function public.log_org_event(uuid, uuid, text, text, text, jsonb) from public, anon, authenticated;

-- RLS & Privileges
alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.organization_invitations enable row level security;
alter table public.organization_audit_logs enable row level security;
alter table public.favorite_suppliers enable row level security;

revoke all on public.organizations, public.organization_members,
  public.organization_invitations, public.organization_audit_logs,
  public.favorite_suppliers from public, anon, authenticated;

grant select on public.organizations to anon, authenticated;
grant select on public.organization_members, public.organization_invitations,
  public.organization_audit_logs to authenticated;
grant select, insert, delete on public.favorite_suppliers to authenticated;

create policy orgs_public_read on public.organizations for select to anon, authenticated using (true);
create policy org_members_read on public.organization_members for select to authenticated
  using (user_id = (select auth.uid()) or public.is_org_member(org_id) or public.is_admin());
create policy org_invites_read on public.organization_invitations for select to authenticated
  using (public.has_org_role(org_id, array['owner', 'admin']) or public.is_admin());
create policy org_audit_read on public.organization_audit_logs for select to authenticated
  using (public.has_org_role(org_id, array['owner', 'admin', 'finance_viewer']) or public.is_admin());

create policy fav_suppliers_own_read on public.favorite_suppliers for select to authenticated
  using (buyer_id = (select auth.uid()) and (select public.my_role()) is not null);
create policy fav_suppliers_own_insert on public.favorite_suppliers for insert to authenticated
  with check (buyer_id = (select auth.uid()) and (select public.my_role()) is not null);
create policy fav_suppliers_own_delete on public.favorite_suppliers for delete to authenticated
  using (buyer_id = (select auth.uid()) and (select public.my_role()) is not null);

-- ---------------------------------------------------------------------------
-- 2. Organization Management RPCs
-- ---------------------------------------------------------------------------
create function public.create_organization(
  p_name text, p_slug text, p_org_type text,
  p_tax_code text default null, p_region text default null, p_description text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
begin
  if v_uid is null or public.my_role() is null then raise exception 'AUTH_REQUIRED'; end if;
  insert into public.organizations (name, slug, org_type, tax_code, region, description, created_by)
  values (
    trim(p_name), lower(trim(p_slug)), p_org_type,
    nullif(trim(coalesce(p_tax_code, '')), ''),
    nullif(trim(coalesce(p_region, '')), ''),
    nullif(trim(coalesce(p_description, '')), ''),
    v_uid
  ) returning id into v_id;

  insert into public.organization_members (org_id, user_id, role, status, invited_by)
  values (v_id, v_uid, 'owner', 'active', v_uid);

  perform public.log_org_event(v_id, v_uid, 'org.created', 'organization', v_id::text,
    jsonb_build_object('org_type', p_org_type, 'slug', lower(trim(p_slug))));
  return v_id;
end;
$$;

create function public.update_organization(
  p_org_id uuid, p_name text, p_tax_code text default null,
  p_region text default null, p_description text default null
) returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if not (public.has_org_role(p_org_id, array['owner', 'admin']) or public.is_admin()) then
    raise exception 'FORBIDDEN';
  end if;
  update public.organizations set
    name = trim(p_name),
    tax_code = nullif(trim(coalesce(p_tax_code, '')), ''),
    region = nullif(trim(coalesce(p_region, '')), ''),
    description = nullif(trim(coalesce(p_description, '')), '')
  where id = p_org_id;
  if not found then raise exception 'NOT_FOUND'; end if;
  perform public.log_org_event(p_org_id, v_uid, 'org.updated', 'organization', p_org_id::text, '{}'::jsonb);
end;
$$;

create function public.request_org_verification(p_org_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if not public.has_org_role(p_org_id, array['owner', 'admin']) then raise exception 'FORBIDDEN'; end if;
  update public.organizations set verification_status = 'pending'
  where id = p_org_id and verification_status in ('unverified', 'rejected');
  if not found then raise exception 'INVALID_STATE'; end if;
  perform public.log_org_event(p_org_id, v_uid, 'org.verification_requested', 'organization', p_org_id::text, '{}'::jsonb);
end;
$$;

create function public.admin_verify_organization(p_org_id uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  if p_status not in ('verified', 'rejected', 'pending', 'unverified') then raise exception 'INVALID_STATUS'; end if;
  update public.organizations set
    verification_status = p_status,
    verified_by = case when p_status = 'verified' then v_uid else null end,
    verified_at = case when p_status = 'verified' then now() else null end
  where id = p_org_id;
  if not found then raise exception 'NOT_FOUND'; end if;
  perform public.log_org_event(p_org_id, v_uid, 'org.verification_changed', 'organization', p_org_id::text,
    jsonb_build_object('status', p_status));
end;
$$;

create function public.invite_org_member(
  p_org_id uuid, p_email text, p_role text, p_token_hash text, p_expires_at timestamptz
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
begin
  if not (public.has_org_role(p_org_id, array['owner', 'admin']) or public.is_admin()) then
    raise exception 'FORBIDDEN';
  end if;
  if p_expires_at <= now() then raise exception 'INVALID_EXPIRY'; end if;
  insert into public.organization_invitations (org_id, email, role, token_hash, invited_by, expires_at)
  values (p_org_id, lower(trim(p_email)), p_role, lower(trim(p_token_hash)), v_uid, p_expires_at)
  returning id into v_id;
  perform public.log_org_event(p_org_id, v_uid, 'member.invited', 'invitation', v_id::text,
    jsonb_build_object('role', p_role));
  return v_id;
end;
$$;

create function public.accept_org_invitation(p_token text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_hash text;
  inv public.organization_invitations;
begin
  if v_uid is null or public.my_role() is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_token is null or char_length(trim(p_token)) < 16 then raise exception 'INVALID_INVITE'; end if;
  v_hash := encode(extensions.digest(convert_to(trim(p_token), 'UTF8'), 'sha256'), 'hex');
  select * into inv from public.organization_invitations
  where token_hash = v_hash and accepted_at is null and expires_at > now()
  for update;
  if not found then raise exception 'INVALID_INVITE'; end if;

  insert into public.organization_members (org_id, user_id, role, status, invited_by)
  values (inv.org_id, v_uid, inv.role, 'active', inv.invited_by)
  on conflict (org_id, user_id) do update
    set status = 'active', role = case when organization_members.role = 'owner' then 'owner' else excluded.role end;

  update public.organization_invitations set accepted_by = v_uid, accepted_at = now() where id = inv.id;
  perform public.log_org_event(inv.org_id, v_uid, 'member.joined', 'user', v_uid::text,
    jsonb_build_object('role', inv.role));
  return inv.org_id;
end;
$$;

create function public.update_org_member_role(p_org_id uuid, p_user_id uuid, p_role text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_current text;
  v_owners int;
begin
  if not (public.has_org_role(p_org_id, array['owner', 'admin']) or public.is_admin()) then
    raise exception 'FORBIDDEN';
  end if;
  if p_role not in ('owner', 'admin', 'sales_manager', 'procurement_manager', 'logistics_operator', 'finance_viewer', 'member') then
    raise exception 'INVALID_ROLE';
  end if;
  -- Prevent non-owner admin from promoting someone to owner
  if p_role = 'owner' and not (public.has_org_role(p_org_id, array['owner']) or public.is_admin()) then
    raise exception 'FORBIDDEN';
  end if;
  select role into v_current from public.organization_members
    where org_id = p_org_id and user_id = p_user_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if v_current = 'owner' and p_role <> 'owner' then
    select count(*) into v_owners from public.organization_members
      where org_id = p_org_id and role = 'owner' and status = 'active';
    if v_owners <= 1 then raise exception 'LAST_OWNER'; end if;
  end if;
  update public.organization_members set role = p_role where org_id = p_org_id and user_id = p_user_id;
  perform public.log_org_event(p_org_id, v_uid, 'member.role_changed', 'user', p_user_id::text,
    jsonb_build_object('from', v_current, 'to', p_role));
end;
$$;

create function public.remove_org_member(p_org_id uuid, p_user_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_current text;
  v_owners int;
begin
  if v_uid is null or public.my_role() is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_user_id <> v_uid and not (public.has_org_role(p_org_id, array['owner', 'admin']) or public.is_admin()) then
    raise exception 'FORBIDDEN';
  end if;
  select role into v_current from public.organization_members
    where org_id = p_org_id and user_id = p_user_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if v_current = 'owner' then
    select count(*) into v_owners from public.organization_members
      where org_id = p_org_id and role = 'owner' and status = 'active';
    if v_owners <= 1 then raise exception 'LAST_OWNER'; end if;
  end if;
  delete from public.organization_members where org_id = p_org_id and user_id = p_user_id;
  perform public.log_org_event(p_org_id, v_uid, 'member.removed', 'user', p_user_id::text,
    jsonb_build_object('role', v_current));
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Marketplace B2B extensions on public.listings
-- ---------------------------------------------------------------------------
alter table public.listings
  add column organization_id uuid references public.organizations (id) on delete set null,
  add column min_order_qty integer not null default 1 check (min_order_qty >= 1),
  add column moisture_pct numeric(5, 2) check (moisture_pct is null or moisture_pct between 0 and 100),
  add column packaging_type text check (packaging_type is null or char_length(packaging_type) <= 80),
  add column harvest_window text check (harvest_window is null or char_length(harvest_window) <= 100),
  add column bulk_tiers jsonb not null default '[]'::jsonb
    check (jsonb_typeof(bulk_tiers) = 'array' and jsonb_array_length(bulk_tiers) <= 10);

create index listings_org_idx on public.listings (organization_id) where organization_id is not null;
create index listings_moisture_idx on public.listings (moisture_pct) where moisture_pct is not null;

-- Preserve column-level SELECT security from migration 20261225000400_listing_location.sql
grant select (organization_id, min_order_qty, moisture_pct, packaging_type, harvest_window, bulk_tiers)
  on public.listings to anon, authenticated;

-- Validate and resolve tiered bulk unit price strictly on the database
create function public.validate_bulk_tiers(p_base_price numeric, p_tiers jsonb)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare
  elem jsonb;
  v_qty int;
  v_price numeric;
  v_out jsonb := '[]'::jsonb;
begin
  if p_tiers is null then return '[]'::jsonb; end if;
  if jsonb_typeof(p_tiers) <> 'array' or jsonb_array_length(p_tiers) > 10 then
    raise exception 'INVALID_BULK_TIERS';
  end if;
  for elem in select * from jsonb_array_elements(p_tiers) loop
    if jsonb_typeof(elem) <> 'object' then raise exception 'INVALID_BULK_TIERS'; end if;
    v_qty := (elem ->> 'min_qty')::int;
    v_price := (elem ->> 'unit_price')::numeric;
    if v_qty is null or v_qty < 2 or v_qty > 10000000
       or v_price is null or v_price <= 0 or v_price > p_base_price then
      raise exception 'INVALID_BULK_TIERS';
    end if;
    v_out := v_out || jsonb_build_object('min_qty', v_qty, 'unit_price', round(v_price, 0));
  end loop;
  return v_out;
end;
$$;

create function public.effective_unit_price(p_base_price numeric, p_bulk_tiers jsonb, p_qty integer)
returns numeric language sql immutable set search_path = '' as $$
  select coalesce(
    (
      select min((e ->> 'unit_price')::numeric)
      from jsonb_array_elements(coalesce(p_bulk_tiers, '[]'::jsonb)) e
      where (e ->> 'min_qty')::int <= p_qty
        and (e ->> 'unit_price')::numeric > 0
        and (e ->> 'unit_price')::numeric <= p_base_price
    ),
    p_base_price
  );
$$;

-- Extend edit_listing while keeping exact signature & all location privacy invariants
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
  if v_moq is not null and v_moq not between 1 and 1000000 then
    raise exception 'INVALID_LISTING';
  end if;
  if v_moisture is not null and v_moisture not between 0 and 100 then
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
    packaging_type = case when p_fields ? 'packaging_type' then nullif(trim(coalesce(p_fields->>'packaging_type', '')), '') else packaging_type end,
    harvest_window = case when p_fields ? 'harvest_window' then nullif(trim(coalesce(p_fields->>'harvest_window', '')), '') else harvest_window end,
    bulk_tiers = coalesce(v_tiers, bulk_tiers)
  where id = p_id;
  delete from public.listing_images where listing_id = p_id;
  insert into public.listing_images(listing_id, path, position)
    select p_id, path, ord - 1 from unnest(p_images) with ordinality as paths(path, ord);
end;
$$;

-- Extend place_order to enforce MOQ and apply server-side bulk tier pricing
create or replace function public.place_order(
  p_items jsonb,
  p_address jsonb,
  p_payment_method text default 'cod',
  p_delivery_method text default 'ship',
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_user public.users;
  v_order uuid;
  v_subtotal numeric := 0;
  v_fee numeric := 0;
  v_free_over numeric;
  v_name text; v_phone text; v_addr text;
  r record;
  l record;
  v_unit_price numeric;
  v_weight numeric;
  v_co2 numeric;
  v_farmers uuid[] := '{}';
  v_f uuid;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  select * into v_user from public.users where id = v_uid;
  if not found or v_user.is_locked or v_user.deleted_at is not null then
    raise exception 'ACCOUNT_LOCKED';
  end if;
  if p_payment_method not in ('cod', 'payos', 'vnpay', 'mock') then raise exception 'INVALID_PAYMENT_METHOD'; end if;
  if p_delivery_method not in ('ship', 'pickup') then raise exception 'INVALID_DELIVERY_METHOD'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0
     or jsonb_array_length(p_items) > 50 then
    raise exception 'EMPTY_CART';
  end if;

  v_name := trim(coalesce(p_address ->> 'full_name', ''));
  v_phone := trim(coalesce(p_address ->> 'phone', ''));
  v_addr := trim(coalesce(p_address ->> 'address', ''));
  if char_length(v_name) < 2 or char_length(v_name) > 100 then raise exception 'INVALID_NAME'; end if;
  if v_phone !~ '^(0|\+84)[0-9]{9,10}$' then raise exception 'INVALID_PHONE'; end if;
  if p_delivery_method = 'ship' and char_length(v_addr) < 5 then raise exception 'INVALID_ADDRESS'; end if;
  if p_delivery_method = 'pickup' and v_addr = '' then v_addr := 'Nhận tại chỗ'; end if;
  if char_length(coalesce(p_note, '')) > 500 then raise exception 'NOTE_TOO_LONG'; end if;

  insert into public.orders (buyer_id, status, payment_method, delivery_method, full_name, phone, address, note)
  values (v_uid, 'pending', p_payment_method, p_delivery_method, v_name, v_phone, v_addr, nullif(trim(coalesce(p_note, '')), ''))
  returning id into v_order;

  for r in
    select (e ->> 'listing_id')::uuid as listing_id, sum((e ->> 'quantity')::int) as qty
    from jsonb_array_elements(p_items) e
    group by 1
    order by 1
  loop
    if r.qty is null or r.qty < 1 or r.qty > 100000 then raise exception 'INVALID_QUANTITY'; end if;

    select li.id, li.farmer_id, li.title, li.price, li.unit, li.image_url, li.stock, li.status,
           li.category_id, li.min_order_qty, li.bulk_tiers, c.co2e_factor_kg_per_kg as factor
      into l
    from public.listings li
    left join public.categories c on c.id = li.category_id
    where li.id = r.listing_id
    for update of li;

    if not found or l.status <> 'active' then raise exception 'LISTING_UNAVAILABLE:%', r.listing_id; end if;
    if l.farmer_id = v_uid then raise exception 'OWN_LISTING:%', r.listing_id; end if;
    if r.qty < l.min_order_qty then raise exception 'MIN_ORDER_QTY:%:%', r.listing_id, l.min_order_qty; end if;
    if l.stock < r.qty then raise exception 'OUT_OF_STOCK:%', r.listing_id; end if;

    update public.listings set stock = stock - r.qty where id = l.id;

    v_unit_price := public.effective_unit_price(l.price, l.bulk_tiers, r.qty::int);
    v_weight := coalesce(public.unit_weight_kg(l.category_id, l.unit), 0);
    v_co2 := round(r.qty * v_weight * coalesce(l.factor, 0), 4);

    insert into public.order_items (order_id, listing_id, farmer_id, title, price, unit, image_url, quantity, co2e_kg, status)
    values (v_order, l.id, l.farmer_id, l.title, v_unit_price, l.unit, l.image_url, r.qty, v_co2, 'pending');

    insert into public.order_status_history (order_item_id, from_status, to_status, changed_by)
    select i.id, null, 'pending', v_uid from public.order_items i
    where i.order_id = v_order and i.listing_id = l.id;

    v_subtotal := v_subtotal + v_unit_price * r.qty;
    if not (l.farmer_id = any (v_farmers)) then v_farmers := v_farmers || l.farmer_id; end if;
  end loop;

  if p_delivery_method = 'ship' then
    v_free_over := public.setting_numeric('shipping.free_over', 0);
    if v_free_over > 0 and v_subtotal >= v_free_over then
      v_fee := 0;
    else
      v_fee := public.setting_numeric('shipping.flat_fee', 0);
    end if;
  end if;

  update public.orders
     set subtotal = v_subtotal, shipping_fee = v_fee, total_amount = v_subtotal + v_fee
   where id = v_order;

  foreach v_f in array v_farmers loop
    perform public.push_notification(v_f, 'order_new', 'Có đơn hàng mới',
      'Đơn #' || upper(left(v_order::text, 8)) || ' đang chờ bạn xác nhận.', '/farmer/orders');
  end loop;

  return v_order;
end;
$$;

-- Atomic bulk CSV listing creation for organizations (max 50 rows)
create function public.bulk_create_listings(p_org_id uuid, p_rows jsonb)
returns uuid[] language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_ids uuid[] := '{}';
  v_row jsonb;
  v_id uuid;
  v_price numeric;
  v_stock int;
  v_moq int;
  v_moisture numeric;
  v_tiers jsonb;
begin
  if not (public.has_org_role(p_org_id, array['owner', 'admin', 'sales_manager']) or public.is_admin()) then
    raise exception 'FORBIDDEN';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array'
     or jsonb_array_length(p_rows) = 0 or jsonb_array_length(p_rows) > 50 then
    raise exception 'INVALID_BULK_BATCH';
  end if;
  for v_row in select * from jsonb_array_elements(p_rows) loop
    v_price := (v_row ->> 'price')::numeric;
    v_stock := (v_row ->> 'stock')::int;
    v_moq := coalesce((v_row ->> 'min_order_qty')::int, 1);
    v_moisture := nullif(v_row ->> 'moisture_pct', '')::numeric;
    if char_length(trim(coalesce(v_row ->> 'title', ''))) not between 3 and 150
       or v_price is null or v_price not between 1 and 1000000000
       or v_stock is null or v_stock not between 0 and 10000000
       or v_moq not between 1 and 1000000
       or coalesce(v_row ->> 'unit', 'kg') not in ('kg', 'tấn', 'bó', 'trái', 'bao', 'thùng')
       or (v_moisture is not null and v_moisture not between 0 and 100) then
      raise exception 'INVALID_LISTING';
    end if;
    v_tiers := public.validate_bulk_tiers(v_price, v_row -> 'bulk_tiers');
    insert into public.listings (
      farmer_id, organization_id, title, description, category_id, price, unit, stock,
      region, status, min_order_qty, moisture_pct, packaging_type, harvest_window, bulk_tiers
    ) values (
      v_uid, p_org_id, trim(v_row ->> 'title'), nullif(trim(coalesce(v_row ->> 'description', '')), ''),
      nullif(v_row ->> 'category_id', '')::uuid, round(v_price, 0), coalesce(v_row ->> 'unit', 'kg'),
      v_stock, nullif(trim(coalesce(v_row ->> 'region', '')), ''),
      case when (v_row ->> 'status') = 'hidden' then 'hidden' else 'active' end,
      v_moq, v_moisture, nullif(trim(coalesce(v_row ->> 'packaging_type', '')), ''),
      nullif(trim(coalesce(v_row ->> 'harvest_window', '')), ''), v_tiers
    ) returning id into v_id;
    v_ids := v_ids || v_id;
  end loop;
  perform public.log_org_event(p_org_id, v_uid, 'listings.bulk_imported', 'listings', p_org_id::text,
    jsonb_build_object('count', cardinality(v_ids)));
  return v_ids;
end;
$$;

-- Explainable Trust Score computed strictly from real database records
create function public.get_supplier_trust_score(p_farmer_id uuid default null, p_org_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_completed bigint := 0;
  v_cancelled bigint := 0;
  v_avg_rating numeric := 0;
  v_reviews bigint := 0;
  v_verified boolean := false;
  v_total bigint;
  v_completion_rate numeric;
  v_rating_norm numeric;
  v_score int := null;
begin
  if p_farmer_id is null and p_org_id is null then
    return jsonb_build_object('sufficient_data', false, 'score', null, 'completed_orders', 0,
      'cancelled_items', 0, 'avg_rating', 0, 'review_count', 0, 'verified_org', false);
  end if;

  if p_org_id is not null then
    select verification_status = 'verified' into v_verified from public.organizations where id = p_org_id;
    select count(*) filter (where i.status = 'completed'),
           count(*) filter (where i.status = 'cancelled')
      into v_completed, v_cancelled
    from public.order_items i
    join public.listings l on l.id = i.listing_id
    where l.organization_id = p_org_id;

    select coalesce(avg(r.rating)::numeric, 0), count(*)
      into v_avg_rating, v_reviews
    from public.reviews r
    join public.listings l on l.id = r.listing_id
    where l.organization_id = p_org_id;
  else
    select count(*) filter (where status = 'completed'),
           count(*) filter (where status = 'cancelled')
      into v_completed, v_cancelled
    from public.order_items where farmer_id = p_farmer_id;

    select coalesce(avg(rating)::numeric, 0), count(*)
      into v_avg_rating, v_reviews
    from public.reviews where farmer_id = p_farmer_id;

    select exists (
      select 1 from public.organization_members m
      join public.organizations o on o.id = m.org_id
      where m.user_id = p_farmer_id and m.status = 'active' and o.verification_status = 'verified'
    ) into v_verified;
  end if;

  v_total := v_completed + v_cancelled;
  if v_completed >= 3 and v_total > 0 then
    v_completion_rate := v_completed::numeric / v_total::numeric;
    v_rating_norm := case when v_reviews > 0 then v_avg_rating / 5.0 else 0.7 end;
    v_score := least(100, greatest(0, round(
      v_completion_rate * 55 + v_rating_norm * 35 + (case when v_verified then 10 else 0 end)
    )::int));
  end if;

  return jsonb_build_object(
    'sufficient_data', v_completed >= 3,
    'score', v_score,
    'completed_orders', v_completed,
    'cancelled_items', v_cancelled,
    'avg_rating', round(v_avg_rating, 2),
    'review_count', v_reviews,
    'verified_org', coalesce(v_verified, false)
  );
end;
$$;

-- Function Grants
revoke all on function public.is_org_member(uuid), public.has_org_role(uuid, text[]),
  public.create_organization(text, text, text, text, text, text),
  public.update_organization(uuid, text, text, text, text),
  public.request_org_verification(uuid),
  public.admin_verify_organization(uuid, text),
  public.invite_org_member(uuid, text, text, text, timestamptz),
  public.accept_org_invitation(text),
  public.update_org_member_role(uuid, uuid, text),
  public.remove_org_member(uuid, uuid),
  public.bulk_create_listings(uuid, jsonb),
  public.get_supplier_trust_score(uuid, uuid),
  public.validate_bulk_tiers(numeric, jsonb),
  public.effective_unit_price(numeric, jsonb, integer) from public, anon;

grant execute on function public.is_org_member(uuid), public.has_org_role(uuid, text[]),
  public.create_organization(text, text, text, text, text, text),
  public.update_organization(uuid, text, text, text, text),
  public.request_org_verification(uuid),
  public.admin_verify_organization(uuid, text),
  public.invite_org_member(uuid, text, text, text, timestamptz),
  public.accept_org_invitation(text),
  public.update_org_member_role(uuid, uuid, text),
  public.remove_org_member(uuid, uuid),
  public.bulk_create_listings(uuid, jsonb) to authenticated;

grant execute on function public.get_supplier_trust_score(uuid, uuid),
  public.effective_unit_price(numeric, jsonb, integer) to anon, authenticated;
