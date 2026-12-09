# Phương pháp tính CO₂e

> **Cảnh báo:** các hệ số trong `supabase/seed.sql` là **giá trị tham khảo ban đầu, chưa được chuyên gia môi trường xác nhận**. Chỉ dùng để khuyến khích hành vi xanh; **không** phải chứng nhận hay tín chỉ carbon. Cần đối chiếu nguồn (IPCC, nghiên cứu phụ phẩm Việt Nam) trước khi công bố con số ra bên ngoài.

## Công thức

`CO₂e (kg) = số lượng × quy đổi đơn vị → kg × hệ số danh mục (kg CO₂e / kg)`

- Hệ số: `categories.co2e_factor_kg_per_kg`; quy đổi: `categories.weight_per_unit_kg` (jsonb, ví dụ `{"kg":1,"tấn":1000,"bó":8}`). Admin chỉnh trong `/admin/categories`.
- Giá trị được **chốt vào `order_items.co2e_kg` lúc đặt hàng** nên đổi hệ số sau đó không làm sai lịch sử.
- Chỉ ghi sổ khi mục đơn `completed`. Hủy sau khi hoàn thành (admin) → ghi dòng `reverse` âm.

## Ai được tính

Người mua và người bán cùng nhận lượng CO₂e của giao dịch (hai dòng `party = buyer/seller`). Tác động nền tảng (`get_platform_impact`) chỉ cộng phía người bán để không đếm đôi.

## Chống gian lận

- Người mua = người bán: không tính.
- Giới hạn số đơn tính điểm mỗi cặp mua–bán mỗi ngày (`settings: fraud.max_orders_per_pair_per_day`, mặc định 3). Vượt giới hạn: đơn vẫn hoàn thành nhưng `carbon_counted = false`.
- Chưa có chống gian lận theo thiết bị/địa chỉ (không có dữ liệu) – xem DECISIONS #9.

## Bảng xếp hạng

Kỳ: ngày/tuần/tháng/mọi thời điểm theo múi giờ `Asia/Ho_Chi_Minh`, tuần bắt đầu thứ Hai. Người dùng có thể ẩn danh (`hide_on_leaderboard`).
