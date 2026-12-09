-- AgriCycle · Migration 0 · Lõi: extension, users, helper, categories, settings
-- Gộp từ supabase/setup.sql cũ. Idempotent: chạy lại nhiều lần không lỗi.

create schema if not exists extensions;
create extension if not exists unaccent with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------------
-- 1. users (hồ sơ công khai trong schema public, 1-1 với auth.users)
-- ---------------------------------------------------------------------------
create table if not exists public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'buyer',
  full_name text,
  phone text,
  created_at timestamptz not null default now()
);

alter table public.users
  add column if not exists avatar_url text,
  add column if not exists is_locked boolean not null default false,
  add column if not exists hide_on_leaderboard boolean not null default false,
  add column if not exists deleted_at timestamptz,
  add column if not exists consent_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();

alter table public.users drop constraint if exists users_role_check;
alter table public.users
  add constraint users_role_check check (role in ('buyer', 'farmer', 'admin'));

-- Tự tạo hồ sơ khi có user mới. Vai trò mặc định = buyer; KHÔNG bao giờ nhận 'admin' từ metadata.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.users (id, role, full_name, phone, consent_at)
  values (
    new.id,
    case
      when new.raw_user_meta_data ->> 'role' in ('farmer', 'buyer')
        then new.raw_user_meta_data ->> 'role'
      else 'buyer'
    end,
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'phone'), ''),
    case when new.raw_user_meta_data ->> 'consent' = 'true' then now() else null end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Bỏ trigger cũ chặn đổi role: thay bằng GRANT theo cột (xem migration RLS).
drop trigger if exists users_prevent_role_change on public.users;
drop function if exists public.prevent_role_change();

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists users_touch on public.users;
create trigger users_touch before update on public.users
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 2. Hàm trợ giúp quyền (security definer để tránh đệ quy RLS)
-- ---------------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.users u
    where u.id = auth.uid() and u.role = 'admin' and not u.is_locked
  );
$$;

create or replace function public.my_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select u.role from public.users u
  where u.id = auth.uid() and not u.is_locked and u.deleted_at is null;
$$;

-- unaccent bất biến (dùng cho cột sinh + chỉ mục). Tìm cả trong schema extensions lẫn public.
create or replace function public.f_unaccent(text)
returns text
language sql
immutable
parallel safe
strict
set search_path = extensions, public, pg_temp
as $$
  select unaccent('unaccent', $1);
$$;

-- Hồ sơ công khai (không có SĐT). View chạy với quyền chủ sở hữu có chủ đích.
create or replace view public.public_profiles as
  select
    u.id,
    case when u.deleted_at is null then u.full_name else 'Người dùng đã xóa' end as full_name,
    u.avatar_url,
    u.role
  from public.users u
  where not u.is_locked;

-- ---------------------------------------------------------------------------
-- 3. categories (danh mục + hệ số phát thải)
-- ---------------------------------------------------------------------------
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text,
  -- kg CO2e tránh được trên mỗi kg phụ phẩm (GIÁ TRỊ THAM KHẢO, xem docs/CARBON_METHODOLOGY.md)
  co2e_factor_kg_per_kg numeric(10, 4) not null default 0 check (co2e_factor_kg_per_kg >= 0),
  -- khối lượng (kg) của mỗi đơn vị bán, ví dụ {"kg":1,"tấn":1000,"bó":8}
  weight_per_unit_kg jsonb not null default '{"kg":1,"tấn":1000}'::jsonb,
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists categories_touch on public.categories;
create trigger categories_touch before update on public.categories
  for each row execute function public.touch_updated_at();

-- Khối lượng (kg) một đơn vị của một danh mục; kg=1, tấn=1000 là mặc định; không rõ -> NULL
create or replace function public.unit_weight_kg(p_category uuid, p_unit text)
returns numeric
language sql
stable
set search_path = ''
as $$
  select coalesce(
    (select (c.weight_per_unit_kg ->> p_unit)::numeric from public.categories c where c.id = p_category),
    case p_unit when 'kg' then 1 when 'tấn' then 1000 else null end
  );
$$;

-- ---------------------------------------------------------------------------
-- 4. settings (cấu hình: phí ship, ngưỡng chống gian lận…)
-- ---------------------------------------------------------------------------
create table if not exists public.settings (
  key text primary key,
  value jsonb not null,
  is_public boolean not null default false,
  description text,
  updated_at timestamptz not null default now()
);

insert into public.settings (key, value, is_public, description) values
  ('shipping.flat_fee', '25000'::jsonb, true, 'Phí vận chuyển cố định mỗi đơn (VND)'),
  ('shipping.free_over', '500000'::jsonb, true, 'Miễn phí vận chuyển khi tạm tính từ mức này (VND); 0 = không miễn phí'),
  ('fraud.max_orders_per_pair_per_day', '3'::jsonb, false, 'Số đơn tối đa giữa cùng một cặp người mua–người bán được tính carbon mỗi ngày (giờ VN)'),
  ('leaderboard.timezone', '"Asia/Ho_Chi_Minh"'::jsonb, true, 'Múi giờ tính kỳ bảng xếp hạng')
on conflict (key) do nothing;

-- Đọc cấu hình số (dùng trong hàm)
create or replace function public.setting_numeric(p_key text, p_default numeric)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select (s.value #>> '{}')::numeric from public.settings s where s.key = p_key), p_default);
$$;
