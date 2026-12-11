-- AgriCycle · Migration 4 · Tọa độ khu vực của tin đăng (tùy chọn, idempotent).
-- Ứng dụng vẫn chạy khi chưa có hai cột này: vị trí được ước lượng theo tên khu vực.

alter table public.listings
  add column if not exists lat double precision,
  add column if not exists lng double precision;

alter table public.listings drop constraint if exists listings_lat_lng_check;
alter table public.listings add constraint listings_lat_lng_check check (
  (lat is null and lng is null)
  or (lat is not null and lng is not null and lat between -90 and 90 and lng between -180 and 180)
);
