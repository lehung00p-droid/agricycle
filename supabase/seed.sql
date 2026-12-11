-- AgriCycle · Seed (chạy bằng `supabase db reset` ở môi trường dev). Idempotent.
-- Hệ số CO2e dưới đây là GIÁ TRỊ THAM KHẢO/VÍ DỤ, cần chuyên gia xác nhận (xem docs/CARBON_METHODOLOGY.md).

insert into public.categories (slug, name, description, co2e_factor_kg_per_kg, weight_per_unit_kg, sort_order) values
  ('rom-ra',       'Rơm rạ',            'Rơm, rạ sau thu hoạch lúa',            0.2000, '{"kg":1,"tấn":1000,"bó":8,"bao":25}', 1),
  ('tran',         'Trấu',              'Vỏ trấu từ xay xát gạo',               0.3000, '{"kg":1,"tấn":1000,"bao":20}',        2),
  ('ba-ca-phe',    'Bã cà phê',         'Bã cà phê sau pha chế',                0.2500, '{"kg":1,"tấn":1000,"bao":15}',        3),
  ('vo-ca-phe',    'Vỏ cà phê',         'Vỏ quả, vỏ trấu, vỏ lụa từ sơ chế cà phê', 0.2000, '{"kg":1,"tấn":1000,"bao":20}',  3),
  ('vo-trai-cay',  'Vỏ trái cây',       'Vỏ dứa, chuối, cam, bưởi…',            0.1500, '{"kg":1,"tấn":1000,"thùng":10}',      4),
  ('phan-chuong',  'Phân chuồng',       'Phân bò, heo, gà đã ủ',                0.4000, '{"kg":1,"tấn":1000,"bao":30}',        5),
  ('vo-dua',       'Xơ dừa / gáo dừa',  'Xơ dừa, mụn dừa, gáo dừa',             0.2200, '{"kg":1,"tấn":1000,"bao":20,"trái":0.5}', 6),
  ('thai-mia',     'Bã mía',            'Bã mía sau ép',                        0.1800, '{"kg":1,"tấn":1000,"bó":10}',         7)
on conflict (slug) do nothing;

-- Người dùng demo (mật khẩu: Demo@12345). Chỉ dùng cho dev/local.
do $$
declare
  v_pwd text;
begin
  begin
    v_pwd := extensions.crypt('Demo@12345', extensions.gen_salt('bf'));
  exception when others then
    begin
      v_pwd := crypt('Demo@12345', gen_salt('bf'));
    exception when others then
      raise notice 'Không có pgcrypto: bỏ qua dữ liệu demo';
      return;
    end;
  end;

  insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values
    ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
     'nongdan1@demo.agricycle.test', v_pwd, now(), '{"provider":"email","providers":["email"]}',
     '{"full_name":"Nguyễn Văn Nông","phone":"0901000001","role":"farmer","consent":"true"}', now(), now()),
    ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
     'nongdan2@demo.agricycle.test', v_pwd, now(), '{"provider":"email","providers":["email"]}',
     '{"full_name":"Trần Thị Mùa","phone":"0901000002","role":"farmer","consent":"true"}', now(), now()),
    ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
     'nguoimua1@demo.agricycle.test', v_pwd, now(), '{"provider":"email","providers":["email"]}',
     '{"full_name":"Lê Văn Mua","phone":"0902000001","role":"buyer","consent":"true"}', now(), now()),
    ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
     'admin@demo.agricycle.test', v_pwd, now(), '{"provider":"email","providers":["email"]}',
     '{"full_name":"Quản Trị Viên","phone":"0903000001","role":"buyer","consent":"true"}', now(), now())
  on conflict (id) do nothing;

  update public.users set role = 'admin' where id = '00000000-0000-0000-0000-0000000000c1';

  insert into public.listings (id, farmer_id, category_id, title, description, price, unit, stock, region, status)
  select v.id::uuid, v.farmer::uuid, c.id, v.title, v.descr, v.price, v.unit, v.stock, v.region, 'active'
  from (values
    ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'rom-ra',      'Rơm khô ép bó',       'Rơm khô sạch, ép bó, dùng ủ nấm và lót chuồng.', 30000, 'bó',  200, 'Đồng bằng sông Cửu Long'),
    ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a1', 'tran',        'Trấu xay xát',        'Trấu khô, đóng bao 20kg, dùng làm chất độn, đốt lò.', 4000, 'kg', 5000, 'Đồng bằng sông Cửu Long'),
    ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000a2', 'ba-ca-phe',   'Bã cà phê ủ phân',    'Bã cà phê sau rang xay, phù hợp ủ phân hữu cơ.', 3000, 'kg', 1200, 'Tây Nguyên'),
    ('10000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000000a2', 'phan-chuong', 'Phân bò đã ủ hoai',   'Phân bò ủ hoai mục 3 tháng, đóng bao 30kg.', 120000, 'bao', 80, 'Tây Nguyên'),
    ('10000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-0000000000a1', 'vo-trai-cay', 'Vỏ dứa tươi',        'Vỏ dứa sau chế biến, dùng làm thức ăn chăn nuôi/ủ men.', 2500, 'kg', 800, 'Đồng Nai')
  ) as v(id, farmer, slug, title, descr, price, unit, stock, region)
  join public.categories c on c.slug = v.slug
  on conflict (id) do nothing;
end $$;
