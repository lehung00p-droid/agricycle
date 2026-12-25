-- Exact pickup coordinates are never part of a public listing response.
-- Legacy lat/lng remain intact but unreadable by API users until provenance is reviewed.
alter table public.listings
  add column area_lat numeric(5,1),
  add column area_lng numeric(5,1),
  add column location_precision text not null default 'unknown',
  add column location_source text not null default 'none',
  add constraint listing_area_check check (
    (area_lat is null and area_lng is null and location_precision='unknown' and location_source='none')
    or (area_lat is not null and area_lng is not null and area_lat between 8 and 23.5
      and area_lng between 102 and 117 and location_precision='area' and location_source='seller')
  );
revoke select,insert on public.listings from public,anon,authenticated;
revoke update(lat,lng,region) on public.listings from public,anon,authenticated;
grant select (id,farmer_id,title,description,price,unit,image_url,created_at,category_id,stock,
  region,status,updated_at,deleted_at,search_text,area_lat,area_lng,location_precision,location_source)
  on public.listings to anon,authenticated;
grant insert (farmer_id,title,description,price,unit,image_url,category_id,stock,region,status)
  on public.listings to authenticated;

create table public.pickup_locations (
  listing_id uuid primary key references public.listings(id) on delete cascade,
  lat double precision not null check(lat between 8 and 23.5),
  lng double precision not null check(lng between 102 and 117),
  source text not null default 'seller' check(source='seller'),
  share_area boolean not null default false,
  recorded_at timestamptz not null default clock_timestamp()
);
alter table public.pickup_locations enable row level security;
revoke all on public.pickup_locations from public,anon,authenticated;
grant select on public.pickup_locations to authenticated;
create policy pickup_owner on public.pickup_locations for select to authenticated using (
  public.my_role() in ('farmer','admin') and exists(
    select from public.listings l where l.id=listing_id and l.farmer_id=auth.uid()
      and l.status in ('active','hidden'))
);

create function public.erase_pickup_on_delete() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  delete from public.pickup_locations where listing_id=new.id;
  new.area_lat=null; new.area_lng=null;
  new.location_precision='unknown'; new.location_source='none';
  new.lat=null; new.lng=null;
  return new;
end;
$$;
create trigger erase_pickup before update of status on public.listings
  for each row when (new.status='deleted') execute function public.erase_pickup_on_delete();

-- A revision and a private point are committed under the same owner & listing lock.
create or replace function public.edit_listing(
  p_id uuid, p_expected timestamptz, p_fields jsonb, p_images text[]
) returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  current_listing public.listings%rowtype;
  x double precision := (p_fields->>'lat')::double precision;
  y double precision := (p_fields->>'lng')::double precision;
  share boolean := coalesce((p_fields->>'share_area')::boolean,false);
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
  if (x is null)<>(y is null) or (share and x is null)
     or (x is not null and (x not between 8 and 23.5 or y not between 102 and 117))
    then raise exception 'INVALID_PICKUP_LOCATION'; end if;
  if x is not null then
    insert into public.pickup_locations(listing_id,lat,lng,share_area) values(p_id,x,y,share)
    on conflict(listing_id) do update set lat=x,lng=y,share_area=share,recorded_at=clock_timestamp();
  elsif p_fields ? 'lat' and p_fields ? 'lng' then
    delete from public.pickup_locations where listing_id=p_id;
  elsif exists(select from public.pickup_locations where listing_id=p_id) then
    raise exception 'REFRESH_LOCATION_FORM';
  end if;
  update public.listings set
    area_lat=case when share then round(x::numeric,1) end,
    area_lng=case when share then round(y::numeric,1) end,
    location_precision=case when share then 'area' else 'unknown' end,
    location_source=case when share then 'seller' else 'none' end,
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
create function public.create_listing(p_fields jsonb,p_images text[]) returns uuid
language plpgsql security definer set search_path='' as $$
declare uid uuid := auth.uid(); new_id uuid; stamp timestamptz;
begin
  if uid is null or coalesce(public.my_role(),'') not in ('farmer','admin') then raise exception 'FORBIDDEN'; end if;
  insert into public.listings(farmer_id,title,price,status)
    values(uid,p_fields->>'title',(p_fields->>'price')::numeric,'hidden') returning id,updated_at into new_id,stamp;
  perform public.edit_listing(new_id,stamp,p_fields,p_images);
  return new_id;
end;
$$;
revoke all on function public.create_listing(jsonb,text[]) from public,anon;
grant execute on function public.create_listing(jsonb,text[]) to authenticated;
