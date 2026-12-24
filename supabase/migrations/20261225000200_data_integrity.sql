-- Optimistic stock changes and gallery metadata must commit together.
-- Do not let an older browser write a stale absolute stock count directly.
revoke update on public.listings from authenticated, anon;
grant update(title, description, category_id, price, unit, region, status, image_url, lat, lng)
  on public.listings to authenticated;

create function public.edit_listing(
  p_id uuid, p_expected timestamptz, p_fields jsonb, p_images text[]
) returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  current_listing public.listings%rowtype;
begin
  if uid is null or coalesce(public.my_role(), '') not in ('farmer','admin') then
    raise exception 'FORBIDDEN';
  end if;
  select * into current_listing from public.listings
    where id = p_id and farmer_id = uid and status in ('active','hidden') for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if current_listing.updated_at is distinct from p_expected then raise exception 'STALE_LISTING'; end if;
  if p_images is null or cardinality(p_images) > 6 or exists (
    select from unnest(p_images) path where path is null
      or path !~* ('^' || uid::text || '/[a-z0-9_-]+[.](jpe?g|png|webp)$')
  ) then raise exception 'INVALID_IMAGES'; end if;
  if coalesce(p_fields->>'status','') not in ('active','hidden')
     or (p_fields->>'stock')::int not between 0 and 10000000
     or (p_fields->>'price')::numeric not between 1 and 1000000000 then
    raise exception 'INVALID_LISTING';
  end if;
  update public.listings set
    title = p_fields->>'title', category_id = (p_fields->>'category_id')::uuid,
    description = p_fields->>'description', price = (p_fields->>'price')::numeric,
    unit = p_fields->>'unit', stock = (p_fields->>'stock')::int,
    region = p_fields->>'region', status = p_fields->>'status', image_url = p_images[1]
  where id = p_id;
  delete from public.listing_images where listing_id = p_id;
  insert into public.listing_images(listing_id,path,position)
    select p_id, path, ord - 1 from unnest(p_images) with ordinality as paths(path,ord);
end;
$$;
revoke all on function public.edit_listing(uuid,timestamptz,jsonb,text[]) from public, anon;
grant execute on function public.edit_listing(uuid,timestamptz,jsonb,text[]) to authenticated;

-- Refuse new orders for an account being anonymized. The order insert
-- happens before place_order locks inventory.
create function public.check_order_buyer() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.users where id = new.buyer_id and not is_locked
    and deleted_at is null for share;
  if not found then raise exception 'ACCOUNT_LOCKED'; end if;
  return new;
end;
$$;
create trigger check_order_buyer before insert on public.orders
for each row execute function public.check_order_buyer();

-- Restrict existing permissions, including sessions created before a lock.
create policy active_orders on public.orders as restrictive for select to authenticated
  using ((select public.my_role()) is not null);
create policy active_items on public.order_items as restrictive for select to authenticated
  using ((select public.my_role()) is not null);
create policy active_addresses on public.addresses as restrictive for all to authenticated
  using ((select public.my_role()) is not null) with check ((select public.my_role()) is not null);
create policy active_reports on public.reports as restrictive for all to authenticated
  using ((select public.my_role()) is not null) with check ((select public.my_role()) is not null);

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

-- Keep independent moderation blocks in place when lifting an account lock.
alter table public.listings add column blocked_by_account boolean not null default false;
create or replace function public.admin_set_user_locked(p_user uuid, p_locked boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  if p_user = auth.uid() then raise exception 'CANNOT_LOCK_SELF'; end if;
  update public.users set is_locked = p_locked where id = p_user and role <> 'admin' and deleted_at is null;
  if not found then raise exception 'NOT_FOUND'; end if;
  if p_locked then
    update public.listings set status = 'blocked', blocked_by_account = true where farmer_id = p_user and status = 'active';
  else
    update public.listings set status = 'active', blocked_by_account = false
      where farmer_id = p_user and status = 'blocked' and blocked_by_account;
  end if;
end;
$$;
