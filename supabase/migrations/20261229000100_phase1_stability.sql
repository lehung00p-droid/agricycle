-- Phase 1 stability fixes:
--   A01: Order idempotency keys (prevent duplicate COD/online orders on retry or concurrent submit)
--   A03: Strict CSV/bulk listing status validation (normalize case; reject invalid status)
--   A04: Consistent MOQ & bulk tier quantity cap (<= 100,000 matching checkout & place_order)
-- Additive migration — does NOT modify historical migrations.

-- 1. Idempotency key registry (accessed strictly via SECURITY DEFINER place_order)
create table public.order_idempotency_keys (
  buyer_id uuid not null references public.users (id) on delete cascade,
  idempotency_key text not null check (char_length(idempotency_key) between 8 and 128),
  payload_hash text not null,
  order_id uuid references public.orders (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (buyer_id, idempotency_key)
);

alter table public.order_idempotency_keys enable row level security;
revoke all on public.order_idempotency_keys from public, anon, authenticated;

-- 2. Align MOQ upper bound with checkout / place_order (max 100,000 units per line)
alter table public.listings
  add constraint listings_moq_max_check check (min_order_qty <= 100000);

create or replace function public.validate_bulk_tiers(p_base_price numeric, p_tiers jsonb)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare
  elem jsonb;
  v_qty int;
  v_price numeric;
  v_out jsonb := '[]'::jsonb;
  v_seen int[] := '{}';
begin
  if p_tiers is null or jsonb_typeof(p_tiers) = 'null' then return '[]'::jsonb; end if;
  if jsonb_typeof(p_tiers) <> 'array' or jsonb_array_length(p_tiers) > 10 then
    raise exception 'INVALID_BULK_TIERS';
  end if;
  for elem in select * from jsonb_array_elements(p_tiers) loop
    if jsonb_typeof(elem) <> 'object' then raise exception 'INVALID_BULK_TIERS'; end if;
    v_qty := (elem ->> 'min_qty')::int;
    v_price := (elem ->> 'unit_price')::numeric;
    if v_qty is null or v_qty < 2 or v_qty > 100000
       or v_qty = any (v_seen)
       or v_price is null or v_price <= 0 or v_price > p_base_price then
      raise exception 'INVALID_BULK_TIERS';
    end if;
    v_seen := v_seen || v_qty;
    v_out := v_out || jsonb_build_object('min_qty', v_qty, 'unit_price', round(v_price, 0));
  end loop;
  return v_out;
end;
$$;

-- 3. Align edit_listing MOQ cap to 100,000 while keeping all location/RBAC invariants intact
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
  if v_moq is not null and v_moq not between 1 and 100000 then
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

-- 4. Strict status & MOQ validation in bulk_create_listings
create or replace function public.bulk_create_listings(p_org_id uuid, p_rows jsonb)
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
  v_status text;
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
    v_status := lower(trim(coalesce(nullif(trim(coalesce(v_row ->> 'status', '')), ''), 'active')));
    if v_status not in ('active', 'hidden') then
      raise exception 'INVALID_LISTING_STATUS';
    end if;
    if char_length(trim(coalesce(v_row ->> 'title', ''))) not between 3 and 150
       or v_price is null or v_price not between 1 and 1000000000
       or v_stock is null or v_stock not between 0 and 10000000
       or v_moq not between 1 and 100000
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
      v_status,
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

-- 5. Recreate place_order with optional atomic idempotency key (backward-compatible 5-arg callers continue working)
drop function if exists public.place_order(jsonb, jsonb, text, text, text);

create or replace function public.place_order(
  p_items jsonb,
  p_address jsonb,
  p_payment_method text default 'cod',
  p_delivery_method text default 'ship',
  p_note text default null,
  p_idempotency_key text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_user public.users;
  v_key text := nullif(trim(coalesce(p_idempotency_key, '')), '');
  v_canonical text;
  v_items_canonical text;
  v_payload_hash text;
  v_inserted_key text;
  v_existing_hash text;
  v_existing_order uuid;
  v_order uuid;
  v_subtotal numeric := 0;
  v_fee numeric := 0;
  v_free_over numeric;
  v_name text; v_phone text; v_addr text; v_note text;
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
  v_note := nullif(trim(coalesce(p_note, '')), '');
  if char_length(v_name) < 2 or char_length(v_name) > 100 then raise exception 'INVALID_NAME'; end if;
  if v_phone !~ '^(0|\+84)[0-9]{9,10}$' then raise exception 'INVALID_PHONE'; end if;
  if p_delivery_method = 'ship' and char_length(v_addr) < 5 then raise exception 'INVALID_ADDRESS'; end if;
  if p_delivery_method = 'pickup' and v_addr = '' then v_addr := 'Nhận tại chỗ'; end if;
  if char_length(coalesce(p_note, '')) > 500 then raise exception 'NOTE_TOO_LONG'; end if;

  if v_key is not null then
    if char_length(v_key) < 8 or char_length(v_key) > 128 then
      raise exception 'INVALID_IDEMPOTENCY_KEY';
    end if;

    select coalesce(string_agg(t.lid::text || ':' || t.qty::text, ',' order by t.lid::text), '')
      into v_items_canonical
    from (
      select (e ->> 'listing_id')::uuid as lid, sum((e ->> 'quantity')::int) as qty
      from jsonb_array_elements(p_items) e
      group by 1
    ) t;

    v_canonical := jsonb_build_object(
      'items', v_items_canonical,
      'payment', p_payment_method,
      'delivery', p_delivery_method,
      'name', v_name,
      'phone', v_phone,
      'address', v_addr,
      'note', coalesce(v_note, '')
    )::text;
    v_payload_hash := encode(extensions.digest(convert_to(v_canonical, 'UTF8'), 'sha256'), 'hex');

    -- Blocks concurrent duplicate requests until the first transaction commits or rolls back
    insert into public.order_idempotency_keys (buyer_id, idempotency_key, payload_hash)
    values (v_uid, v_key, v_payload_hash)
    on conflict (buyer_id, idempotency_key) do nothing
    returning idempotency_key into v_inserted_key;

    if v_inserted_key is null then
      select payload_hash, order_id into v_existing_hash, v_existing_order
      from public.order_idempotency_keys
      where buyer_id = v_uid and idempotency_key = v_key;

      if v_existing_hash is distinct from v_payload_hash then
        raise exception 'IDEMPOTENCY_CONFLICT';
      end if;
      if v_existing_order is not null then
        return v_existing_order;
      end if;
    end if;
  end if;

  insert into public.orders (buyer_id, status, payment_method, delivery_method, full_name, phone, address, note)
  values (v_uid, 'pending', p_payment_method, p_delivery_method, v_name, v_phone, v_addr, v_note)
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

  if v_key is not null then
    update public.order_idempotency_keys
       set order_id = v_order
     where buyer_id = v_uid and idempotency_key = v_key;
  end if;

  foreach v_f in array v_farmers loop
    perform public.push_notification(v_f, 'order_new', 'Có đơn hàng mới',
      'Đơn #' || upper(left(v_order::text, 8)) || ' đang chờ bạn xác nhận.', '/farmer/orders');
  end loop;

  return v_order;
end;
$$;

revoke all on function public.place_order(jsonb, jsonb, text, text, text, text) from public, anon;
grant execute on function public.place_order(jsonb, jsonb, text, text, text, text) to authenticated;
