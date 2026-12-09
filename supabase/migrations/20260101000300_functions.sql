-- AgriCycle · Migration 3 · RPC, trigger: đặt hàng, trạng thái, carbon, bảng xếp hạng, admin

-- ---------------------------------------------------------------------------
-- Thông báo nội bộ (chỉ gọi từ hàm security definer khác)
-- ---------------------------------------------------------------------------
create or replace function public.push_notification(p_user uuid, p_type text, p_title text, p_body text, p_link text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, type, title, body, link)
  values (p_user, p_type, p_title, p_body, p_link);
$$;
revoke all on function public.push_notification(uuid, text, text, text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Quy tắc chuyển trạng thái hợp lệ (độc lập người thực hiện)
-- ---------------------------------------------------------------------------
create or replace function public.is_valid_transition(p_from text, p_to text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select (p_from, p_to) in (
    ('pending', 'confirmed'), ('pending', 'cancelled'),
    ('confirmed', 'shipping'), ('confirmed', 'cancelled'),
    ('shipping', 'completed'), ('shipping', 'cancelled'),
    ('completed', 'cancelled')
  );
$$;

create or replace function public.order_items_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_buyer uuid;
  v_max numeric;
  v_pair_orders int;
begin
  new.updated_at = now();
  if new.status is distinct from old.status then
    if not public.is_valid_transition(old.status, new.status) then
      raise exception 'INVALID_TRANSITION:% -> %', old.status, new.status;
    end if;

    if new.status = 'completed' then
      new.completed_at = now();
      select o.buyer_id into v_buyer from public.orders o where o.id = new.order_id;
      new.carbon_counted = true;
      -- Chống gian lận 1: buyer = farmer
      if v_buyer = new.farmer_id then
        new.carbon_counted = false;
      else
        -- Chống gian lận 2: giới hạn số đơn cùng một cặp trong một ngày (giờ VN)
        v_max := public.setting_numeric('fraud.max_orders_per_pair_per_day', 3);
        select count(distinct i.order_id) into v_pair_orders
        from public.order_items i
        join public.orders o on o.id = i.order_id
        where o.buyer_id = v_buyer
          and i.farmer_id = new.farmer_id
          and i.status = 'completed'
          and i.carbon_counted
          and i.id <> new.id
          and i.order_id <> new.order_id
          and (i.completed_at at time zone 'Asia/Ho_Chi_Minh')::date = (new.completed_at at time zone 'Asia/Ho_Chi_Minh')::date;
        if v_pair_orders >= v_max then
          new.carbon_counted = false;
        end if;
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists order_items_before_update on public.order_items;
create trigger order_items_before_update
  before update on public.order_items
  for each row execute function public.order_items_before_update();

-- Sau khi đổi trạng thái: hoàn kho, sổ carbon, suy ra trạng thái đơn, lịch sử, thông báo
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

  -- Hoàn tồn kho khi hủy (từ bất kỳ trạng thái nào chưa hủy)
  if new.status = 'cancelled' and new.listing_id is not null then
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

drop trigger if exists order_items_after_status on public.order_items;
create trigger order_items_after_status
  after update of status on public.order_items
  for each row when (old.status is distinct from new.status)
  execute function public.order_items_after_status();

-- ---------------------------------------------------------------------------
-- place_order: một transaction, tự đọc giá/farmer/hệ số carbon từ DB
-- p_items: [{"listing_id": "...", "quantity": 2}, ...]
-- p_address: {"full_name": "...", "phone": "...", "address": "..."}
-- ---------------------------------------------------------------------------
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

  -- Gộp trùng listing, khóa theo thứ tự id để tránh deadlock
  for r in
    select (e ->> 'listing_id')::uuid as listing_id, sum((e ->> 'quantity')::int) as qty
    from jsonb_array_elements(p_items) e
    group by 1
    order by 1
  loop
    if r.qty is null or r.qty < 1 or r.qty > 100000 then raise exception 'INVALID_QUANTITY'; end if;

    select li.id, li.farmer_id, li.title, li.price, li.unit, li.image_url, li.stock, li.status,
           li.category_id, c.co2e_factor_kg_per_kg as factor
      into l
    from public.listings li
    left join public.categories c on c.id = li.category_id
    where li.id = r.listing_id
    for update of li;

    if not found or l.status <> 'active' then raise exception 'LISTING_UNAVAILABLE:%', r.listing_id; end if;
    if l.farmer_id = v_uid then raise exception 'OWN_LISTING:%', r.listing_id; end if;
    if l.stock < r.qty then raise exception 'OUT_OF_STOCK:%', r.listing_id; end if;

    update public.listings set stock = stock - r.qty where id = l.id;

    v_weight := coalesce(public.unit_weight_kg(l.category_id, l.unit), 0);
    v_co2 := round(r.qty * v_weight * coalesce(l.factor, 0), 4);

    insert into public.order_items (order_id, listing_id, farmer_id, title, price, unit, image_url, quantity, co2e_kg, status)
    values (v_order, l.id, l.farmer_id, l.title, l.price, l.unit, l.image_url, r.qty, v_co2, 'pending');

    insert into public.order_status_history (order_item_id, from_status, to_status, changed_by)
    select i.id, null, 'pending', v_uid from public.order_items i
    where i.order_id = v_order and i.listing_id = l.id;

    v_subtotal := v_subtotal + l.price * r.qty;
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

-- ---------------------------------------------------------------------------
-- update_order_item_status: kiểm tra người thực hiện; trigger lo phần còn lại
-- ---------------------------------------------------------------------------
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
  if not exists (select 1 from public.orders o where o.id = p_order_id and o.buyer_id = v_uid) then
    raise exception 'NOT_FOUND';
  end if;
  update public.order_items set status = 'cancelled'
   where order_id = p_order_id and status = 'pending';
  get diagnostics v_n = row_count;
  if v_n = 0 then raise exception 'NOT_CANCELLABLE'; end if;
  return v_n;
end;
$$;

-- Đánh dấu đã thanh toán: chỉ service_role (webhook) được gọi
create or replace function public.mark_order_paid(p_order_id uuid, p_ref text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.orders
     set payment_status = 'paid', payment_ref = p_ref, updated_at = now()
   where id = p_order_id and payment_status = 'unpaid' and payment_method <> 'cod';
$$;
revoke all on function public.mark_order_paid(uuid, text) from public, anon, authenticated;
grant execute on function public.mark_order_paid(uuid, text) to service_role;

-- ---------------------------------------------------------------------------
-- Đánh giá
-- ---------------------------------------------------------------------------
create or replace function public.submit_review(p_order_item_id uuid, p_rating int, p_comment text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  it record;
  v_id uuid;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then raise exception 'INVALID_RATING'; end if;
  select i.id, i.status, i.farmer_id, i.listing_id, o.buyer_id into it
  from public.order_items i join public.orders o on o.id = i.order_id
  where i.id = p_order_item_id;
  if not found or it.buyer_id <> v_uid then raise exception 'NOT_FOUND'; end if;
  if it.status <> 'completed' then raise exception 'NOT_COMPLETED'; end if;
  if exists (select 1 from public.reviews r where r.order_item_id = p_order_item_id) then
    raise exception 'ALREADY_REVIEWED';
  end if;
  insert into public.reviews (order_item_id, listing_id, farmer_id, buyer_id, rating, comment)
  values (p_order_item_id, it.listing_id, it.farmer_id, v_uid, p_rating, nullif(trim(coalesce(p_comment, '')), ''))
  returning id into v_id;
  perform public.push_notification(it.farmer_id, 'review', 'Bạn có đánh giá mới', 'Một khách hàng đã đánh giá ' || p_rating || ' sao.', '/farmer/listings');
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Carbon + bảng xếp hạng (múi giờ Asia/Ho_Chi_Minh)
-- ---------------------------------------------------------------------------
create or replace function public.period_start(p_period text, p_now timestamptz default now())
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select case p_period
    when 'all' then '-infinity'::timestamptz
    when 'day' then date_trunc('day', p_now at time zone 'Asia/Ho_Chi_Minh') at time zone 'Asia/Ho_Chi_Minh'
    when 'week' then date_trunc('week', p_now at time zone 'Asia/Ho_Chi_Minh') at time zone 'Asia/Ho_Chi_Minh'
    when 'month' then date_trunc('month', p_now at time zone 'Asia/Ho_Chi_Minh') at time zone 'Asia/Ho_Chi_Minh'
    else null
  end;
$$;

create or replace function public.get_leaderboard(
  p_period text,
  p_party text,
  p_limit int default 20,
  p_now timestamptz default now()
)
returns table (rnk bigint, display_name text, co2e_kg numeric, is_me boolean)
language sql
stable
security definer
set search_path = ''
as $$
  with sums as (
    select l.user_id, sum(l.co2e_kg) as total
    from public.carbon_ledger l
    where l.party = p_party
      and l.created_at >= public.period_start(p_period, p_now)
      and l.created_at <= p_now
    group by l.user_id
    having sum(l.co2e_kg) > 0
  ), ranked as (
    select s.user_id, s.total, rank() over (order by s.total desc) as rk
    from sums s
  )
  select r.rk,
         case
           when r.user_id = auth.uid() then coalesce(u.full_name, 'Bạn')
           when u.hide_on_leaderboard or u.deleted_at is not null or u.full_name is null then 'Ẩn danh'
           else u.full_name
         end,
         round(r.total, 2),
         r.user_id = auth.uid()
  from ranked r
  join public.users u on u.id = r.user_id
  where r.rk <= least(greatest(p_limit, 1), 100) or r.user_id = auth.uid()
  order by r.rk, r.user_id;
$$;

create or replace function public.get_platform_impact()
returns table (total_co2e_kg numeric, completed_items bigint, farmers bigint, buyers bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce((select sum(l.co2e_kg) from public.carbon_ledger l where l.party = 'seller'), 0),
    (select count(*) from public.order_items i where i.status = 'completed'),
    (select count(*) from public.users u where u.role = 'farmer' and not u.is_locked),
    (select count(*) from public.users u where u.role = 'buyer' and not u.is_locked);
$$;

-- Điểm đánh giá trung bình của nhiều tin đăng / nông dân
create or replace function public.get_rating_summary(p_farmer uuid default null, p_listing uuid default null)
returns table (avg_rating numeric, review_count bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(round(avg(r.rating)::numeric, 2), 0), count(*)
  from public.reviews r
  where (p_farmer is null or r.farmer_id = p_farmer)
    and (p_listing is null or r.listing_id = p_listing);
$$;

-- ---------------------------------------------------------------------------
-- Hồ sơ / quản trị
-- ---------------------------------------------------------------------------
create or replace function public.anonymize_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if exists (select 1 from public.order_items i where i.farmer_id = v_uid and i.status in ('pending', 'confirmed', 'shipping'))
     or exists (select 1 from public.order_items i join public.orders o on o.id = i.order_id
                where o.buyer_id = v_uid and i.status in ('pending', 'confirmed', 'shipping')) then
    raise exception 'HAS_OPEN_ORDERS';
  end if;
  update public.listings set status = 'deleted' where farmer_id = v_uid and status <> 'deleted';
  delete from public.addresses where user_id = v_uid;
  delete from public.notifications where user_id = v_uid;
  update public.users
     set full_name = null, phone = null, avatar_url = null, deleted_at = now(), is_locked = true
   where id = v_uid;
end;
$$;

create or replace function public.admin_set_user_locked(p_user uuid, p_locked boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  if p_user = auth.uid() then raise exception 'CANNOT_LOCK_SELF'; end if;
  update public.users set is_locked = p_locked where id = p_user and role <> 'admin';
  if p_locked then
    update public.listings set status = 'blocked' where farmer_id = p_user and status = 'active';
  else
    update public.listings set status = 'active' where farmer_id = p_user and status = 'blocked';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Quyền thực thi: chỉ người đăng nhập (và anon cho hàm công khai)
-- ---------------------------------------------------------------------------
revoke all on function public.place_order(jsonb, jsonb, text, text, text) from public, anon;
revoke all on function public.update_order_item_status(uuid, text) from public, anon;
revoke all on function public.cancel_order(uuid) from public, anon;
revoke all on function public.submit_review(uuid, int, text) from public, anon;
revoke all on function public.anonymize_my_account() from public, anon;
revoke all on function public.admin_set_user_locked(uuid, boolean) from public, anon;
grant execute on function public.place_order(jsonb, jsonb, text, text, text) to authenticated;
grant execute on function public.update_order_item_status(uuid, text) to authenticated;
grant execute on function public.cancel_order(uuid) to authenticated;
grant execute on function public.submit_review(uuid, int, text) to authenticated;
grant execute on function public.anonymize_my_account() to authenticated;
grant execute on function public.admin_set_user_locked(uuid, boolean) to authenticated;
grant execute on function public.get_leaderboard(text, text, int, timestamptz) to anon, authenticated;
grant execute on function public.get_platform_impact() to anon, authenticated;
grant execute on function public.get_rating_summary(uuid, uuid) to anon, authenticated;
grant execute on function public.period_start(text, timestamptz) to anon, authenticated;
