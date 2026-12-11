-- AgriCycle · Sửa dữ liệu demo cà phê trên database đã seed (chạy trong Supabase SQL Editor). Idempotent.
-- 1) Thêm danh mục "Vỏ cà phê" (hệ số 0,20, khác "Bã cà phê" 0,25; cả hai là giá trị THAM KHẢO).
-- 2) Chuyển tin "Vỏ cà phê khô" sang danh mục mới, đổi ảnh.
-- 3) Đổi ảnh tin "bã cà phê" (đăng tay từ tài khoản farmer1) sang ảnh bã cà phê đã pha.

do $$
declare
  v_cat uuid;
  v_husk constant uuid := 'de100000-0000-4000-8000-000000000004';
  v_user constant uuid := '3e6f9497-63cb-4ebb-ad24-fa3a234889fa';
  v_husk_img constant text := 'https://images.unsplash.com/photo-1780659915705-2bea69781020?auto=format&fit=crop&w=800&q=70';
  v_grounds_img constant text := 'https://images.unsplash.com/photo-1599837210403-1a17b48bfee2?auto=format&fit=crop&w=800&q=70';
begin
  insert into public.categories (slug, name, description, co2e_factor_kg_per_kg, weight_per_unit_kg, sort_order)
  values ('vo-ca-phe', 'Vỏ cà phê', 'Vỏ quả, vỏ trấu, vỏ lụa từ sơ chế cà phê', 0.2000, '{"kg":1,"tấn":1000,"bao":20}', 3)
  on conflict (slug) do nothing;
  select id into v_cat from public.categories where slug = 'vo-ca-phe';

  update public.listings set
    category_id = v_cat,
    description = 'Vỏ cà phê (vỏ trấu, vỏ lụa) phơi khô sau sơ chế, dùng ủ phân, lót chuồng hoặc làm chất đốt.',
    image_url = v_husk_img
  where id = v_husk;

  -- Các dòng đơn demo chưa hoàn thành của tin này tính lại CO2e theo hệ số mới.
  update public.order_items i set
    co2e_kg = round(i.quantity * coalesce(public.unit_weight_kg(v_cat, i.unit), 0) * c.co2e_factor_kg_per_kg, 4),
    image_url = v_husk_img
  from public.categories c
  where c.id = v_cat and i.listing_id = v_husk and i.status <> 'completed' and i.id::text like 'de300000-%';

  -- Tin đăng tay: ảnh cũ nằm trong listing_images (tệp trong Storage vẫn giữ nguyên).
  if exists (select 1 from public.listings where id = v_user) then
    delete from public.listing_images where listing_id = v_user;
    update public.listings set image_url = v_grounds_img where id = v_user;
  end if;
end $$;

select l.title, c.name as category, c.co2e_factor_kg_per_kg as co2e_factor, l.image_url
from public.listings l
join public.categories c on c.id = l.category_id
where c.slug in ('ba-ca-phe', 'vo-ca-phe')
order by c.slug, l.title;
