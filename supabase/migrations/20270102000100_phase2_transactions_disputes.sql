-- Phase 2 — Transactions, Weighbridge Delivery Receipts, COD Reconciliation & Disputes
-- Additive & idempotent. Does NOT modify any of the 22 historical migrations.
-- Covers:
--   2.1 Audit metadata on order_status_history (reason, metadata)
--   2.2 Weight/factor/payable snapshots on order_items + place_order COD settlement initialization
--   2.4 delivery_receipts (weighbridge, partial acceptance, reject, revision, safe single stock return)
--   2.5 cod_settlements (expected/collected/refunded/discrepancy, seller collection, admin adjustment)
--   2.6 order_disputes & order_dispute_messages (RLS strictly buyer/farmer/admin, SLA 72h, audit log)

-- ============================================================================
-- 2.1 / 2.2 ORDER HISTORY METADATA & SNAPSHOT COLUMNS
-- ============================================================================
alter table public.order_status_history
  add column if not exists reason text check (reason is null or char_length(reason) <= 500),
  add column if not exists metadata jsonb not null default '{}'::jsonb;

alter table public.order_items
  add column if not exists unit_weight_kg_snapshot numeric(12, 4),
  add column if not exists co2e_factor_snapshot numeric(12, 6),
  add column if not exists accepted_quantity integer,
  add column if not exists payable_amount numeric(14, 0);

alter table public.order_items drop constraint if exists order_items_accepted_qty_check;
alter table public.order_items
  add constraint order_items_accepted_qty_check
  check (accepted_quantity is null or accepted_quantity >= 0);

alter table public.order_items drop constraint if exists order_items_payable_amount_check;
alter table public.order_items
  add constraint order_items_payable_amount_check
  check (payable_amount is null or payable_amount >= 0);

-- ============================================================================
-- 2.4 HELPER & DELIVERY RECEIPTS (WEIGHBRIDGE / PARTIAL ACCEPT / REJECT)
-- ============================================================================
create or replace function public.can_access_order_item(p_item_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.order_items i
    join public.orders o on o.id = i.order_id
    where i.id = p_item_id
      and (i.farmer_id = (select auth.uid()) or o.buyer_id = (select auth.uid()) or public.is_admin())
  );
$$;

create table if not exists public.delivery_receipts (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid not null unique references public.order_items (id) on delete cascade,
  ordered_qty integer not null check (ordered_qty > 0),
  delivered_qty integer not null check (delivered_qty >= 0 and delivered_qty <= ordered_qty),
  accepted_qty integer check (accepted_qty is null or (accepted_qty >= 0 and accepted_qty <= delivered_qty)),
  rejected_qty integer not null default 0 check (rejected_qty >= 0),
  unit text not null,
  weighbridge_kg numeric(12, 3) check (weighbridge_kg is null or weighbridge_kg >= 0),
  evidence_paths text[] not null default '{}',
  quality_note text check (quality_note is null or char_length(quality_note) <= 1000),
  rejection_reason text check (rejection_reason is null or char_length(rejection_reason) <= 1000),
  status text not null default 'submitted'
    check (status in ('submitted', 'accepted', 'partial_accepted', 'rejected', 'revision_requested')),
  seller_submitted_by uuid references public.users (id),
  seller_submitted_at timestamptz,
  buyer_confirmed_by uuid references public.users (id),
  buyer_confirmed_at timestamptz,
  stock_returned_qty integer not null default 0 check (stock_returned_qty >= 0),
  stock_return_confirmed_by uuid references public.users (id),
  stock_return_confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists delivery_receipts_status_idx on public.delivery_receipts (status, updated_at desc);

drop trigger if exists delivery_receipts_touch on public.delivery_receipts;
create trigger delivery_receipts_touch
  before update on public.delivery_receipts
  for each row execute function public.touch_updated_at();

alter table public.delivery_receipts enable row level security;
revoke all on public.delivery_receipts from public, anon, authenticated;
grant select on public.delivery_receipts to authenticated;

drop policy if exists delivery_receipts_select on public.delivery_receipts;
create policy delivery_receipts_select on public.delivery_receipts
  for select to authenticated
  using (public.can_access_order_item(order_item_id));

-- ============================================================================
-- 2.5 COD SETTLEMENTS & DISCREPANCY RECONCILIATION
-- ============================================================================
create table if not exists public.cod_settlements (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  order_item_id uuid not null unique references public.order_items (id) on delete cascade,
  farmer_id uuid not null references public.users (id),
  expected_amount numeric(14, 0) not null check (expected_amount >= 0),
  collected_amount numeric(14, 0) not null default 0 check (collected_amount >= 0),
  refunded_amount numeric(14, 0) not null default 0 check (refunded_amount >= 0),
  discrepancy_amount numeric(14, 0) generated always as (collected_amount - refunded_amount - expected_amount) stored,
  status text not null default 'pending'
    check (status in ('pending', 'collected', 'discrepancy', 'settled', 'adjusted')),
  receipt_ref text check (receipt_ref is null or char_length(receipt_ref) <= 120),
  collected_by uuid references public.users (id),
  collected_at timestamptz,
  settled_by uuid references public.users (id),
  settled_at timestamptz,
  adjustment_note text check (adjustment_note is null or char_length(adjustment_note) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists cod_settlements_order_idx on public.cod_settlements (order_id);
create index if not exists cod_settlements_status_idx on public.cod_settlements (status, updated_at desc);

drop trigger if exists cod_settlements_touch on public.cod_settlements;
create trigger cod_settlements_touch
  before update on public.cod_settlements
  for each row execute function public.touch_updated_at();

alter table public.cod_settlements enable row level security;
revoke all on public.cod_settlements from public, anon, authenticated;
grant select on public.cod_settlements to authenticated;

drop policy if exists cod_settlements_select on public.cod_settlements;
create policy cod_settlements_select on public.cod_settlements
  for select to authenticated
  using (
    farmer_id = (select auth.uid())
    or public.is_order_buyer(order_id)
    or public.is_admin()
  );

-- Backfill historical non-cancelled COD order items (idempotent)
insert into public.cod_settlements (order_id, order_item_id, farmer_id, expected_amount, status)
select
  i.order_id,
  i.id,
  i.farmer_id,
  coalesce(i.payable_amount, i.price * coalesce(i.accepted_quantity, i.quantity)),
  'pending'
from public.order_items i
join public.orders o on o.id = i.order_id
where o.payment_method = 'cod'
  and i.status <> 'cancelled'
on conflict (order_item_id) do nothing;

-- ============================================================================
-- 2.6 ORDER DISPUTES & EVIDENCE THREAD (SLA 72h)
-- ============================================================================
create table if not exists public.order_disputes (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  order_item_id uuid not null references public.order_items (id) on delete cascade,
  opened_by uuid not null references public.users (id),
  buyer_id uuid not null references public.users (id),
  farmer_id uuid not null references public.users (id),
  reason_code text not null
    check (reason_code in ('short_delivery', 'quality_mismatch', 'damaged', 'non_delivery', 'payment_discrepancy', 'other')),
  description text not null check (char_length(trim(description)) between 10 and 2000),
  evidence_refs text[] not null default '{}',
  status text not null default 'open'
    check (status in ('open', 'under_review', 'awaiting_info', 'resolved_buyer', 'resolved_seller', 'resolved_split', 'rejected')),
  sla_due_at timestamptz not null default (now() + interval '72 hours'),
  resolution_note text check (resolution_note is null or char_length(resolution_note) <= 2000),
  resolved_by uuid references public.users (id),
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists order_disputes_one_open_per_item_idx
  on public.order_disputes (order_item_id)
  where status in ('open', 'under_review', 'awaiting_info');

create index if not exists order_disputes_status_sla_idx
  on public.order_disputes (status, sla_due_at);

drop trigger if exists order_disputes_touch on public.order_disputes;
create trigger order_disputes_touch
  before update on public.order_disputes
  for each row execute function public.touch_updated_at();

alter table public.order_disputes enable row level security;
revoke all on public.order_disputes from public, anon, authenticated;
grant select on public.order_disputes to authenticated;

drop policy if exists order_disputes_select on public.order_disputes;
create policy order_disputes_select on public.order_disputes
  for select to authenticated
  using (
    buyer_id = (select auth.uid())
    or farmer_id = (select auth.uid())
    or public.is_admin()
  );

create table if not exists public.order_dispute_messages (
  id uuid primary key default gen_random_uuid(),
  dispute_id uuid not null references public.order_disputes (id) on delete cascade,
  sender_id uuid not null references public.users (id),
  body text not null check (char_length(trim(body)) between 1 and 2000),
  evidence_refs text[] not null default '{}',
  created_at timestamptz not null default now()
);

create index if not exists order_dispute_messages_dispute_idx
  on public.order_dispute_messages (dispute_id, created_at);

alter table public.order_dispute_messages enable row level security;
revoke all on public.order_dispute_messages from public, anon, authenticated;
grant select on public.order_dispute_messages to authenticated;

drop policy if exists order_dispute_messages_select on public.order_dispute_messages;
create policy order_dispute_messages_select on public.order_dispute_messages
  for select to authenticated
  using (
    exists (
      select 1 from public.order_disputes d
      where d.id = dispute_id
        and (d.buyer_id = (select auth.uid()) or d.farmer_id = (select auth.uid()) or public.is_admin())
    )
  );

-- ============================================================================
-- UPDATE place_order (EXACT 6-ARG SIGNATURE) & reprice_cancelled_lines
-- ============================================================================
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
  v_item_id uuid;
  v_subtotal numeric := 0;
  v_fee numeric := 0;
  v_free_over numeric;
  v_name text; v_phone text; v_addr text; v_note text;
  r record;
  l record;
  v_unit_price numeric;
  v_weight numeric;
  v_factor numeric;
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
           li.category_id, li.min_order_qty, li.bulk_tiers, li.unit_weight_kg_override,
           c.co2e_factor_kg_per_kg as factor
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
    v_weight := coalesce(l.unit_weight_kg_override, public.unit_weight_kg(l.category_id, l.unit), 0);
    v_factor := coalesce(l.factor, 0);
    v_co2 := round(r.qty * v_weight * v_factor, 4);

    insert into public.order_items (
      order_id, listing_id, farmer_id, title, price, unit, image_url, quantity,
      co2e_kg, status, unit_weight_kg_snapshot, co2e_factor_snapshot, payable_amount
    ) values (
      v_order, l.id, l.farmer_id, l.title, v_unit_price, l.unit, l.image_url, r.qty,
      v_co2, 'pending', v_weight, v_factor, v_unit_price * r.qty
    ) returning id into v_item_id;

    insert into public.order_status_history (order_item_id, from_status, to_status, changed_by)
    values (v_item_id, null, 'pending', v_uid);

    if p_payment_method = 'cod' then
      insert into public.cod_settlements (order_id, order_item_id, farmer_id, expected_amount, status)
      values (v_order, v_item_id, l.farmer_id, v_unit_price * r.qty, 'pending')
      on conflict (order_item_id) do nothing;
    end if;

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

create or replace function public.reprice_cancelled_lines() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  remaining numeric;
  o public.orders;
begin
  select coalesce(sum(coalesce(payable_amount, price * coalesce(accepted_quantity, quantity))), 0)
    into remaining
  from public.order_items
  where order_id = new.order_id and status <> 'cancelled';

  update public.orders set
    quoted_total = coalesce(quoted_total, total_amount),
    obligation_version = obligation_version + 1,
    subtotal = remaining,
    shipping_fee = case when remaining = 0 then 0 else shipping_fee end,
    total_amount = remaining + case when remaining = 0 then 0 else shipping_fee end,
    updated_at = now()
  where id = new.order_id
  returning * into o;

  if o.payment_method = 'cod' then
    update public.cod_settlements
      set expected_amount = 0,
          status = case when collected_amount > 0 then 'discrepancy' else 'adjusted' end,
          updated_at = now()
      where order_item_id = new.id;
  end if;

  if o.payment_method <> 'cod' and (o.payment_status = 'paid' or o.reconciliation_hold or o.captured_amount > 0) then
    perform public.hold_order(o.id, 'repriced_after_capture');
  end if;

  if old.status in ('shipping', 'completed') then
    insert into public.stock_returns (item_id) values (new.id)
    on conflict (item_id) do nothing;
  end if;
  return new;
end;
$$;

-- ============================================================================
-- DELIVERY RECEIPT RPCs
-- ============================================================================
create or replace function public.submit_delivery_receipt(
  p_item_id uuid,
  p_delivered_qty integer,
  p_weighbridge_kg numeric default null,
  p_evidence_paths text[] default '{}',
  p_quality_note text default null
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_item public.order_items;
  v_buyer uuid;
  v_id uuid;
  v_paths text[] := coalesce(p_evidence_paths, '{}');
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  select * into v_item from public.order_items where id = p_item_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if v_item.farmer_id <> v_uid and public.is_admin() is not true then
    raise exception 'FORBIDDEN';
  end if;
  if v_item.status not in ('confirmed', 'shipping') then
    raise exception 'INVALID_STATE';
  end if;
  if p_delivered_qty is null or p_delivered_qty < 0 or p_delivered_qty > v_item.quantity then
    raise exception 'INVALID_QUANTITY';
  end if;
  if p_weighbridge_kg is not null and p_weighbridge_kg < 0 then
    raise exception 'INVALID_QUANTITY';
  end if;
  if cardinality(v_paths) > 6 then
    raise exception 'INVALID_IMAGES';
  end if;

  insert into public.delivery_receipts (
    order_item_id, ordered_qty, delivered_qty, unit, weighbridge_kg, evidence_paths,
    quality_note, status, seller_submitted_by, seller_submitted_at,
    buyer_confirmed_by, buyer_confirmed_at
  ) values (
    v_item.id, v_item.quantity, p_delivered_qty, coalesce(v_item.unit, 'kg'), p_weighbridge_kg, v_paths,
    nullif(trim(coalesce(p_quality_note, '')), ''), 'submitted', v_uid, now(),
    null, null
  )
  on conflict (order_item_id) do update set
    delivered_qty = excluded.delivered_qty,
    weighbridge_kg = excluded.weighbridge_kg,
    evidence_paths = excluded.evidence_paths,
    quality_note = excluded.quality_note,
    status = 'submitted',
    seller_submitted_by = v_uid,
    seller_submitted_at = now(),
    buyer_confirmed_by = null,
    buyer_confirmed_at = null,
    updated_at = now()
  returning id into v_id;

  select o.buyer_id into v_buyer from public.orders o where o.id = v_item.order_id;
  perform public.push_notification(
    v_buyer, 'delivery_receipt', 'Có phiếu cân giao hàng',
    v_item.title || ' — đã giao ' || p_delivered_qty || '/' || v_item.quantity || ' ' || coalesce(v_item.unit, ''),
    '/profile/orders/' || v_item.order_id
  );
  return v_id;
end;
$$;

create or replace function public.confirm_delivery_receipt(
  p_item_id uuid,
  p_accepted_qty integer,
  p_action text,
  p_reason text default null,
  p_evidence_paths text[] default '{}'
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_item public.order_items;
  v_order public.orders;
  v_receipt public.delivery_receipts;
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
  v_rejected int := 0;
  v_payable numeric := 0;
  v_new_co2 numeric := 0;
  v_next_receipt_status text;
  v_next_item_status text;
  v_subtotal numeric := 0;
  v_fee numeric := 0;
  v_paths text[];
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_action not in ('accept', 'partial_accept', 'reject', 'request_revision') then
    raise exception 'INVALID_STATE';
  end if;

  select * into v_item from public.order_items where id = p_item_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  select * into v_order from public.orders where id = v_item.order_id for update;
  if v_order.buyer_id <> v_uid and public.is_admin() is not true then
    raise exception 'FORBIDDEN';
  end if;
  if v_item.status <> 'shipping' then
    raise exception 'INVALID_STATE';
  end if;
  if v_order.reconciliation_hold then
    raise exception 'RECONCILIATION_REQUIRED';
  end if;

  select * into v_receipt from public.delivery_receipts where order_item_id = p_item_id for update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;

  v_paths := (
    select array_agg(x) from (
      select distinct unnest(coalesce(v_receipt.evidence_paths, '{}') || coalesce(p_evidence_paths, '{}')) as x
      limit 10
    ) s
  );

  if p_action = 'request_revision' then
    update public.delivery_receipts
      set status = 'revision_requested',
          rejection_reason = v_reason,
          evidence_paths = coalesce(v_paths, '{}'),
          buyer_confirmed_by = v_uid,
          buyer_confirmed_at = now()
      where id = v_receipt.id;
    perform public.push_notification(
      v_item.farmer_id, 'delivery_revision', 'Người mua yêu cầu sửa phiếu cân',
      v_item.title || coalesce(' — ' || v_reason, ''), '/farmer/orders'
    );
    return jsonb_build_object('status', 'revision_requested', 'item_status', v_item.status);
  end if;

  if p_accepted_qty is null or p_accepted_qty < 0 or p_accepted_qty > v_receipt.delivered_qty then
    raise exception 'INVALID_QUANTITY';
  end if;
  if p_action = 'accept' and (p_accepted_qty <> v_receipt.delivered_qty or p_accepted_qty <= 0) then
    raise exception 'INVALID_QUANTITY';
  end if;
  if p_action = 'partial_accept' and p_accepted_qty <= 0 then
    raise exception 'INVALID_QUANTITY';
  end if;
  if p_action = 'reject' and p_accepted_qty <> 0 then
    raise exception 'INVALID_QUANTITY';
  end if;

  v_rejected := v_receipt.delivered_qty - p_accepted_qty;
  v_payable := v_item.price * p_accepted_qty;
  v_new_co2 := case when v_item.quantity > 0 then round(v_item.co2e_kg * (p_accepted_qty::numeric / v_item.quantity::numeric), 4) else 0 end;
  v_next_receipt_status := case
    when p_action = 'reject' then 'rejected'
    when p_accepted_qty < v_item.quantity then 'partial_accepted'
    else 'accepted'
  end;
  v_next_item_status := case when p_accepted_qty > 0 then 'completed' else 'cancelled' end;

  update public.delivery_receipts
    set accepted_qty = p_accepted_qty,
        rejected_qty = v_rejected,
        rejection_reason = v_reason,
        evidence_paths = coalesce(v_paths, '{}'),
        status = v_next_receipt_status,
        buyer_confirmed_by = v_uid,
        buyer_confirmed_at = now()
    where id = v_receipt.id;

  -- Updating item status triggers guard_fulfillment & order_items_after_status (writes scaled v_new_co2 once)
  update public.order_items
    set accepted_quantity = p_accepted_qty,
        payable_amount = v_payable,
        co2e_kg = v_new_co2,
        status = v_next_item_status
    where id = v_item.id;

  -- Recompute order totals from actual payable_amount (keep shipping until subtotal = 0)
  select coalesce(sum(coalesce(payable_amount, price * coalesce(accepted_quantity, quantity))), 0)
    into v_subtotal
  from public.order_items
  where order_id = v_order.id and status <> 'cancelled';

  v_fee := case when v_subtotal = 0 then 0 else v_order.shipping_fee end;

  update public.orders
    set quoted_total = coalesce(quoted_total, total_amount),
        subtotal = v_subtotal,
        shipping_fee = v_fee,
        total_amount = v_subtotal + v_fee,
        updated_at = now()
    where id = v_order.id;

  if v_order.payment_method = 'cod' then
    insert into public.cod_settlements (order_id, order_item_id, farmer_id, expected_amount, status)
    values (v_order.id, v_item.id, v_item.farmer_id, v_payable, case when v_payable = 0 then 'adjusted' else 'pending' end)
    on conflict (order_item_id) do update set
      expected_amount = excluded.expected_amount,
      status = case
        when public.cod_settlements.collected_amount > 0
          then case when public.cod_settlements.collected_amount - public.cod_settlements.refunded_amount = excluded.expected_amount then 'collected' else 'discrepancy' end
        when excluded.expected_amount = 0 then 'adjusted'
        else public.cod_settlements.status
      end,
      updated_at = now();
  elsif coalesce(v_order.captured_amount, 0) - v_order.refunded_amount > v_subtotal + v_fee then
    perform public.hold_order(v_order.id, 'partial_delivery_adjustment');
  end if;

  return jsonb_build_object(
    'status', v_next_receipt_status,
    'item_status', v_next_item_status,
    'ordered_qty', v_item.quantity,
    'delivered_qty', v_receipt.delivered_qty,
    'accepted_qty', p_accepted_qty,
    'rejected_qty', v_rejected,
    'unshipped_qty', v_item.quantity - v_receipt.delivered_qty,
    'payable_amount', v_payable,
    'co2e_kg', v_new_co2
  );
end;
$$;

create or replace function public.confirm_receipt_stock_return(
  p_item_id uuid,
  p_return_qty integer
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_item public.order_items;
  v_receipt public.delivery_receipts;
  v_max_return int;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  select * into v_item from public.order_items where id = p_item_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if v_item.farmer_id <> v_uid and public.is_admin() is not true then
    raise exception 'FORBIDDEN';
  end if;
  select * into v_receipt from public.delivery_receipts where order_item_id = p_item_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if v_receipt.status not in ('partial_accepted', 'rejected') then
    raise exception 'INVALID_STATE';
  end if;
  if v_receipt.stock_return_confirmed_at is not null then
    raise exception 'RETURN_ALREADY_CONFIRMED';
  end if;
  if exists (select 1 from public.stock_returns where item_id = p_item_id and received_at is not null) then
    raise exception 'RETURN_ALREADY_CONFIRMED';
  end if;

  v_max_return := v_receipt.ordered_qty - coalesce(v_receipt.accepted_qty, 0);
  if p_return_qty is null or p_return_qty <= 0 or p_return_qty > v_max_return then
    raise exception 'INVALID_RETURN_QTY';
  end if;

  perform 1 from public.listings where id = v_item.listing_id for update;
  update public.listings set stock = stock + p_return_qty where id = v_item.listing_id;

  update public.delivery_receipts
    set stock_returned_qty = p_return_qty,
        stock_return_confirmed_by = v_uid,
        stock_return_confirmed_at = now()
    where id = v_receipt.id;

  -- Synchronize stock_returns so admin confirm_stock_return can never double-restock the same item
  insert into public.stock_returns (item_id, received_by, received_at)
  values (p_item_id, v_uid, clock_timestamp())
  on conflict (item_id) do update set received_by = v_uid, received_at = clock_timestamp();
end;
$$;

-- ============================================================================
-- COD SETTLEMENT RPCs
-- ============================================================================
create or replace function public.record_cod_collection(
  p_item_id uuid,
  p_collected_amount numeric,
  p_receipt_ref text default null
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_item public.order_items;
  v_order public.orders;
  v_expected numeric;
  v_id uuid;
  v_status text;
  v_open_cod int;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_collected_amount is null or p_collected_amount < 0 or trunc(p_collected_amount) <> p_collected_amount then
    raise exception 'INVALID_AMOUNT';
  end if;

  select * into v_item from public.order_items where id = p_item_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  select * into v_order from public.orders where id = v_item.order_id for update;
  if v_order.payment_method <> 'cod' then
    raise exception 'INVALID_STATE';
  end if;
  if v_item.farmer_id <> v_uid and public.is_admin() is not true then
    raise exception 'FORBIDDEN';
  end if;
  if v_item.status not in ('shipping', 'completed') then
    raise exception 'INVALID_STATE';
  end if;

  v_expected := coalesce(v_item.payable_amount, v_item.price * coalesce(v_item.accepted_quantity, v_item.quantity));

  insert into public.cod_settlements (
    order_id, order_item_id, farmer_id, expected_amount, collected_amount,
    receipt_ref, status, collected_by, collected_at
  ) values (
    v_order.id, v_item.id, v_item.farmer_id, v_expected, p_collected_amount,
    nullif(trim(coalesce(p_receipt_ref, '')), ''),
    case when p_collected_amount = v_expected then 'collected' else 'discrepancy' end,
    v_uid, now()
  )
  on conflict (order_item_id) do update set
    expected_amount = v_expected,
    collected_amount = excluded.collected_amount,
    receipt_ref = coalesce(excluded.receipt_ref, public.cod_settlements.receipt_ref),
    status = case
      when excluded.collected_amount - public.cod_settlements.refunded_amount = v_expected then 'collected'
      else 'discrepancy'
    end,
    collected_by = v_uid,
    collected_at = now(),
    updated_at = now()
  returning id, status into v_id, v_status;

  if v_status = 'collected' then
    select count(*)::int into v_open_cod
    from public.order_items i
    left join public.cod_settlements s on s.order_item_id = i.id
    where i.order_id = v_order.id
      and i.status <> 'cancelled'
      and (s.id is null or s.status not in ('collected', 'settled') or s.discrepancy_amount <> 0);
    if v_open_cod = 0 then
      update public.orders
        set payment_status = 'paid', captured_amount = total_amount, updated_at = now()
        where id = v_order.id;
    end if;
  end if;

  return v_id;
end;
$$;

create or replace function public.admin_adjust_cod_settlement(
  p_settlement_id uuid,
  p_refunded_amount numeric,
  p_status text,
  p_note text
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_note text := nullif(trim(coalesce(p_note, '')), '');
  v_row public.cod_settlements;
begin
  if public.is_admin() is not true then raise exception 'FORBIDDEN'; end if;
  if p_status not in ('settled', 'adjusted', 'discrepancy') then raise exception 'INVALID_STATE'; end if;
  if p_refunded_amount is null or p_refunded_amount < 0 or trunc(p_refunded_amount) <> p_refunded_amount then
    raise exception 'INVALID_AMOUNT';
  end if;
  if v_note is null then raise exception 'INVALID_STATE'; end if;

  update public.cod_settlements
    set refunded_amount = p_refunded_amount,
        status = p_status,
        adjustment_note = left(v_note, 1000),
        settled_by = v_uid,
        settled_at = now()
    where id = p_settlement_id
    returning * into v_row;
  if not found then raise exception 'NOT_FOUND'; end if;

  insert into public.admin_audit_logs (actor_id, action, target_type, target_id, details)
  values (
    v_uid, 'adjust_cod_settlement', 'cod_settlement', p_settlement_id::text,
    jsonb_build_object(
      'order_id', v_row.order_id,
      'status', p_status,
      'refunded_amount', p_refunded_amount,
      'discrepancy_amount', v_row.discrepancy_amount
    )
  );
end;
$$;

-- ============================================================================
-- ORDER DISPUTE RPCs
-- ============================================================================
create or replace function public.open_order_dispute(
  p_order_item_id uuid,
  p_reason_code text,
  p_description text,
  p_evidence_refs text[] default '{}'
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_item public.order_items;
  v_order public.orders;
  v_desc text := trim(coalesce(p_description, ''));
  v_id uuid;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_reason_code not in ('short_delivery', 'quality_mismatch', 'damaged', 'non_delivery', 'payment_discrepancy', 'other') then
    raise exception 'INVALID_STATE';
  end if;
  if char_length(v_desc) < 10 or char_length(v_desc) > 2000 then
    raise exception 'INVALID_DESCRIPTION';
  end if;

  select * into v_item from public.order_items where id = p_order_item_id;
  if not found then raise exception 'NOT_FOUND'; end if;
  select * into v_order from public.orders where id = v_item.order_id;
  if v_order.buyer_id <> v_uid and v_item.farmer_id <> v_uid and public.is_admin() is not true then
    raise exception 'FORBIDDEN';
  end if;

  insert into public.order_disputes (
    order_id, order_item_id, opened_by, buyer_id, farmer_id,
    reason_code, description, evidence_refs
  ) values (
    v_order.id, v_item.id, v_uid, v_order.buyer_id, v_item.farmer_id,
    p_reason_code, v_desc, coalesce(p_evidence_refs, '{}')
  ) returning id into v_id;

  perform public.push_notification(
    case when v_uid = v_order.buyer_id then v_item.farmer_id else v_order.buyer_id end,
    'order_dispute', 'Có khiếu nại đơn hàng mới',
    v_item.title || ' — cần kiểm tra và phản hồi.',
    case when v_uid = v_order.buyer_id then '/farmer/orders' else '/profile/orders/' || v_order.id end
  );
  return v_id;
end;
$$;

create or replace function public.add_dispute_message(
  p_dispute_id uuid,
  p_body text,
  p_evidence_refs text[] default '{}'
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_d public.order_disputes;
  v_body text := trim(coalesce(p_body, ''));
  v_id uuid;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if char_length(v_body) < 1 or char_length(v_body) > 2000 then
    raise exception 'INVALID_DESCRIPTION';
  end if;
  select * into v_d from public.order_disputes where id = p_dispute_id;
  if not found then raise exception 'NOT_FOUND'; end if;
  if v_d.buyer_id <> v_uid and v_d.farmer_id <> v_uid and public.is_admin() is not true then
    raise exception 'FORBIDDEN';
  end if;

  insert into public.order_dispute_messages (dispute_id, sender_id, body, evidence_refs)
  values (p_dispute_id, v_uid, v_body, coalesce(p_evidence_refs, '{}'))
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.admin_resolve_order_dispute(
  p_dispute_id uuid,
  p_status text,
  p_resolution_note text
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_note text := trim(coalesce(p_resolution_note, ''));
  v_d public.order_disputes;
begin
  if public.is_admin() is not true then raise exception 'FORBIDDEN'; end if;
  if p_status not in ('under_review', 'awaiting_info', 'resolved_buyer', 'resolved_seller', 'resolved_split', 'rejected') then
    raise exception 'INVALID_STATE';
  end if;
  if char_length(v_note) < 5 then
    raise exception 'INVALID_DESCRIPTION';
  end if;

  update public.order_disputes
    set status = p_status,
        resolution_note = left(v_note, 2000),
        resolved_by = v_uid,
        resolved_at = case when p_status in ('resolved_buyer', 'resolved_seller', 'resolved_split', 'rejected') then now() else resolved_at end
    where id = p_dispute_id
    returning * into v_d;
  if not found then raise exception 'NOT_FOUND'; end if;

  insert into public.admin_audit_logs (actor_id, action, target_type, target_id, details)
  values (v_uid, 'resolve_order_dispute', 'order_dispute', p_dispute_id::text, jsonb_build_object('status', p_status, 'order_id', v_d.order_id));

  perform public.push_notification(v_d.buyer_id, 'order_dispute', 'Cập nhật xử lý khiếu nại', left(v_note, 180), '/profile/orders/' || v_d.order_id);
  perform public.push_notification(v_d.farmer_id, 'order_dispute', 'Cập nhật xử lý khiếu nại', left(v_note, 180), '/farmer/orders');
end;
$$;

-- Least-privilege function grants (never expose mutation RPCs to anon)
revoke all on function
  public.can_access_order_item(uuid),
  public.submit_delivery_receipt(uuid, integer, numeric, text[], text),
  public.confirm_delivery_receipt(uuid, integer, text, text, text[]),
  public.confirm_receipt_stock_return(uuid, integer),
  public.record_cod_collection(uuid, numeric, text),
  public.admin_adjust_cod_settlement(uuid, numeric, text, text),
  public.open_order_dispute(uuid, text, text, text[]),
  public.add_dispute_message(uuid, text, text[]),
  public.admin_resolve_order_dispute(uuid, text, text)
from public, anon;

grant execute on function
  public.can_access_order_item(uuid),
  public.submit_delivery_receipt(uuid, integer, numeric, text[], text),
  public.confirm_delivery_receipt(uuid, integer, text, text, text[]),
  public.confirm_receipt_stock_return(uuid, integer),
  public.record_cod_collection(uuid, numeric, text),
  public.admin_adjust_cod_settlement(uuid, numeric, text, text),
  public.open_order_dispute(uuid, text, text, text[]),
  public.add_dispute_message(uuid, text, text[]),
  public.admin_resolve_order_dispute(uuid, text, text)
to authenticated;
