# Đối soát thanh toán COD & Online — AgriCycle (Phase 2)

> Cập nhật: **2027-01-01** · Chế độ hiện tại trên Staging & Production: **`PAYMENT_PROVIDER=none` (COD-only)**.

## 1. Đối soát COD (`public.cod_settlements`)

- Mỗi dòng `order_items` của đơn COD được khởi tạo 1 bản ghi `cod_settlements` trong `place_order()` (đã backfill cho đơn COD lịch sử chưa hủy).
- Công thức tự động (generated column): **`discrepancy_amount = collected_amount - refunded_amount - expected_amount`**.
- Luồng xử lý:
  1. Người bán ghi nhận tiền thực thu qua `record_cod_collection(item_id, amount, receipt_ref)`.
  2. Nếu `discrepancy_amount = 0` → `status = 'collected'`. Khi mọi dòng chưa hủy của đơn đều `collected`/`settled`, đơn chuyển `payment_status = 'paid'`.
  3. Nếu lệch tiền → `status = 'discrepancy'`; hiển thị tại `/admin/reconciliation?tab=cod`.
  4. Chỉ **admin** điều chỉnh qua `admin_adjust_cod_settlement()` (bắt buộc ghi chú lý do, lưu `admin_audit_logs`).

## 2. Thanh toán Online & Bảo vệ Webhook (PayOS — đang hoãn)

- Bất biến từ Program 1C vẫn giữ nguyên: `payment_intents`, `webhook_inbox`, `reconciliation_cases`, `allocation_decisions` (duyệt 2 người), `assert_fulfillment()` chặn `confirmed`/`shipping`/`completed` khi `reconciliation_hold = true`.
- **Chưa bật** PayOS/VNPay/mock trên Production (`PAYMENT_PROVIDER=none`). Chỉ kích hoạt sau khi chủ dự án cấp Sandbox credentials và kiểm thử webhook thực tế.
