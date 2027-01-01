# Kế hoạch Rollback & Khôi phục Dữ liệu (Phase 8)

## 1. Mục tiêu RPO / RTO
- **RPO mục tiêu:** ≤ 24 giờ (bản sao tự động hàng ngày khi nâng gói hoặc xuất dump định kỳ).
- **RTO mục tiêu:** ≤ 30 phút cho rollback ứng dụng trên Vercel; ≤ 2 giờ cho khôi phục schema + kiểm tra invariants.

## 2. Rollback ứng dụng (Vercel)
1. Vào Vercel Project `agricycle-vn` → Deployments → chọn deployment `READY` ổn định trước đó (`dpl_9sBRmBFVHPUjGKsZoAe9nQoGdJfg` hoặc trước nữa).
2. Chọn **Instant Rollback** → kiểm tra `GET /healthz` (`200`, `db: up`).

## 3. Chiến lược DB (không phá hủy)
- Toàn bộ 27 migration từ Phase 0 → Phase 6 đều là **cộng thêm (additive)** và tương thích ngược.
- **Không** chạy `DROP TABLE` / `DELETE` trực tiếp trên Production khi rollback. Sử dụng **forward-fix migration** mới.
- Diễn tập restore sạch 27 migration + kiểm tra invariants (`73/73` RLS, `stock >= 0`, `current_stock_kg >= 0`) được tự động hóa trong `tests/sql/phase8-restore-integrity.test.ts`.
