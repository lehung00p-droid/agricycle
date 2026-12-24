-- One migration, additive. No expiry backfill on pre-existing orders.
alter table public.orders
  add column quoted_total numeric(14,0) check (quoted_total >= 0),
  add column captured_amount numeric(14,0) check (captured_amount >= 0),
  add column expires_at timestamptz,
  add column payos_code text generated always as (
    case when payment_method = 'payos' then
      (('x' || left(replace(id::text, '-', ''), 12))::bit(48)::bigint)::text
    end
  ) stored;

-- Same deterministic code as orderCodeFromId. Abort on ambiguity, never reassign.
create unique index orders_payos_code on public.orders(payos_code) where payos_code is not null;
create index orders_due on public.orders(expires_at)
  where payment_status = 'unpaid' and status = 'pending' and expires_at is not null;

create function public.reserve_online_order() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.payment_method <> 'cod' and new.payment_status = 'unpaid' then
    new.expires_at := now() + interval '30 minutes';
  end if;
  return new;
end;
$$;
create trigger reserve_online_order before insert on public.orders
for each row execute function public.reserve_online_order();

-- Call only under the parent order lock. Keep the original shipping quote
-- (including free shipping) until the final line is cancelled.
create function public.reprice_cancelled_lines() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  remaining numeric;
begin
  select coalesce(sum(price * quantity), 0) into remaining
    from public.order_items where order_id = new.order_id and status <> 'cancelled';
  update public.orders
     set quoted_total = coalesce(quoted_total, total_amount),
         captured_amount = case when payment_status = 'paid'
           then coalesce(captured_amount, total_amount) else captured_amount end,
         subtotal = remaining,
         shipping_fee = case when remaining = 0 then 0 else shipping_fee end,
         total_amount = remaining + case when remaining = 0 then 0 else shipping_fee end,
         updated_at = now()
   where id = new.order_id;
  return new;
end;
$$;
create trigger reprice_cancelled_lines after update of status on public.order_items
for each row when (old.status is distinct from new.status and new.status = 'cancelled')
execute function public.reprice_cancelled_lines();

-- Acquire parent before child in every status-changing RPC. A separate
-- statement after waiting sees the committed payment and sibling states.
create or replace function public.update_order_item_status(p_item_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  it record;
  v_admin boolean;
  v_farmer boolean;
  v_buyer boolean;
  v_ok boolean;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if public.my_role() is null then raise exception 'ACCOUNT_LOCKED'; end if;

  perform 1 from public.orders o
   join public.order_items i on i.order_id = o.id
   where i.id = p_item_id and (i.farmer_id = v_uid or o.buyer_id = v_uid or public.is_admin())
   for update of o;
  if not found then raise exception 'NOT_FOUND'; end if;

  select i.id, i.status, i.farmer_id, o.buyer_id, o.payment_method, o.payment_status
    into it
  from public.order_items i join public.orders o on o.id = i.order_id
  where i.id = p_item_id
  for update of i;
  if not found then raise exception 'NOT_FOUND'; end if;

  v_admin := public.is_admin();
  v_farmer := it.farmer_id = v_uid;
  v_buyer := it.buyer_id = v_uid;
  if not (v_admin or v_farmer or v_buyer) then raise exception 'NOT_FOUND'; end if;

  v_ok := case
    when it.status = 'pending' and p_status = 'confirmed' then v_farmer or v_admin
    when it.status = 'pending' and p_status = 'cancelled' then v_farmer or v_buyer or v_admin
    when it.status = 'confirmed' and p_status = 'shipping' then v_farmer or v_admin
    when it.status = 'confirmed' and p_status = 'cancelled' then v_farmer or v_admin
    when it.status = 'shipping' and p_status = 'completed' then v_farmer or v_buyer or v_admin
    when it.status = 'shipping' and p_status = 'cancelled' then v_farmer or v_admin
    when it.status = 'completed' and p_status = 'cancelled' then v_admin
    else false
  end;
  if not v_ok then raise exception 'FORBIDDEN_TRANSITION:% -> %', it.status, p_status; end if;

  -- Thanh toán online phải xác nhận đã trả tiền trước khi người bán xác nhận
  if p_status = 'confirmed' and it.payment_method <> 'cod' and it.payment_status <> 'paid' then
    raise exception 'PAYMENT_REQUIRED';
  end if;

  update public.order_items set status = p_status where id = p_item_id;
end;
$$;

-- Same listing order as place_order.
create function public.lock_pending_stock(p_order_id uuid) returns void
language sql set search_path = '' as $$
  select 1 from public.listings l
    join public.order_items i on i.listing_id = l.id
   where i.order_id = p_order_id and i.status = 'pending'
   order by l.id for update of l;
$$;
revoke all on function public.lock_pending_stock(uuid) from public, anon, authenticated;

-- Người mua hủy toàn bộ phần còn "chờ xác nhận" của đơn
create or replace function public.cancel_order(p_order_id uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_n int;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if public.my_role() is null then raise exception 'ACCOUNT_LOCKED'; end if;
  perform 1 from public.orders where id = p_order_id and buyer_id = v_uid for update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  perform public.lock_pending_stock(p_order_id);
  update public.order_items set status = 'cancelled'
   where order_id = p_order_id and status = 'pending';
  get diagnostics v_n = row_count;
  if v_n = 0 then raise exception 'NOT_CANCELLABLE'; end if;
  return v_n;
end;
$$;

-- One invocation per scheduled tick. SKIP LOCKED allows concurrent workers.
create function public.expire_unpaid_orders(p_limit int default 50) returns int
language plpgsql security definer set search_path = '' as $$
declare
  target uuid;
  processed int := 0;
begin
  for target in
    select id from public.orders
     where payment_method <> 'cod' and status = 'pending'
       and payment_status = 'unpaid' and expires_at <= statement_timestamp()
     order by expires_at, id limit least(greatest(p_limit, 1), 100)
     for update skip locked
  loop
    perform public.lock_pending_stock(target);
    update public.order_items set status = 'cancelled'
     where order_id = target and status = 'pending';
    if found then processed := processed + 1; end if;
  end loop;
  return processed;
end;
$$;
revoke all on function public.expire_unpaid_orders(int) from public, anon, authenticated;
grant execute on function public.expire_unpaid_orders(int) to service_role;

-- No raw webhook bodies or payer details. A second distinct transfer is
-- recorded for reconciliation, never credited to the same order twice.
create table public.payment_receipts (
  provider text not null check (provider in ('payos','mock')),
  reference text not null check (length(trim(reference)) between 1 and 200),
  order_id uuid not null references public.orders(id),
  amount numeric(14,0) not null check (amount > 0),
  disposition text not null check (disposition in ('applied','review')),
  received_at timestamptz not null default now(),
  primary key (provider, reference)
);
alter table public.payment_receipts enable row level security;
revoke all on public.payment_receipts from public, anon, authenticated;
create unique index one_applied_payment on public.payment_receipts(order_id)
  where disposition = 'applied';

create function public.record_payment(
  p_provider text, p_order_ref text, p_reference text, p_amount numeric
) returns text language plpgsql security definer set search_path = '' as $$
declare
  o public.orders%rowtype;
  seen public.payment_receipts%rowtype;
  result text;
  paid numeric;
begin
  if p_provider is null or p_provider not in ('payos','mock')
     or nullif(trim(p_reference),'') is null or length(p_reference) > 200 then
    return 'invalid';
  end if;
  if p_provider = 'payos' then
    select * into o from public.orders where payos_code = p_order_ref for update;
  else
    select * into o from public.orders where id = p_order_ref::uuid and payment_method = 'mock' for update;
  end if;
  if not found then return 'not_found'; end if;
  paid := case when p_provider = 'mock' then coalesce(o.quoted_total, o.total_amount) else p_amount end;
  if paid is null or paid <= 0 or paid <> coalesce(o.quoted_total, o.total_amount) then
    return 'amount_mismatch';
  end if;

  if o.payment_status = 'unpaid' and o.status = 'pending' and o.expires_at <= clock_timestamp() then
    perform public.lock_pending_stock(o.id);
    update public.order_items set status = 'cancelled' where order_id = o.id and status = 'pending';
    o.status := 'cancelled';
  end if;
  result := case when o.payment_status = 'unpaid' and o.status = 'pending'
    and o.total_amount > 0 then 'applied' else 'review' end;

  insert into public.payment_receipts(provider, reference, order_id, amount, disposition)
    values (p_provider, p_reference, o.id, paid, result)
    on conflict (provider, reference) do nothing;
  if not found then
    select * into seen from public.payment_receipts
      where provider = p_provider and reference = p_reference;
    if seen.order_id <> o.id or seen.amount <> paid then return 'conflict'; end if;
    return 'duplicate';
  end if;
  if result = 'applied' then
    update public.orders set payment_status = 'paid', captured_amount = paid, updated_at = now()
     where id = o.id;
  end if;
  return result;
end;
$$;
revoke all on function public.record_payment(text,text,text,numeric) from public, anon, authenticated;
grant execute on function public.record_payment(text,text,text,numeric) to service_role;

-- Retain legacy function signature for dev tests only. Production PayOS
-- receipts must supply an amount and pass record_payment instead.
create or replace function public.mark_order_paid(p_order_id uuid, p_ref text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.record_payment('mock', p_order_id::text, p_ref, null) not in ('applied','duplicate') then
    raise exception 'PAYMENT_NOT_APPLIED';
  end if;
end;
$$;
