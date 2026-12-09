-- AgriCycle · Migration 1 · Bảng nghiệp vụ: listings, orders, carbon, thông báo…
-- Dùng create table if not exists + add column if not exists để chạy được trên DB đã có sẵn bảng cũ.

-- ---------------------------------------------------------------------------
-- listings
-- ---------------------------------------------------------------------------
create table if not exists public.listings (
  id uuid primary key default gen_random_uuid(),
  farmer_id uuid not null references public.users (id),
  title text not null,
  description text,
  price numeric(12, 0) not null,
  unit text not null default 'kg',
  image_url text,
  created_at timestamptz not null default now()
);

alter table public.listings
  add column if not exists category_id uuid references public.categories (id),
  add column if not exists stock integer not null default 0,
  add column if not exists region text,
  add column if not exists status text not null default 'active',
  add column if not exists updated_at timestamptz not null default now(),
  add column if not exists deleted_at timestamptz;

alter table public.listings drop constraint if exists listings_status_check;
alter table public.listings add constraint listings_status_check
  check (status in ('active', 'hidden', 'blocked', 'deleted'));
alter table public.listings drop constraint if exists listings_price_check;
alter table public.listings add constraint listings_price_check check (price > 0);
alter table public.listings drop constraint if exists listings_stock_check;
alter table public.listings add constraint listings_stock_check check (stock >= 0);
alter table public.listings drop constraint if exists listings_unit_check;
alter table public.listings add constraint listings_unit_check
  check (unit in ('kg', 'tấn', 'bó', 'trái', 'bao', 'thùng'));
alter table public.listings drop constraint if exists listings_title_len_check;
alter table public.listings add constraint listings_title_len_check
  check (char_length(title) between 3 and 150);

-- Cột tìm kiếm không dấu (đã chuẩn hóa chữ thường)
alter table public.listings
  add column if not exists search_text text
  generated always as (
    lower(public.f_unaccent(coalesce(title, '') || ' ' || coalesce(description, '') || ' ' || coalesce(region, '')))
  ) stored;

create index if not exists listings_search_trgm_idx on public.listings using gin (search_text gin_trgm_ops);
create index if not exists listings_status_created_idx on public.listings (status, created_at desc);
create index if not exists listings_status_price_idx on public.listings (status, price);
create index if not exists listings_farmer_idx on public.listings (farmer_id, status);
create index if not exists listings_category_idx on public.listings (category_id);
create index if not exists listings_region_idx on public.listings (region);

drop trigger if exists listings_touch on public.listings;
create trigger listings_touch before update on public.listings
  for each row execute function public.touch_updated_at();

-- Xóa mềm: ghi deleted_at
create or replace function public.listings_set_deleted_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'deleted' and old.status <> 'deleted' then
    new.deleted_at = now();
  end if;
  return new;
end;
$$;

drop trigger if exists listings_deleted_at on public.listings;
create trigger listings_deleted_at before update on public.listings
  for each row execute function public.listings_set_deleted_at();

create table if not exists public.listing_images (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  path text not null, -- đường dẫn trong bucket listings: {user_id}/{uuid}.{ext}
  position int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists listing_images_listing_idx on public.listing_images (listing_id, position);

-- ---------------------------------------------------------------------------
-- addresses
-- ---------------------------------------------------------------------------
create table if not exists public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  full_name text not null,
  phone text not null,
  address_line text not null,
  province text,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists addresses_user_idx on public.addresses (user_id);
create unique index if not exists addresses_one_default_idx on public.addresses (user_id) where is_default;

-- ---------------------------------------------------------------------------
-- orders / order_items / order_status_history
-- ---------------------------------------------------------------------------
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references public.users (id),
  status text not null default 'pending',
  total_amount numeric(14, 0) not null default 0,
  full_name text,
  phone text,
  address text,
  note text,
  created_at timestamptz not null default now()
);

alter table public.orders
  add column if not exists subtotal numeric(14, 0) not null default 0,
  add column if not exists shipping_fee numeric(14, 0) not null default 0,
  add column if not exists payment_method text not null default 'cod',
  add column if not exists payment_status text not null default 'unpaid',
  add column if not exists payment_ref text,
  add column if not exists delivery_method text not null default 'ship',
  add column if not exists updated_at timestamptz not null default now();

alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check
  check (status in ('pending', 'confirmed', 'shipping', 'completed', 'cancelled'));
alter table public.orders drop constraint if exists orders_payment_method_check;
alter table public.orders add constraint orders_payment_method_check
  check (payment_method in ('cod', 'payos', 'vnpay', 'mock'));
alter table public.orders drop constraint if exists orders_payment_status_check;
alter table public.orders add constraint orders_payment_status_check
  check (payment_status in ('unpaid', 'paid', 'failed', 'refunded'));
alter table public.orders drop constraint if exists orders_delivery_method_check;
alter table public.orders add constraint orders_delivery_method_check
  check (delivery_method in ('ship', 'pickup'));

create index if not exists orders_buyer_idx on public.orders (buyer_id, created_at desc);
create index if not exists orders_status_idx on public.orders (status, created_at desc);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  listing_id uuid references public.listings (id) on delete set null,
  farmer_id uuid not null references public.users (id),
  title text not null,
  price numeric(12, 0) not null,
  unit text,
  image_url text,
  quantity integer not null,
  created_at timestamptz not null default now()
);

alter table public.order_items
  add column if not exists status text not null default 'pending',
  add column if not exists co2e_kg numeric(14, 4) not null default 0,
  add column if not exists carbon_counted boolean not null default true,
  add column if not exists completed_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();

alter table public.order_items drop constraint if exists order_items_status_check;
alter table public.order_items add constraint order_items_status_check
  check (status in ('pending', 'confirmed', 'shipping', 'completed', 'cancelled'));
alter table public.order_items drop constraint if exists order_items_quantity_check;
alter table public.order_items add constraint order_items_quantity_check check (quantity > 0);
alter table public.order_items drop constraint if exists order_items_price_check;
alter table public.order_items add constraint order_items_price_check check (price >= 0);

create index if not exists order_items_order_idx on public.order_items (order_id);
create index if not exists order_items_farmer_idx on public.order_items (farmer_id, status, created_at desc);
create index if not exists order_items_listing_idx on public.order_items (listing_id);

create table if not exists public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid not null references public.order_items (id) on delete cascade,
  from_status text,
  to_status text not null,
  changed_by uuid,
  reason text,
  created_at timestamptz not null default now()
);
create index if not exists order_history_item_idx on public.order_status_history (order_item_id, created_at);

-- ---------------------------------------------------------------------------
-- carbon_ledger: sổ cái ước tính giảm phát thải (có dấu). Chỉ ghi qua trigger.
-- ---------------------------------------------------------------------------
create table if not exists public.carbon_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id),
  order_item_id uuid not null references public.order_items (id) on delete cascade,
  party text not null check (party in ('buyer', 'seller')),
  kind text not null default 'earn' check (kind in ('earn', 'reverse')),
  co2e_kg numeric(14, 4) not null,
  created_at timestamptz not null default now()
);
create unique index if not exists carbon_ledger_unique_idx on public.carbon_ledger (order_item_id, party, kind);
create index if not exists carbon_ledger_created_idx on public.carbon_ledger (created_at);
create index if not exists carbon_ledger_user_idx on public.carbon_ledger (user_id, party, created_at);
create index if not exists carbon_ledger_party_created_idx on public.carbon_ledger (party, created_at) include (user_id, co2e_kg);

-- ---------------------------------------------------------------------------
-- notifications, reviews, reports
-- ---------------------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  type text not null,
  title text not null,
  body text,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);
create index if not exists notifications_unread_idx on public.notifications (user_id) where read_at is null;

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid not null unique references public.order_items (id) on delete cascade,
  listing_id uuid references public.listings (id) on delete set null,
  farmer_id uuid not null references public.users (id),
  buyer_id uuid not null references public.users (id),
  rating smallint not null check (rating between 1 and 5),
  comment text check (comment is null or char_length(comment) <= 1000),
  created_at timestamptz not null default now()
);
create index if not exists reviews_listing_idx on public.reviews (listing_id, created_at desc);
create index if not exists reviews_farmer_idx on public.reviews (farmer_id);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.users (id) on delete cascade,
  listing_id uuid references public.listings (id) on delete cascade,
  reported_user_id uuid references public.users (id) on delete cascade,
  reason text not null check (char_length(reason) between 3 and 100),
  details text check (details is null or char_length(details) <= 2000),
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  created_at timestamptz not null default now(),
  check (listing_id is not null or reported_user_id is not null)
);
create index if not exists reports_status_idx on public.reports (status, created_at desc);
