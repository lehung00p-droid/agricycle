-- AgriCycle · Mega-Batch B2 · Buyer Demands, RFQ & Negotiation (Module A) + Realtime Messaging (Module H)
-- Strictly additive. Fully compatible with Program 1C payment intents, stock locking & RLS invariants.

-- ---------------------------------------------------------------------------
-- 1. Buyer Demand Board
-- ---------------------------------------------------------------------------
create table public.buyer_demands (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references public.users (id) on delete cascade,
  buyer_org_id uuid references public.organizations (id) on delete set null,
  category_id uuid references public.categories (id) on delete set null,
  title text not null check (char_length(trim(title)) between 3 and 150),
  description text check (description is null or char_length(description) <= 3000),
  quantity_kg numeric(14, 2) not null check (quantity_kg > 0),
  max_moisture_pct numeric(5, 2) check (max_moisture_pct is null or max_moisture_pct between 0 and 100),
  target_price_per_kg numeric(12, 0) check (target_price_per_kg is null or target_price_per_kg > 0),
  delivery_region text check (delivery_region is null or char_length(trim(delivery_region)) <= 100),
  needed_by date,
  status text not null default 'open' check (status in ('open', 'fulfilled', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index buyer_demands_status_idx on public.buyer_demands (status, created_at desc);
create index buyer_demands_category_idx on public.buyer_demands (category_id);
create trigger buyer_demands_touch before update on public.buyer_demands
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 2. RFQ & Multi-round Negotiation
-- ---------------------------------------------------------------------------
create table public.rfq_requests (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references public.users (id),
  buyer_org_id uuid references public.organizations (id) on delete set null,
  listing_id uuid not null references public.listings (id),
  seller_id uuid not null references public.users (id),
  seller_org_id uuid references public.organizations (id) on delete set null,
  requested_qty int not null check (requested_qty between 1 and 100000),
  target_unit_price numeric(12, 0) not null check (target_unit_price > 0),
  delivery_method text not null default 'ship' check (delivery_method in ('ship', 'pickup')),
  note text check (note is null or char_length(note) <= 2000),
  status text not null default 'open'
    check (status in ('open', 'quoted', 'countered', 'accepted', 'rejected', 'expired', 'converted')),
  accepted_offer_id uuid,
  converted_order_id uuid references public.orders (id),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (buyer_id <> seller_id)
);
create index rfq_buyer_idx on public.rfq_requests (buyer_id, created_at desc);
create index rfq_seller_idx on public.rfq_requests (seller_id, created_at desc);
create index rfq_status_idx on public.rfq_requests (status, expires_at);
create trigger rfq_touch before update on public.rfq_requests
  for each row execute function public.touch_updated_at();

create table public.rfq_offers (
  id uuid primary key default gen_random_uuid(),
  rfq_id uuid not null references public.rfq_requests (id) on delete cascade,
  round_no int not null check (round_no >= 1),
  proposed_by uuid not null references public.users (id),
  unit_price numeric(12, 0) not null check (unit_price > 0),
  quantity int not null check (quantity between 1 and 100000),
  shipping_fee numeric(14, 0) not null default 0 check (shipping_fee >= 0),
  valid_until timestamptz not null,
  note text check (note is null or char_length(note) <= 1000),
  created_at timestamptz not null default now(),
  unique (rfq_id, round_no)
);
create index rfq_offers_rfq_idx on public.rfq_offers (rfq_id, round_no desc);

alter table public.rfq_requests
  add constraint rfq_accepted_offer_fk foreign key (accepted_offer_id) references public.rfq_offers (id);

-- ---------------------------------------------------------------------------
-- 3. Contextual Realtime Conversations & Messages
-- ---------------------------------------------------------------------------
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references public.users (id),
  seller_id uuid not null references public.users (id),
  buyer_org_id uuid references public.organizations (id) on delete set null,
  seller_org_id uuid references public.organizations (id) on delete set null,
  listing_id uuid references public.listings (id) on delete set null,
  rfq_id uuid references public.rfq_requests (id) on delete set null,
  order_id uuid references public.orders (id) on delete set null,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  check (buyer_id <> seller_id)
);
create index conv_buyer_idx on public.conversations (buyer_id, last_message_at desc);
create index conv_seller_idx on public.conversations (seller_id, last_message_at desc);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid not null references public.users (id),
  body text not null check (char_length(trim(body)) between 1 and 4000),
  message_type text not null default 'text' check (message_type in ('text', 'quote_card', 'system')),
  metadata jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index messages_conv_idx on public.messages (conversation_id, created_at);

-- Helper access check for RFQ / conversation parties (including org members)
create function public.can_access_rfq(p_rfq uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.my_role() is not null and exists (
    select 1 from public.rfq_requests r
    where r.id = p_rfq and (
      r.buyer_id = auth.uid()
      or r.seller_id = auth.uid()
      or (r.buyer_org_id is not null and public.has_org_role(r.buyer_org_id, array['owner', 'admin', 'procurement_manager', 'finance_viewer']))
      or (r.seller_org_id is not null and public.has_org_role(r.seller_org_id, array['owner', 'admin', 'sales_manager', 'finance_viewer']))
      or public.is_admin()
    )
  );
$$;

create function public.can_access_conversation(p_conv uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.my_role() is not null and exists (
    select 1 from public.conversations c
    where c.id = p_conv and (
      c.buyer_id = auth.uid()
      or c.seller_id = auth.uid()
      or (c.buyer_org_id is not null and public.is_org_member(c.buyer_org_id))
      or (c.seller_org_id is not null and public.is_org_member(c.seller_org_id))
      or public.is_admin()
    )
  );
$$;

-- RLS & Privileges
alter table public.buyer_demands enable row level security;
alter table public.rfq_requests enable row level security;
alter table public.rfq_offers enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;

revoke all on public.buyer_demands, public.rfq_requests, public.rfq_offers,
  public.conversations, public.messages from public, anon, authenticated;

grant select on public.buyer_demands to anon, authenticated;
grant insert, update, delete on public.buyer_demands to authenticated;
grant select on public.rfq_requests, public.rfq_offers, public.conversations, public.messages to authenticated;

create policy demands_select on public.buyer_demands for select to anon, authenticated
  using (
    status = 'open'
    or buyer_id = (select auth.uid())
    or (buyer_org_id is not null and public.is_org_member(buyer_org_id))
    or public.is_admin()
  );
create policy demands_insert on public.buyer_demands for insert to authenticated
  with check (
    (select public.my_role()) is not null
    and buyer_id = (select auth.uid())
    and (buyer_org_id is null or public.has_org_role(buyer_org_id, array['owner', 'admin', 'procurement_manager']))
  );
create policy demands_update on public.buyer_demands for update to authenticated
  using (
    (select public.my_role()) is not null
    and (buyer_id = (select auth.uid())
      or (buyer_org_id is not null and public.has_org_role(buyer_org_id, array['owner', 'admin', 'procurement_manager']))
      or public.is_admin())
  );
create policy demands_delete on public.buyer_demands for delete to authenticated
  using (
    (select public.my_role()) is not null
    and (buyer_id = (select auth.uid()) or public.is_admin())
  );

create policy rfq_select on public.rfq_requests for select to authenticated
  using (public.can_access_rfq(id));
create policy rfq_offers_select on public.rfq_offers for select to authenticated
  using (public.can_access_rfq(rfq_id));
create policy conv_select on public.conversations for select to authenticated
  using (public.can_access_conversation(id));
create policy msg_select on public.messages for select to authenticated
  using (public.can_access_conversation(conversation_id));

-- Add messages to supabase_realtime when available
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.messages;
    exception when duplicate_object then null;
    end;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 4. RFQ & Negotiation RPCs
-- ---------------------------------------------------------------------------
create function public.create_rfq(
  p_listing_id uuid, p_qty int, p_target_price numeric,
  p_delivery_method text default 'ship', p_note text default null,
  p_buyer_org_id uuid default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  l public.listings;
  v_rfq uuid;
  v_exp timestamptz := now() + interval '7 days';
begin
  if v_uid is null or public.my_role() is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_qty is null or p_qty not between 1 and 100000 then raise exception 'INVALID_QUANTITY'; end if;
  if p_target_price is null or p_target_price <= 0 then raise exception 'INVALID_LISTING'; end if;
  if p_delivery_method not in ('ship', 'pickup') then raise exception 'INVALID_DELIVERY_METHOD'; end if;
  if p_buyer_org_id is not null and not public.has_org_role(p_buyer_org_id, array['owner', 'admin', 'procurement_manager']) then
    raise exception 'FORBIDDEN';
  end if;

  select * into l from public.listings where id = p_listing_id;
  if not found or l.status <> 'active' then raise exception 'LISTING_UNAVAILABLE'; end if;
  if l.farmer_id = v_uid then raise exception 'OWN_LISTING'; end if;
  if l.stock < p_qty then raise exception 'OUT_OF_STOCK'; end if;

  insert into public.rfq_requests (
    buyer_id, buyer_org_id, listing_id, seller_id, seller_org_id,
    requested_qty, target_unit_price, delivery_method, note, status, expires_at
  ) values (
    v_uid, p_buyer_org_id, l.id, l.farmer_id, l.organization_id,
    p_qty, round(p_target_price, 0), p_delivery_method,
    nullif(trim(coalesce(p_note, '')), ''), 'open', v_exp
  ) returning id into v_rfq;

  insert into public.rfq_offers (rfq_id, round_no, proposed_by, unit_price, quantity, shipping_fee, valid_until, note)
  values (v_rfq, 1, v_uid, round(p_target_price, 0), p_qty, 0, v_exp, nullif(trim(coalesce(p_note, '')), ''));

  perform public.push_notification(l.farmer_id, 'rfq', 'Yêu cầu báo giá mới',
    'Khách hàng vừa gửi RFQ cho ' || l.title, '/rfq/' || v_rfq);
  return v_rfq;
end;
$$;

create function public.submit_rfq_offer(
  p_rfq_id uuid, p_unit_price numeric, p_qty int,
  p_shipping_fee numeric default 0, p_valid_hours int default 72, p_note text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  r public.rfq_requests;
  v_is_buyer boolean;
  v_is_seller boolean;
  v_round int;
  v_offer uuid;
  v_target uuid;
  v_valid timestamptz := now() + make_interval(hours => least(greatest(coalesce(p_valid_hours, 72), 1), 336));
begin
  if v_uid is null or public.my_role() is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_unit_price is null or p_unit_price <= 0 or p_qty is null or p_qty not between 1 and 100000
     or coalesce(p_shipping_fee, 0) < 0 then
    raise exception 'INVALID_LISTING';
  end if;

  select * into r from public.rfq_requests where id = p_rfq_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  v_is_buyer := r.buyer_id = v_uid or (r.buyer_org_id is not null and public.has_org_role(r.buyer_org_id, array['owner', 'admin', 'procurement_manager']));
  v_is_seller := r.seller_id = v_uid or (r.seller_org_id is not null and public.has_org_role(r.seller_org_id, array['owner', 'admin', 'sales_manager']));
  if not (v_is_buyer or v_is_seller) then raise exception 'FORBIDDEN'; end if;
  if r.status not in ('open', 'quoted', 'countered') then raise exception 'RFQ_CLOSED'; end if;
  if r.expires_at <= now() then
    update public.rfq_requests set status = 'expired' where id = r.id;
    raise exception 'RFQ_EXPIRED';
  end if;

  select coalesce(max(round_no), 0) + 1 into v_round from public.rfq_offers where rfq_id = r.id;
  insert into public.rfq_offers (rfq_id, round_no, proposed_by, unit_price, quantity, shipping_fee, valid_until, note)
  values (r.id, v_round, v_uid, round(p_unit_price, 0), p_qty, round(coalesce(p_shipping_fee, 0), 0), v_valid, nullif(trim(coalesce(p_note, '')), ''))
  returning id into v_offer;

  update public.rfq_requests
     set status = case when v_is_seller then 'quoted' else 'countered' end,
         accepted_offer_id = null
   where id = r.id;

  v_target := case when v_is_seller then r.buyer_id else r.seller_id end;
  perform public.push_notification(v_target, 'rfq', 'Báo giá thương lượng mới',
    'Vòng #' || v_round || ' cho RFQ #' || upper(left(r.id::text, 8)), '/rfq/' || r.id);
  return v_offer;
end;
$$;

create function public.respond_rfq(p_rfq_id uuid, p_action text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  r public.rfq_requests;
  o public.rfq_offers;
  v_is_buyer boolean;
  v_is_seller boolean;
  v_target uuid;
begin
  if v_uid is null or public.my_role() is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_action not in ('accept', 'reject') then raise exception 'INVALID_STATE'; end if;
  select * into r from public.rfq_requests where id = p_rfq_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  v_is_buyer := r.buyer_id = v_uid or (r.buyer_org_id is not null and public.has_org_role(r.buyer_org_id, array['owner', 'admin', 'procurement_manager']));
  v_is_seller := r.seller_id = v_uid or (r.seller_org_id is not null and public.has_org_role(r.seller_org_id, array['owner', 'admin', 'sales_manager']));
  if not (v_is_buyer or v_is_seller) then raise exception 'FORBIDDEN'; end if;
  if r.status not in ('open', 'quoted', 'countered') then raise exception 'RFQ_CLOSED'; end if;
  if r.expires_at <= now() then
    update public.rfq_requests set status = 'expired' where id = r.id;
    raise exception 'RFQ_EXPIRED';
  end if;

  if p_action = 'reject' then
    update public.rfq_requests set status = 'rejected' where id = r.id;
  else
    select * into o from public.rfq_offers where rfq_id = r.id order by round_no desc limit 1;
    if not found or o.valid_until <= now() then raise exception 'RFQ_EXPIRED'; end if;
    if o.proposed_by = v_uid then raise exception 'SELF_ACCEPT_FORBIDDEN'; end if;
    update public.rfq_requests set status = 'accepted', accepted_offer_id = o.id where id = r.id;
  end if;

  v_target := case when v_is_seller then r.buyer_id else r.seller_id end;
  perform public.push_notification(v_target, 'rfq',
    case when p_action = 'accept' then 'Báo giá đã được chấp nhận' else 'Báo giá đã bị từ chối' end,
    'RFQ #' || upper(left(r.id::text, 8)), '/rfq/' || r.id);
end;
$$;

-- Atomic conversion from accepted/negotiated RFQ offer directly into a Program-1C-compliant order
create function public.accept_rfq_and_create_order(
  p_rfq_id uuid, p_address jsonb, p_payment_method text default 'cod'
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  r public.rfq_requests;
  o public.rfq_offers;
  l record;
  v_order uuid;
  v_subtotal numeric;
  v_fee numeric;
  v_weight numeric;
  v_co2 numeric;
  v_name text; v_phone text; v_addr text;
  v_is_buyer boolean;
begin
  if v_uid is null or public.my_role() is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_payment_method not in ('cod', 'payos', 'vnpay', 'mock') then raise exception 'INVALID_PAYMENT_METHOD'; end if;

  select * into r from public.rfq_requests where id = p_rfq_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  v_is_buyer := r.buyer_id = v_uid or (r.buyer_org_id is not null and public.has_org_role(r.buyer_org_id, array['owner', 'admin', 'procurement_manager']));
  if not v_is_buyer then raise exception 'FORBIDDEN'; end if;
  if r.status = 'converted' or r.converted_order_id is not null then raise exception 'ALREADY_CONVERTED'; end if;
  if r.status not in ('quoted', 'countered', 'accepted') then raise exception 'RFQ_CLOSED'; end if;
  if r.expires_at <= now() then
    update public.rfq_requests set status = 'expired' where id = r.id;
    raise exception 'RFQ_EXPIRED';
  end if;

  if r.accepted_offer_id is not null then
    select * into o from public.rfq_offers where id = r.accepted_offer_id and rfq_id = r.id;
  else
    select * into o from public.rfq_offers where rfq_id = r.id order by round_no desc limit 1;
    if o.proposed_by = v_uid then raise exception 'SELF_ACCEPT_FORBIDDEN'; end if;
  end if;
  if not found or o.valid_until <= now() then raise exception 'RFQ_EXPIRED'; end if;

  v_name := trim(coalesce(p_address ->> 'full_name', ''));
  v_phone := trim(coalesce(p_address ->> 'phone', ''));
  v_addr := trim(coalesce(p_address ->> 'address', ''));
  if char_length(v_name) < 2 or char_length(v_name) > 100 then raise exception 'INVALID_NAME'; end if;
  if v_phone !~ '^(0|\+84)[0-9]{9,10}$' then raise exception 'INVALID_PHONE'; end if;
  if r.delivery_method = 'ship' and char_length(v_addr) < 5 then raise exception 'INVALID_ADDRESS'; end if;
  if r.delivery_method = 'pickup' and v_addr = '' then v_addr := 'Nhận tại chỗ'; end if;

  select li.id, li.farmer_id, li.title, li.unit, li.image_url, li.stock, li.status,
         li.category_id, c.co2e_factor_kg_per_kg as factor
    into l
  from public.listings li
  left join public.categories c on c.id = li.category_id
  where li.id = r.listing_id
  for update of li;
  if not found or l.status <> 'active' then raise exception 'LISTING_UNAVAILABLE'; end if;
  if l.stock < o.quantity then raise exception 'OUT_OF_STOCK'; end if;

  update public.listings set stock = stock - o.quantity where id = l.id;

  -- Insert order with total_amount=0 so reserve_online_order enforces PAYMENT_METHOD_DISABLED & 30-min hold
  insert into public.orders (buyer_id, status, payment_method, delivery_method, full_name, phone, address, note)
  values (v_uid, 'pending', p_payment_method, r.delivery_method, v_name, v_phone, v_addr, 'RFQ #' || upper(left(r.id::text, 8)))
  returning id into v_order;

  v_weight := coalesce(public.unit_weight_kg(l.category_id, l.unit), 0);
  v_co2 := round(o.quantity * v_weight * coalesce(l.factor, 0), 4);
  v_subtotal := o.unit_price * o.quantity;
  v_fee := case when r.delivery_method = 'pickup' then 0 else o.shipping_fee end;

  insert into public.order_items (order_id, listing_id, farmer_id, title, price, unit, image_url, quantity, co2e_kg, status)
  values (v_order, l.id, l.farmer_id, l.title, o.unit_price, l.unit, l.image_url, o.quantity, v_co2, 'pending');

  insert into public.order_status_history (order_item_id, from_status, to_status, changed_by)
  select i.id, null, 'pending', v_uid from public.order_items i where i.order_id = v_order;

  -- Triggers queue_payment_intent cleanly when payment_method = 'payos'
  update public.orders
     set subtotal = v_subtotal, shipping_fee = v_fee, total_amount = v_subtotal + v_fee
   where id = v_order;

  update public.rfq_requests
     set status = 'converted', accepted_offer_id = o.id, converted_order_id = v_order
   where id = r.id;

  perform public.push_notification(l.farmer_id, 'order_new', 'Đơn hàng từ RFQ đã chốt',
    'Đơn #' || upper(left(v_order::text, 8)) || ' được tạo từ RFQ #' || upper(left(r.id::text, 8)), '/farmer/orders');
  perform public.push_notification(v_uid, 'rfq', 'Đã chuyển RFQ thành đơn hàng',
    'Đơn #' || upper(left(v_order::text, 8)), '/profile/orders/' || v_order);
  return v_order;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Messaging RPCs
-- ---------------------------------------------------------------------------
create function public.get_or_create_conversation(
  p_seller_id uuid, p_listing_id uuid default null,
  p_rfq_id uuid default null, p_order_id uuid default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_conv uuid;
begin
  if v_uid is null or public.my_role() is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_seller_id is null or p_seller_id = v_uid then raise exception 'OWN_LISTING'; end if;

  select id into v_conv from public.conversations
  where ((buyer_id = v_uid and seller_id = p_seller_id) or (buyer_id = p_seller_id and seller_id = v_uid))
    and listing_id is not distinct from p_listing_id
    and rfq_id is not distinct from p_rfq_id
    and order_id is not distinct from p_order_id
  limit 1;
  if found then return v_conv; end if;

  insert into public.conversations (buyer_id, seller_id, listing_id, rfq_id, order_id)
  values (v_uid, p_seller_id, p_listing_id, p_rfq_id, p_order_id)
  returning id into v_conv;
  return v_conv;
end;
$$;

create function public.send_message(
  p_conversation_id uuid, p_body text,
  p_message_type text default 'text', p_metadata jsonb default '{}'::jsonb
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  c public.conversations;
  v_msg uuid;
  v_recipient uuid;
begin
  if v_uid is null or public.my_role() is null then raise exception 'AUTH_REQUIRED'; end if;
  if not public.can_access_conversation(p_conversation_id) then raise exception 'FORBIDDEN'; end if;
  if p_message_type not in ('text', 'quote_card') then raise exception 'INVALID_STATE'; end if;
  if p_body is null or char_length(trim(p_body)) not between 1 and 4000 then raise exception 'INVALID_LISTING'; end if;

  select * into c from public.conversations where id = p_conversation_id for update;
  insert into public.messages (conversation_id, sender_id, body, message_type, metadata)
  values (p_conversation_id, v_uid, trim(p_body), p_message_type, coalesce(p_metadata, '{}'::jsonb))
  returning id into v_msg;

  update public.conversations set last_message_at = now() where id = p_conversation_id;

  v_recipient := case when v_uid = c.buyer_id then c.seller_id else c.buyer_id end;
  perform public.push_notification(v_recipient, 'message', 'Tin nhắn mới',
    left(trim(p_body), 120), '/messages/' || p_conversation_id);
  return v_msg;
end;
$$;

-- Grants
revoke all on function public.can_access_rfq(uuid), public.can_access_conversation(uuid),
  public.create_rfq(uuid, int, numeric, text, text, uuid),
  public.submit_rfq_offer(uuid, numeric, int, numeric, int, text),
  public.respond_rfq(uuid, text),
  public.accept_rfq_and_create_order(uuid, jsonb, text),
  public.get_or_create_conversation(uuid, uuid, uuid, uuid),
  public.send_message(uuid, text, text, jsonb) from public, anon;

grant execute on function public.can_access_rfq(uuid), public.can_access_conversation(uuid),
  public.create_rfq(uuid, int, numeric, text, text, uuid),
  public.submit_rfq_offer(uuid, numeric, int, numeric, int, text),
  public.respond_rfq(uuid, text),
  public.accept_rfq_and_create_order(uuid, jsonb, text),
  public.get_or_create_conversation(uuid, uuid, uuid, uuid),
  public.send_message(uuid, text, text, jsonb) to authenticated;
