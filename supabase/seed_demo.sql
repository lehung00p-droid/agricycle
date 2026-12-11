-- AgriCycle · Dữ liệu DEMO để quay video (chạy trong Supabase SQL Editor, quyền postgres).
-- Idempotent: chạy lại không nhân đôi dữ liệu. Gỡ bỏ bằng supabase/seed_demo_cleanup.sql.
-- Tạo: 3 nông dân + 2 người mua, 10 tin đăng, 5 đơn (pending, confirmed, shipping, 2 completed),
--      sổ carbon + bảng xếp hạng (qua trigger thật), vài đánh giá.
-- Mật khẩu của mọi tài khoản demo: Demo@12345 (đổi/xóa sau khi quay xong).
-- Yêu cầu: đã chạy migration + seed_production.sql (có danh mục).
-- KHÔNG đụng tới tài khoản admin thật.

do $$
declare
  v_pwd text;
begin
  -- 1) Tài khoản demo --------------------------------------------------------
  begin
    v_pwd := extensions.crypt('Demo@12345', extensions.gen_salt('bf'));
  exception when others then
    v_pwd := crypt('Demo@12345', gen_salt('bf'));
  end;

  insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values
    ('de000000-0000-4000-8000-0000000000f1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
     'farmer1@demo.agricycle.test', v_pwd, now(), '{"provider":"email","providers":["email"]}',
     '{"full_name":"Nguyễn Văn Lúa","phone":"0901000011","role":"farmer","consent":"true"}', now(), now()),
    ('de000000-0000-4000-8000-0000000000f2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
     'farmer2@demo.agricycle.test', v_pwd, now(), '{"provider":"email","providers":["email"]}',
     '{"full_name":"Trần Thị Cà Phê","phone":"0901000012","role":"farmer","consent":"true"}', now(), now()),
    ('de000000-0000-4000-8000-0000000000f3', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
     'farmer3@demo.agricycle.test', v_pwd, now(), '{"provider":"email","providers":["email"]}',
     '{"full_name":"Lê Văn Vườn","phone":"0901000013","role":"farmer","consent":"true"}', now(), now()),
    ('de000000-0000-4000-8000-0000000000b1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
     'buyer1@demo.agricycle.test', v_pwd, now(), '{"provider":"email","providers":["email"]}',
     '{"full_name":"Phạm Minh Mua","phone":"0902000011","role":"buyer","consent":"true"}', now(), now()),
    ('de000000-0000-4000-8000-0000000000b2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
     'buyer2@demo.agricycle.test', v_pwd, now(), '{"provider":"email","providers":["email"]}',
     '{"full_name":"Hoàng Thị Xanh","phone":"0902000012","role":"buyer","consent":"true"}', now(), now())
  on conflict (id) do nothing;

  -- GoTrue bản mới cần các cột token là chuỗi rỗng (không NULL) thì đăng nhập mới ổn.
  begin
    execute $q$
      update auth.users set
        confirmation_token = coalesce(confirmation_token, ''),
        recovery_token = coalesce(recovery_token, ''),
        email_change = coalesce(email_change, ''),
        email_change_token_new = coalesce(email_change_token_new, '')
      where id::text like 'de000000-%'
    $q$;
  exception when undefined_column then
    null;
  end;

  -- Bản ghi identity để đăng nhập email/mật khẩu hoạt động đúng trên Supabase.
  if to_regclass('auth.identities') is not null then
    begin
      insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
      select u.id::text, u.id,
             jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
             'email', now(), now(), now()
      from auth.users u
      where u.id::text like 'de000000-%'
        and not exists (select 1 from auth.identities i where i.user_id = u.id and i.provider = 'email');
    exception when others then
      raise notice 'Bỏ qua auth.identities: %', sqlerrm;
    end;
  end if;

  -- Trigger handle_new_user đã tạo public.users; bổ sung chắc chắn vai trò/hồ sơ.
  update public.users set role = 'farmer' where id::text like 'de000000-%f_' and role <> 'admin';
  update public.users set role = 'buyer'  where id::text like 'de000000-%b_' and role <> 'admin';

  -- Danh mục "Vỏ cà phê" tách riêng khỏi "Bã cà phê" (hệ số CO2e tham khảo khác nhau).
  insert into public.categories (slug, name, description, co2e_factor_kg_per_kg, weight_per_unit_kg, sort_order)
  values ('vo-ca-phe', 'Vỏ cà phê', 'Vỏ quả, vỏ trấu, vỏ lụa từ sơ chế cà phê', 0.2000, '{"kg":1,"tấn":1000,"bao":20}', 3)
  on conflict (slug) do nothing;

  -- 2) 10 tin đăng ------------------------------------------------------------
  insert into public.listings (id, farmer_id, category_id, title, description, price, unit, stock, region, status, image_url)
  select v.id::uuid, v.farmer::uuid, c.id, v.title, v.descr, v.price, v.unit, v.stock, v.region, 'active', v.img
  from (values
    ('de100000-0000-4000-8000-000000000001', 'de000000-0000-4000-8000-0000000000f1', 'rom-ra',
     'Rơm rạ khô ép bó', 'Rơm khô sạch sau vụ Đông Xuân, ép bó chắc, dùng ủ nấm, lót chuồng, phủ gốc cây.',
     35000, 'bó', 300, 'Đồng Tháp', 'https://images.unsplash.com/photo-1756845487848-dbf755a8b198?auto=format&fit=crop&w=800&q=70'),
    ('de100000-0000-4000-8000-000000000002', 'de000000-0000-4000-8000-0000000000f1', 'tran',
     'Trấu xay xát đóng bao', 'Trấu khô, đóng bao 20kg, dùng làm chất độn chuồng, đốt lò, trộn đất trồng.',
     45000, 'bao', 400, 'An Giang', 'https://images.unsplash.com/photo-1561767782-d8e3aa77ef77?auto=format&fit=crop&w=800&q=70'),
    ('de100000-0000-4000-8000-000000000003', 'de000000-0000-4000-8000-0000000000f1', 'rom-ra',
     'Rơm cuộn trồng nấm rơm', 'Rơm cuộn tròn, độ ẩm thấp, phù hợp làm giá thể trồng nấm rơm quy mô hộ gia đình.',
     50000, 'bó', 120, 'Cần Thơ', 'https://images.unsplash.com/photo-1703260057844-bb30f584a595?auto=format&fit=crop&w=800&q=70'),
    ('de100000-0000-4000-8000-000000000004', 'de000000-0000-4000-8000-0000000000f2', 'vo-ca-phe',
     'Vỏ cà phê khô', 'Vỏ cà phê (vỏ trấu, vỏ lụa) phơi khô sau sơ chế, dùng ủ phân, lót chuồng hoặc làm chất đốt.',
     4000, 'kg', 3000, 'Đắk Lắk', 'https://images.unsplash.com/photo-1780659915705-2bea69781020?auto=format&fit=crop&w=800&q=70'),
    ('de100000-0000-4000-8000-000000000005', 'de000000-0000-4000-8000-0000000000f2', 'ba-ca-phe',
     'Bã cà phê ủ phân hữu cơ', 'Bã cà phê sau pha chế, đóng bao 15kg, phù hợp ủ phân hữu cơ và trồng rau.',
     45000, 'bao', 250, 'Lâm Đồng', 'https://images.unsplash.com/photo-1769266018588-3aaff4f2ec06?auto=format&fit=crop&w=800&q=70'),
    ('de100000-0000-4000-8000-000000000006', 'de000000-0000-4000-8000-0000000000f2', 'phan-chuong',
     'Phân bò ủ hoai mục', 'Phân bò ủ hoai 3 tháng, không mùi, đóng bao 30kg. Bón lót cho cây ăn trái và rau màu.',
     90000, 'bao', 150, 'Gia Lai', 'https://images.unsplash.com/photo-1784285142743-71b20648d416?auto=format&fit=crop&w=800&q=70'),
    ('de100000-0000-4000-8000-000000000007', 'de000000-0000-4000-8000-0000000000f3', 'vo-trai-cay',
     'Vỏ sầu riêng tươi', 'Vỏ sầu riêng sau thu hoạch, dùng ủ phân, làm than sinh học. Lấy số lượng lớn theo ngày.',
     1500, 'kg', 4000, 'Tiền Giang', 'https://images.unsplash.com/photo-1562486683-67d4d5886f99?auto=format&fit=crop&w=800&q=70'),
    ('de100000-0000-4000-8000-000000000008', 'de000000-0000-4000-8000-0000000000f3', 'vo-trai-cay',
     'Vỏ dứa sau chế biến', 'Vỏ dứa tươi từ xưởng chế biến, dùng làm thức ăn chăn nuôi hoặc ủ men enzyme.',
     2500, 'kg', 1500, 'Long An', 'https://images.unsplash.com/photo-1763221126752-d5907ba52e06?auto=format&fit=crop&w=800&q=70'),
    ('de100000-0000-4000-8000-000000000009', 'de000000-0000-4000-8000-0000000000f3', 'vo-dua',
     'Xơ dừa ép khối', 'Xơ dừa đã xử lý tanin, ép khối đóng bao 20kg, dùng làm giá thể trồng cây và lan.',
     60000, 'bao', 200, 'Bến Tre', 'https://images.unsplash.com/photo-1553787434-dd9eb4ea4d0b?auto=format&fit=crop&w=800&q=70'),
    ('de100000-0000-4000-8000-00000000000a', 'de000000-0000-4000-8000-0000000000f3', 'thai-mia',
     'Bã mía ép khô', 'Bã mía sau ép, phơi khô, bó 10kg. Dùng làm chất đốt, giá thể nấm, ủ phân.',
     35000, 'bó', 180, 'Hậu Giang', 'https://images.unsplash.com/photo-1728884135317-e7f72f46eadf?auto=format&fit=crop&w=800&q=70')
  ) as v(id, farmer, slug, title, descr, price, unit, stock, region, img)
  join public.categories c on c.slug = v.slug
  on conflict (id) do nothing;

  -- 3) 5 đơn hàng ---------------------------------------------------------------
  -- Chỉ dựng đơn lần đầu (tránh trừ kho và nhân đôi khi chạy lại).
  if not exists (select 1 from public.orders where id::text like 'de200000-%') then
    insert into public.orders (id, buyer_id, status, subtotal, shipping_fee, total_amount, full_name, phone, address, note,
                               payment_method, payment_status, delivery_method, created_at)
    values
      ('de200000-0000-4000-8000-000000000001', 'de000000-0000-4000-8000-0000000000b1', 'pending', 0, 0, 0,
       'Phạm Minh Mua', '0902000011', '15 Nguyễn Huệ, TP. Cần Thơ', 'Giao buổi sáng giúp mình.', 'cod', 'unpaid', 'ship', now() - interval '1 hour'),
      ('de200000-0000-4000-8000-000000000002', 'de000000-0000-4000-8000-0000000000b2', 'pending', 0, 0, 0,
       'Hoàng Thị Xanh', '0902000012', '88 Lê Lợi, TP. Buôn Ma Thuột', null, 'cod', 'unpaid', 'ship', now() - interval '1 day'),
      ('de200000-0000-4000-8000-000000000003', 'de000000-0000-4000-8000-0000000000b1', 'pending', 0, 0, 0,
       'Phạm Minh Mua', '0902000011', '15 Nguyễn Huệ, TP. Cần Thơ', 'Hai nhà vườn, giao cùng đợt nếu được.', 'cod', 'unpaid', 'ship', now() - interval '2 days'),
      ('de200000-0000-4000-8000-000000000004', 'de000000-0000-4000-8000-0000000000b2', 'pending', 0, 0, 0,
       'Hoàng Thị Xanh', '0902000012', '88 Lê Lợi, TP. Buôn Ma Thuột', null, 'cod', 'unpaid', 'ship', now() - interval '5 days'),
      ('de200000-0000-4000-8000-000000000005', 'de000000-0000-4000-8000-0000000000b1', 'pending', 0, 0, 0,
       'Phạm Minh Mua', '0902000011', '15 Nguyễn Huệ, TP. Cần Thơ', null, 'cod', 'unpaid', 'ship', now() - interval '6 days');

    -- Dòng hàng: lấy giá, đơn vị, ảnh, hệ số từ tin đăng thật; CO2e tính như place_order.
    insert into public.order_items (id, order_id, listing_id, farmer_id, title, price, unit, image_url, quantity, co2e_kg, status)
    select v.id::uuid, v.order_id::uuid, l.id, l.farmer_id, l.title, l.price, l.unit, l.image_url, v.qty,
           round(v.qty * coalesce(public.unit_weight_kg(l.category_id, l.unit), 0) * coalesce(c.co2e_factor_kg_per_kg, 0), 4),
           'pending'
    from (values
      ('de300000-0000-4000-8000-000000000001', 'de200000-0000-4000-8000-000000000001', 'de100000-0000-4000-8000-000000000001', 10),
      ('de300000-0000-4000-8000-000000000002', 'de200000-0000-4000-8000-000000000002', 'de100000-0000-4000-8000-000000000004', 500),
      ('de300000-0000-4000-8000-000000000003', 'de200000-0000-4000-8000-000000000003', 'de100000-0000-4000-8000-000000000006', 20),
      ('de300000-0000-4000-8000-000000000004', 'de200000-0000-4000-8000-000000000003', 'de100000-0000-4000-8000-000000000009', 10),
      ('de300000-0000-4000-8000-000000000005', 'de200000-0000-4000-8000-000000000004', 'de100000-0000-4000-8000-000000000002', 15),
      ('de300000-0000-4000-8000-000000000006', 'de200000-0000-4000-8000-000000000004', 'de100000-0000-4000-8000-000000000007', 800),
      ('de300000-0000-4000-8000-000000000007', 'de200000-0000-4000-8000-000000000005', 'de100000-0000-4000-8000-000000000005', 30),
      ('de300000-0000-4000-8000-000000000008', 'de200000-0000-4000-8000-000000000005', 'de100000-0000-4000-8000-000000000008', 400)
    ) as v(id, order_id, listing_id, qty)
    join public.listings l on l.id = v.listing_id::uuid
    join public.categories c on c.id = l.category_id;

    -- Trừ kho như place_order
    update public.listings l set stock = greatest(l.stock - s.q, 0)
    from (select listing_id, sum(quantity) q from public.order_items where order_id::text like 'de200000-%' group by listing_id) s
    where l.id = s.listing_id;

    -- Tiền đơn
    update public.orders o set
      subtotal = t.s, total_amount = t.s + o.shipping_fee
    from (select order_id, sum(price * quantity) s from public.order_items where order_id::text like 'de200000-%' group by order_id) t
    where o.id = t.order_id;

    -- Lịch sử khởi tạo
    insert into public.order_status_history (order_item_id, from_status, to_status, changed_by)
    select i.id, null, 'pending', o.buyer_id
    from public.order_items i join public.orders o on o.id = i.order_id
    where i.order_id::text like 'de200000-%';

    -- Chuyển trạng thái bằng UPDATE để trigger thật ghi lịch sử, thông báo, sổ carbon.
    -- Đơn 2: đã xác nhận
    update public.order_items set status = 'confirmed' where id = 'de300000-0000-4000-8000-000000000002';
    -- Đơn 3: đang giao
    update public.order_items set status = 'confirmed' where id in ('de300000-0000-4000-8000-000000000003','de300000-0000-4000-8000-000000000004');
    update public.order_items set status = 'shipping'  where id in ('de300000-0000-4000-8000-000000000003','de300000-0000-4000-8000-000000000004');
    -- Đơn 4, 5: hoàn thành
    update public.order_items set status = 'confirmed' where order_id::text in ('de200000-0000-4000-8000-000000000004','de200000-0000-4000-8000-000000000005');
    update public.order_items set status = 'shipping'  where order_id::text in ('de200000-0000-4000-8000-000000000004','de200000-0000-4000-8000-000000000005');
    update public.order_items set status = 'completed' where order_id::text in ('de200000-0000-4000-8000-000000000004','de200000-0000-4000-8000-000000000005');

    update public.orders set payment_status = 'paid'
    where id::text in ('de200000-0000-4000-8000-000000000004','de200000-0000-4000-8000-000000000005');

    -- Đánh giá cho các mục đã hoàn thành
    insert into public.reviews (id, order_item_id, listing_id, farmer_id, buyer_id, rating, comment)
    select r.id::uuid, i.id, i.listing_id, i.farmer_id, o.buyer_id, r.rating, r.comment
    from (values
      ('de400000-0000-4000-8000-000000000001', 'de300000-0000-4000-8000-000000000005', 5, 'Trấu khô, sạch, đóng bao chắc chắn. Giao đúng hẹn.'),
      ('de400000-0000-4000-8000-000000000002', 'de300000-0000-4000-8000-000000000006', 4, 'Vỏ sầu riêng tươi, số lượng đủ. Sẽ đặt lại.'),
      ('de400000-0000-4000-8000-000000000003', 'de300000-0000-4000-8000-000000000007', 5, 'Bã cà phê tơi xốp, ủ phân rất tốt.')
    ) as r(id, item_id, rating, comment)
    join public.order_items i on i.id = r.item_id::uuid
    join public.orders o on o.id = i.order_id
    on conflict do nothing;
  end if;
end $$;

-- Kiểm tra nhanh (xem kết quả ở tab Results)
select
  (select count(*) from public.users where id::text like 'de000000-%')        as demo_users,
  (select count(*) from public.listings where id::text like 'de100000-%')     as demo_listings,
  (select count(*) from public.orders where id::text like 'de200000-%')       as demo_orders,
  (select string_agg(status, ',' order by status) from public.orders where id::text like 'de200000-%') as order_statuses,
  (select round(sum(co2e_kg), 2) from public.carbon_ledger where order_item_id::text like 'de300000-%' and party = 'seller') as seller_co2e_kg;
