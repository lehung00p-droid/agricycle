-- AgriCycle: trigger tạo hồ sơ + RLS cho public.users
-- Chạy trong Supabase Dashboard > SQL Editor.
-- Cột bảng users: id (uuid), role, full_name, phone, created_at.
-- Lưu ý: giả định cột role là text. Nếu role là enum, đổi (…)::text thành ép kiểu enum tương ứng.

-- 1. Hàm + trigger: tự tạo dòng trong public.users khi có user mới ở auth.users
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.users (id, role, full_name, phone)
  values (
    new.id,
    case
      when new.raw_user_meta_data->>'role' in ('farmer', 'buyer')
        then new.raw_user_meta_data->>'role'
      else 'farmer'
    end,
    nullif(trim(new.raw_user_meta_data->>'full_name'), ''),
    nullif(trim(new.raw_user_meta_data->>'phone'), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 2. RLS: người dùng đăng nhập chỉ xem/sửa hồ sơ của chính mình
alter table public.users enable row level security;

drop policy if exists "users_select_own" on public.users;
create policy "users_select_own"
  on public.users for select
  to authenticated
  using (id = (select auth.uid()));

drop policy if exists "users_update_own" on public.users;
create policy "users_update_own"
  on public.users for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Không tạo policy insert: trigger (security definer) đã tự chèn dữ liệu.

-- 3. Chặn người dùng tự đổi role qua update (service_role / SQL Editor vẫn đổi được)
create or replace function public.prevent_role_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.role is distinct from old.role
     and coalesce(auth.role(), '') = 'authenticated' then
    raise exception 'Không được phép thay đổi role';
  end if;
  return new;
end;
$$;

drop trigger if exists users_prevent_role_change on public.users;
create trigger users_prevent_role_change
  before update on public.users
  for each row execute function public.prevent_role_change();
