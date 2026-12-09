# Quyết định thiết kế (ADR rút gọn)

| # | Quyết định | Lý do |
|---|---|---|
| 1 | Ghi vào `orders`, `order_items`, `carbon_ledger`, `reviews` chỉ qua RPC `security definer`; bỏ INSERT/UPDATE/DELETE của `authenticated` ở mức GRANT và không có policy ghi. | Client không thể tự đặt giá, tổng tiền, farmer_id, hệ số carbon. |
| 2 | Quyền sửa bảng `users` bằng GRANT theo cột (`full_name, phone, avatar_url, hide_on_leaderboard`), bỏ trigger `prevent_role_change` cũ. | Đơn giản, kiểm chứng được; `role`, `is_locked` chỉ đổi bằng SQL/RPC admin. |
| 3 | Vai trò mặc định khi thiếu metadata là `buyer` (trước đây `farmer`); metadata `admin` bị bỏ qua. | Yêu cầu mục A; chống tự nâng quyền. |
| 4 | Số lượng và tồn kho là số nguyên. Đơn vị cho phép: kg, tấn, bó, trái, bao, thùng. | Đơn giản hóa giỏ hàng và kiểm tồn kho. |
| 5 | Tìm kiếm không dấu: cột sinh `search_text` (qua `f_unaccent` bất biến) + chỉ mục GIN `pg_trgm`; ứng dụng bỏ dấu từ khóa trước khi so khớp. | `unaccent` mặc định không immutable nên không đưa vào chỉ mục trực tiếp. |
| 6 | Trạng thái nằm ở `order_items`; `orders.status` suy ra bằng trigger: tất cả hủy → cancelled; còn lại đều xong (hoàn thành/hủy, ≥1 hoàn thành) → completed; có shipping/completed → shipping; có confirmed → confirmed; còn lại pending. | Mỗi farmer xử lý item của mình độc lập. |
| 7 | Ma trận chuyển trạng thái hợp lệ nằm ở trigger BEFORE UPDATE; kiểm tra người thực hiện ở RPC `update_order_item_status`. Buyer được xác nhận "đã nhận" (shipping→completed) và hủy khi `pending`; chỉ admin hủy được mục đã hoàn thành (đảo carbon). | Tách "bước hợp lệ" khỏi "ai được làm". |
| 8 | Carbon chỉ ghi khi item `completed` (trigger), mỗi item = 1 dòng buyer + 1 dòng seller; đảo bút toán bằng dòng `kind='reverse'` âm. Tác động nền tảng chỉ cộng dòng seller để tránh đếm đôi. | Theo mục H. |
| 9 | Chống gian lận: loại buyer=farmer; giới hạn số đơn/ngày (giờ VN) giữa cùng cặp (`settings: fraud.max_orders_per_pair_per_day`, mặc định 3). Chưa có dữ liệu thiết bị/địa chỉ nên chưa loại theo thiết bị. | Chỉ dùng dữ liệu đang có. |
| 10 | Bảng xếp hạng là hàm SQL `get_leaderboard(period, party, limit, now)` tổng hợp trực tiếp từ `carbon_ledger` (có chỉ mục theo `created_at`, `user_id`); chưa cần materialized view ở quy mô hiện tại. Mốc kỳ tính bằng `period_start` theo `Asia/Ho_Chi_Minh`, tuần bắt đầu thứ Hai. | Đơn giản, đúng, dễ kiểm thử biên. |
| 11 | Thanh toán online đặt đơn ở trạng thái `unpaid`; người bán chỉ xác nhận được khi `payment_status='paid'` (webhook gọi `mark_order_paid` bằng service_role). COD mặc định. | Không giao hàng khi chưa nhận tiền. |
| 12 | Phí vận chuyển: một khoản cố định mỗi đơn (`shipping.flat_fee`), miễn phí nếu tạm tính ≥ `shipping.free_over`; nhận tại chỗ = 0. | Yêu cầu "đơn giản, cấu hình được". |
| 13 | Test SQL chạy bằng PGlite (không có Docker/Supabase CLI). Không thể kiểm thử tranh chấp đồng thời thật; `place_order` dùng `SELECT … FOR UPDATE` theo thứ tự id, test kiểm tra tuần tự. | Giới hạn môi trường; xem docs/REVIEW.md. |
