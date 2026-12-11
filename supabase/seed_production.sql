-- AgriCycle · Danh mục ban đầu cho PRODUCTION. An toàn: chỉ chèn danh mục, KHÔNG tạo người dùng/tin demo.
-- Idempotent (chạy lại không trùng). Hệ số CO2e là giá trị THAM KHẢO, cần chuyên gia xác nhận
-- (xem docs/CARBON_METHODOLOGY.md); admin có thể chỉnh ở /admin/categories.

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
