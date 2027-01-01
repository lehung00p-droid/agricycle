# Quy trình nghiệp vụ B2B — AgriCycle (Phase 3)

> Cập nhật: **2027-01-01** · Schema: Migration #24 (`20270103000100_phase3_b2b_marketplace.sql`).

- **RFQ & phân bổ nhiều nguồn:** Doanh nghiệp tạo nhu cầu, gửi RFQ tới nhiều nhà cung cấp (ví dụ `600 kg` + `400 kg` = `1.000 kg`), báo giá có `valid_until`, từ chối báo giá hết hạn (`RFQ_EXPIRED`), chuyển thẳng sang `orders` + `order_items` + `cod_settlements` (chuẩn Phase 2).
- **Kế hoạch thu mua (`procurement_plans`):** Chu kỳ `monthly` / `quarterly`, ngưỡng duyệt ngân sách mặc định `50.000.000 đ`; vượt ngưỡng bắt buộc `owner` hoặc `admin` duyệt (`BUDGET_APPROVAL_REQUIRED`). Sau khi duyệt sẽ khóa chỉnh sửa (`PLAN_LOCKED`).
- **Hợp đồng & lịch giao (`supply_contracts`, `contract_deliveries`):** Có `version`, giá trị tổng tự động tính (`generated column`), lịch giao theo đợt — **không** tự tạo đơn hàng khi thiếu xác nhận con người.
- **Xuất báo cáo an toàn (`GET /api/b2b/export?org=<uuid>`):** Kiểm tra thành viên tổ chức đang hoạt động, `X-Content-Type-Options: nosniff`, chống CSV formula injection (`=1+1` → `'=1+1`).
