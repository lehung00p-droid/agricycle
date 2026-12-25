-- Additive. One PayOS merchant per database. No external calls or automatic refunds.
alter table public.payment_receipts alter column amount type numeric(24,0);
alter table public.orders
  alter column captured_amount type numeric(24,0),
  add column obligation_version integer not null default 1,
  add column reconciliation_hold boolean not null default false,
  add column refunded_amount numeric(24,0) not null default 0 check (refunded_amount >= 0),
  add column allocated_version integer;

-- The first code retains the legacy 48-bit mapping. Subsequent codes are disjoint
-- and below JS MAX_SAFE_INTEGER. Verify provider limits before enabling staging.
create sequence public.replacement_code start 281474976710656 maxvalue 9007199254740991;
revoke all on sequence public.replacement_code from public,anon,authenticated;
create table public.payment_intents (
  order_id uuid not null references public.orders,
  version integer not null,
  code text primary key,
  link_id text unique,
  amount numeric(14,0) not null check (amount > 0),
  expires_at timestamptz not null,
  state text not null check (state in ('ready','creating','active','cancel_pending','closed','paid')),
  updated_at timestamptz not null default now(),
  unique(order_id,version),
  check (state <> 'active' or link_id is not null)
);
create unique index active_intent on public.payment_intents(order_id) where state='active';

-- Inbox also holds unknown orders and conflicting deliveries. Never persist raw bodies.
create table public.webhook_inbox (
  provider text not null, reference text not null, order_ref text not null,
  link_id text not null, amount numeric not null, order_id uuid references public.orders,
  outcome text not null, received_at timestamptz not null default clock_timestamp(),
  primary key(provider,reference,order_ref,link_id,amount)
);
create table public.reconciliation_cases (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders,
  reason text not null, delta numeric not null,
  revision integer not null default 1,
  opened_at timestamptz not null default clock_timestamp(),
  resolved_at timestamptz
);
create unique index open_case on public.reconciliation_cases(order_id) where resolved_at is null;
create table public.allocation_decisions (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.reconciliation_cases,
  revision integer not null,
  refund numeric not null check(refund >= 0),
  evidence text unique,
  requested_by uuid not null references public.users,
  approved_by uuid references public.users,
  requested_at timestamptz not null default clock_timestamp(), approved_at timestamptz,
  unique(case_id,revision),
  check (approved_by is distinct from requested_by),
  check (refund=0 or nullif(trim(evidence),'') is not null)
);
create table public.stock_returns (
  item_id uuid primary key references public.order_items,
  received_by uuid references public.users, received_at timestamptz
);
alter table public.payment_intents enable row level security;
alter table public.webhook_inbox enable row level security;
alter table public.reconciliation_cases enable row level security;
alter table public.allocation_decisions enable row level security;
alter table public.stock_returns enable row level security;
revoke all on public.payment_intents,public.webhook_inbox,public.reconciliation_cases,
  public.allocation_decisions,public.stock_returns from public,anon,authenticated;
grant select on public.payment_intents,public.webhook_inbox,public.reconciliation_cases,
  public.allocation_decisions,public.stock_returns to service_role;

create function public.hold_order(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path='' as $$
declare o public.orders;
begin
  update public.orders set reconciliation_hold=true,allocated_version=null,updated_at=now()
    where id=p_id returning * into strict o;
  insert into public.reconciliation_cases(order_id,reason,delta)
    values(p_id,p_reason,coalesce(o.captured_amount,0)-o.refunded_amount-o.total_amount)
    on conflict(order_id) where resolved_at is null do update
      set revision=reconciliation_cases.revision+1, reason=case
        when reconciliation_cases.reason in ('legacy','reference_conflict') then reconciliation_cases.reason
        else excluded.reason end, delta=excluded.delta;
  update public.payment_intents set state=case when state='ready' then 'closed' else 'cancel_pending' end,
    updated_at=now() where order_id=p_id and state in ('creating','active','ready');
end;
$$;
revoke all on function public.hold_order(uuid,text) from public,anon,authenticated,service_role;

-- Quarantine historical payments without assuming old links, totals or refunds are valid.
do $$
declare r record;
begin
  for r in select id from public.orders o where payment_method <> 'cod'
    and (payment_status='paid' or captured_amount is not null or exists
         (select 1 from public.payment_receipts where order_id=o.id))
  loop perform public.hold_order(r.id,'legacy'); end loop;
end;
$$;

create or replace function public.reserve_online_order() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.payment_method in ('mock','vnpay') and not exists
    (select 1 from public.settings where key='payment.allow_'||new.payment_method and value='true'::jsonb)
  then raise exception 'PAYMENT_METHOD_DISABLED'; end if;
  if new.payment_method <> 'cod' and new.payment_status='unpaid' then
    new.expires_at := date_trunc('second',now()) + interval '30 minutes';
  end if;
  return new;
end;
$$;

-- place_order inserts a zero total then prices under the inventory locks.
create function public.queue_payment_intent() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.payment_method <> 'payos' then return new; end if;
  if new.obligation_version <> old.obligation_version then
    update public.payment_intents set updated_at=now(),
      state=case when state='ready' then 'closed' else 'cancel_pending' end
      where order_id=new.id and state in ('active','creating','ready');
  end if;
  if new.total_amount>0 and new.payment_status='unpaid' and new.status='pending'
     and new.expires_at>clock_timestamp() and not new.reconciliation_hold
     and coalesce(new.captured_amount,0)=0 and
     (old.total_amount=0 or (new.obligation_version<>old.obligation_version and exists
        (select 1 from public.payment_intents where order_id=new.id))) then
    insert into public.payment_intents(order_id,version,code,amount,expires_at,state)
      values(new.id,new.obligation_version,
        case when new.obligation_version=1 then new.payos_code else nextval('public.replacement_code')::text end,
        new.total_amount,new.expires_at,'ready');
  end if;
  return new;
end;
$$;
create trigger queue_payment after update of total_amount on public.orders
  for each row execute function public.queue_payment_intent();

-- Claim only one creation. Uncertain responses must be looked up, never blindly retried.
create function public.claim_payment_intent(p_id uuid) returns public.payment_intents
language plpgsql security definer set search_path='' as $$
declare o public.orders; i public.payment_intents;
begin
  select * into strict o from public.orders where id=p_id for update;
  if o.status<>'pending' or o.payment_status<>'unpaid' or o.reconciliation_hold
    or o.expires_at<=clock_timestamp() or exists
      (select from public.payment_intents where order_id=p_id and state='cancel_pending')
    then return null; end if;
  update public.payment_intents set state='creating',updated_at=now()
    where order_id=p_id and state='ready' and version=o.obligation_version
      and expires_at>clock_timestamp() and amount=o.total_amount returning * into i;
  return i;
end;
$$;

create function public.finish_payment_intent(p_code text,p_link text,p_cancelled boolean) returns boolean
language plpgsql security definer set search_path='' as $$
declare o public.orders; i public.payment_intents;
begin
  select * into strict o from public.orders where id=(select order_id from public.payment_intents where code=p_code) for update;
  select * into strict i from public.payment_intents where code=p_code for update;
  if nullif(trim(p_link),'') is null or (i.link_id is not null and i.link_id<>p_link)
    then raise exception 'LINK_CONFLICT'; end if;
  if p_cancelled then
    update public.payment_intents set state='closed',link_id=p_link,updated_at=now()
      where code=p_code and state='cancel_pending';
    return found;
  end if;
  if i.state not in ('creating','cancel_pending') then return false; end if;
  update public.payment_intents set link_id=p_link,updated_at=now(),state=case
    when i.state='creating' and i.version=o.obligation_version and o.status='pending'
      and not o.reconciliation_hold and o.payment_status='unpaid' and i.amount=o.total_amount
      and least(o.expires_at,i.expires_at)>clock_timestamp() then 'active'
    else 'cancel_pending' end where code=p_code returning * into i;
  return i.state='active';
end;
$$;
revoke all on function public.claim_payment_intent(uuid), public.finish_payment_intent(text,text,boolean)
  from public,anon,authenticated;
grant execute on function public.claim_payment_intent(uuid), public.finish_payment_intent(text,text,boolean) to service_role;

create or replace function public.reprice_cancelled_lines() returns trigger
language plpgsql security definer set search_path='' as $$
declare remaining numeric; o public.orders;
begin
  select coalesce(sum(price*quantity),0) into remaining from public.order_items
    where order_id=new.order_id and status<>'cancelled';
  update public.orders set quoted_total=coalesce(quoted_total,total_amount),
    obligation_version=obligation_version+1, subtotal=remaining,
    shipping_fee=case when remaining=0 then 0 else shipping_fee end,
    total_amount=remaining+case when remaining=0 then 0 else shipping_fee end, updated_at=now()
    where id=new.order_id returning * into o;
  if o.payment_method<>'cod' and (o.payment_status='paid' or o.reconciliation_hold or o.captured_amount>0)
    then perform public.hold_order(o.id,'repriced_after_capture'); end if;
  if old.status in ('shipping','completed') then
    insert into public.stock_returns(item_id) values(new.id);
  end if;
  return new;
end;
$$;

create function public.confirm_stock_return(p_item uuid) returns void
language plpgsql security definer set search_path='' as $$
declare i public.order_items;
begin
  if public.is_admin() is not true then raise exception 'FORBIDDEN'; end if;
  select * into strict i from public.order_items where id=p_item and status='cancelled' for update;
  update public.stock_returns set received_at=clock_timestamp(),received_by=auth.uid()
    where item_id=p_item and received_at is null;
  if not found then raise exception 'NO_PENDING_RETURN'; end if;
  update public.listings set stock=stock+i.quantity where id=i.listing_id;
  if not found then raise exception 'MISSING_LISTING'; end if;
end;
$$;
revoke all on function public.confirm_stock_return(uuid) from public,anon;
grant execute on function public.confirm_stock_return(uuid) to authenticated;

-- All PayOS callers must supply the signed link ID. The old endpoint only handles mock.
create function public.record_verified_payment(
  p_provider text,p_order_ref text,p_reference text,p_amount numeric,p_link_id text
) returns text language plpgsql security definer set search_path='' as $$
declare
  o public.orders; i public.payment_intents; seen public.webhook_inbox;
  result text; exact_link boolean := false;
begin
  if p_provider is null or p_provider not in ('payos','mock') or nullif(trim(p_reference),'') is null
    or length(p_reference)>200 or nullif(trim(p_order_ref),'') is null or length(p_order_ref)>64
    or p_link_id is null or length(p_link_id)>200 then return 'invalid'; end if;
  if p_provider='payos' then
    select * into o from public.orders where id=coalesce(
      (select order_id from public.payment_intents where code=p_order_ref),
      (select id from public.orders where payos_code=p_order_ref),
      (select order_id from public.payment_intents where link_id=p_link_id)) for update;
    select * into i from public.payment_intents where code=p_order_ref for update;
    exact_link := coalesce(i.state='active' and i.version=o.obligation_version and i.link_id=p_link_id
      and i.amount=o.total_amount and i.expires_at>clock_timestamp(),false);
  else
    select * into o from public.orders where id=p_order_ref::uuid and payment_method='mock' for update;
    if not found then return 'not_found'; end if;
    p_amount := coalesce(o.quoted_total,o.total_amount);
    exact_link := o.obligation_version=1;
  end if;
  if p_amount is null or p_amount<=0 or p_amount>9007199254740991 or trunc(p_amount)<>p_amount then
    return 'invalid'; end if;

  -- Serialize even when a reference is delivered against different orders.
  perform pg_advisory_xact_lock(hashtextextended(p_provider||':'||p_reference,0));
  select * into seen from public.webhook_inbox where provider=p_provider and reference=p_reference
    and outcome<>'conflict' limit 1;
  if found and seen.order_ref=p_order_ref and seen.amount=p_amount and seen.link_id=p_link_id then
    return case when seen.outcome='unmatched' then 'unmatched' else 'duplicate' end;
  end if;
  if seen.reference is not null or exists (select from public.payment_receipts
     where provider=p_provider and reference=p_reference) then
    result := 'conflict';
  elsif o.id is null then
    result := 'unmatched';
  else
    if o.payment_status='unpaid' and o.status='pending' and o.expires_at<=clock_timestamp() then
      perform public.lock_pending_stock(o.id);
      update public.order_items set status='cancelled' where order_id=o.id and status='pending';
      select * into o from public.orders where id=o.id;
    end if;
    result := case when exact_link and o.payment_status='unpaid' and o.status='pending'
      and o.expires_at>clock_timestamp() and o.total_amount=p_amount
      and not o.reconciliation_hold and coalesce(o.captured_amount,0)=0
      then 'applied' else 'review' end;
  end if;
  insert into public.webhook_inbox(provider,reference,order_ref,link_id,amount,order_id,outcome)
    values(p_provider,p_reference,p_order_ref,p_link_id,p_amount,o.id,result)
    on conflict do nothing;
  if not found or result='unmatched' then return result; end if;
  if result='conflict' then
    if o.id is not null then perform public.hold_order(o.id,'reference_conflict'); end if;
    return result;
  end if;
  insert into public.payment_receipts(provider,reference,order_id,amount,disposition)
    values(p_provider,p_reference,o.id,p_amount,result);
  update public.orders set captured_amount=coalesce(captured_amount,0)+p_amount,
    payment_status=case when result='applied' then 'paid' else payment_status end,
    allocated_version=case when result='applied' then obligation_version end,
    updated_at=now() where id=o.id;
  if result='review' then
    perform public.hold_order(o.id,case when o.status='cancelled' then 'late'
      when not exact_link then 'stale_or_unknown_link' else 'amount_or_duplicate_transfer' end);
  else
    update public.payment_intents set state='paid',updated_at=now() where code=i.code;
  end if;
  return result;
end;
$$;
revoke all on function public.record_verified_payment(text,text,text,numeric,text) from public,anon,authenticated;
grant execute on function public.record_verified_payment(text,text,text,numeric,text) to service_role;
create or replace function public.record_payment(p_provider text,p_order_ref text,p_reference text,p_amount numeric)
returns text language plpgsql security definer set search_path='' as $$
begin
  if p_provider is distinct from 'mock' then return 'invalid'; end if;
  return public.record_verified_payment('mock',p_order_ref,p_reference,null,'');
end;
$$;

-- No money movement. Two independent administrators record externally verified
-- refund evidence and authorize allocation of the remainder. A new event invalidates drafts.
create function public.request_allocation(p_id uuid,p_evidence text) returns uuid
language plpgsql security definer set search_path='' as $$
declare o public.orders; c public.reconciliation_cases; decision uuid;
begin
  if public.is_admin() is not true then raise exception 'FORBIDDEN'; end if;
  select * into strict o from public.orders where id=p_id and reconciliation_hold for update;
  select * into strict c from public.reconciliation_cases where order_id=p_id and resolved_at is null;
  if c.delta<0 or c.reason in ('reference_conflict','legacy') or o.captured_amount is null
     or coalesce(trim(p_evidence),'')='' then raise exception 'EVIDENCE_REQUIRED'; end if;
  insert into public.allocation_decisions(case_id,revision,refund,evidence,requested_by)
    values(c.id,c.revision,c.delta,nullif(trim(p_evidence),''),auth.uid()) returning id into decision;
  return decision;
end;
$$;
create function public.approve_allocation(p_decision uuid) returns void
language plpgsql security definer set search_path='' as $$
declare o public.orders; d public.allocation_decisions; c public.reconciliation_cases;
begin
  if public.is_admin() is not true then raise exception 'FORBIDDEN'; end if;
  select * into strict d from public.allocation_decisions where id=p_decision;
  if d.requested_by=auth.uid() then raise exception 'SECOND_APPROVER_REQUIRED'; end if;
  select * into strict o from public.orders where id=(
    select order_id from public.reconciliation_cases where id=d.case_id) for update;
  select * into strict c from public.reconciliation_cases where id=d.case_id;
  if c.resolved_at is not null then return; end if;
  if c.revision<>d.revision or o.captured_amount-o.refunded_amount-d.refund is distinct from o.total_amount
     or (o.total_amount>0 and o.payment_status<>'paid' and
        (o.expires_at is null or o.expires_at<=clock_timestamp()))
     then raise exception 'STALE_DECISION'; end if;
  update public.allocation_decisions set approved_at=clock_timestamp(),approved_by=auth.uid() where id=d.id;
  update public.reconciliation_cases set resolved_at=clock_timestamp() where id=c.id;
  update public.orders set refunded_amount=refunded_amount+d.refund,reconciliation_hold=false,
    payment_status=case when total_amount=0 then 'refunded' else 'paid' end,
    allocated_version=obligation_version,updated_at=now() where id=o.id;
end;
$$;
revoke all on function public.request_allocation(uuid,text),public.approve_allocation(uuid) from public,anon;
grant execute on function public.request_allocation(uuid,text),public.approve_allocation(uuid) to authenticated;

-- Authoritative gate shared by the status RPC and any future write path.
create function public.assert_fulfillment(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare o public.orders;
begin
  select * into strict o from public.orders where id=p_id for update;
  if o.payment_method='cod' then return; end if;
  if o.reconciliation_hold or exists(select from public.reconciliation_cases
    where order_id=p_id and resolved_at is null) then raise exception 'RECONCILIATION_REQUIRED'; end if;
  if o.payment_status<>'paid' or o.total_amount<=0 or o.allocated_version is distinct from o.obligation_version
     or o.captured_amount-o.refunded_amount is distinct from o.total_amount
    then raise exception 'PAYMENT_REQUIRED'; end if;
end;
$$;
revoke all on function public.assert_fulfillment(uuid) from public,anon,authenticated;
create function public.guard_fulfillment() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  perform public.assert_fulfillment(new.order_id);
  return new;
end;
$$;
create trigger guard_fulfillment before update of status on public.order_items
  for each row when (old.status is distinct from new.status and new.status in ('confirmed','shipping','completed'))
  execute function public.guard_fulfillment();

create or replace function public.order_items_after_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_buyer uuid;
  v_total int; v_cancelled int; v_done int; v_ship int; v_conf int;
  v_status text;
  v_short text;
  v_msg text;
begin
  select o.buyer_id into v_buyer from public.orders o where o.id = new.order_id;
  v_short := upper(left(new.order_id::text, 8));

  insert into public.order_status_history (order_item_id, from_status, to_status, changed_by)
  values (new.id, old.status, new.status, auth.uid());

  -- Hoàn tồn kho khi hủy (chỉ trước khi xuất kho)
  if new.status = 'cancelled' and old.status in ('pending','confirmed') and new.listing_id is not null then
    update public.listings set stock = stock + new.quantity where id = new.listing_id;
  end if;

  -- Sổ carbon: chỉ ghi khi hoàn thành; đảo bút toán khi hủy một mục đã hoàn thành
  if new.status = 'completed' and new.carbon_counted and new.co2e_kg <> 0 then
    insert into public.carbon_ledger (user_id, order_item_id, party, kind, co2e_kg)
    values (v_buyer, new.id, 'buyer', 'earn', new.co2e_kg),
           (new.farmer_id, new.id, 'seller', 'earn', new.co2e_kg)
    on conflict do nothing;
  elsif old.status = 'completed' and new.status = 'cancelled' then
    insert into public.carbon_ledger (user_id, order_item_id, party, kind, co2e_kg)
    select l.user_id, l.order_item_id, l.party, 'reverse', -l.co2e_kg
    from public.carbon_ledger l
    where l.order_item_id = new.id and l.kind = 'earn'
    on conflict do nothing;
  end if;

  -- Suy ra trạng thái tổng của đơn
  select count(*), count(*) filter (where status = 'cancelled'), count(*) filter (where status = 'completed'),
         count(*) filter (where status = 'shipping'), count(*) filter (where status = 'confirmed')
    into v_total, v_cancelled, v_done, v_ship, v_conf
  from public.order_items where order_id = new.order_id;

  v_status := case
    when v_cancelled = v_total then 'cancelled'
    when v_done > 0 and v_done + v_cancelled = v_total then 'completed'
    when v_ship > 0 or v_done > 0 then 'shipping'
    when v_conf > 0 then 'confirmed'
    else 'pending'
  end;
  update public.orders set status = v_status, updated_at = now()
  where id = new.order_id and status is distinct from v_status;

  -- Thông báo
  if new.status = 'completed' then
    v_msg := case when new.carbon_counted and new.co2e_kg > 0
      then format('%s hoàn thành. Ước tính giảm phát thải: %s kg CO₂e.', new.title, trim(to_char(new.co2e_kg, 'FM999999990.00')))
      else format('%s hoàn thành.', new.title) end;
    perform public.push_notification(v_buyer, 'order_status', 'Đơn #' || v_short || ' hoàn thành', v_msg, '/profile/orders/' || new.order_id);
    perform public.push_notification(new.farmer_id, 'order_status', 'Đơn #' || v_short || ' hoàn thành', v_msg, '/farmer/orders');
  elsif new.status = 'cancelled' then
    perform public.push_notification(v_buyer, 'order_status', 'Đơn #' || v_short || ' đã hủy', new.title || ' đã bị hủy.', '/profile/orders/' || new.order_id);
    if auth.uid() is distinct from new.farmer_id then
      perform public.push_notification(new.farmer_id, 'order_status', 'Đơn #' || v_short || ' đã hủy', new.title || ' đã bị hủy.', '/farmer/orders');
    end if;
  else
    perform public.push_notification(v_buyer, 'order_status', 'Đơn #' || v_short || ' cập nhật',
      new.title || ' - ' || case new.status when 'confirmed' then 'đã xác nhận' when 'shipping' then 'đang giao' else new.status end || '.',
      '/profile/orders/' || new.order_id);
  end if;

  return new;
end;
$$;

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

  select i.id, i.order_id, i.status, i.farmer_id, o.buyer_id, o.payment_method, o.payment_status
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

  if p_status in ('confirmed','shipping','completed') then
    perform public.assert_fulfillment(it.order_id);
  end if;

  update public.order_items set status = p_status where id = p_item_id;
end;
$$;

create or replace function public.anonymize_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  perform 1 from public.users where id = v_uid and not is_locked and deleted_at is null for update;
  if not found then raise exception 'ACCOUNT_LOCKED'; end if;
  perform 1 from public.listings where farmer_id = v_uid order by id for update;
  if exists (select 1 from public.order_items i where i.farmer_id = v_uid and i.status in ('pending', 'confirmed', 'shipping'))
     or exists (select 1 from public.order_items i join public.orders o on o.id = i.order_id
                where o.buyer_id = v_uid and i.status in ('pending', 'confirmed', 'shipping')) then
    raise exception 'HAS_OPEN_ORDERS';
  end if;
  if exists (
    select 1 from public.reconciliation_cases c join public.orders o on o.id=c.order_id
    where c.resolved_at is null and (o.buyer_id=v_uid or exists(
      select 1 from public.order_items i where i.order_id=o.id and i.farmer_id=v_uid))
  ) then raise exception 'OPEN_RECONCILIATION'; end if;
  update public.listings set status = 'deleted' where farmer_id = v_uid and status <> 'deleted';
  -- Only on the owner's explicit request once all transactions are closed.
  update public.orders set full_name = null, phone = null, address = null, note = null
    where buyer_id = v_uid;
  delete from public.addresses where user_id = v_uid;
  delete from public.notifications where user_id = v_uid;
  update public.users
     set full_name = null, phone = null, avatar_url = null, deleted_at = now(), is_locked = true
   where id = v_uid;
end;
$$;
