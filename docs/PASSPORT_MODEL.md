# Mô hình Hộ chiếu Nguyên liệu Số QR (Phase 6)

- Bảng: `public.material_batches` (thêm `remaining_kg`, `qr_revoked_at`, `qr_revoked_reason`, `qr_revoked_by`), `public.batch_lineage_links` (`split | merge`), `public.batch_custody_events` (bất biến, chuỗi băm SHA-256).
- **Bảo toàn khối lượng:** `split_material_batch` chặn tách vượt `remaining_kg` (`MASS_CONSERVATION_VIOLATION`); `merge_material_batches` cộng tổng chính xác từ nguồn hoạt động và đưa nguồn gốc về `remaining_kg = 0`.
- **Thu hồi QR:** `revoke_material_batch_qr` đánh dấu thu hồi mà không xóa lịch sử; `get_material_passport` trả `qr_revoked: true` kèm lý do và chặn tách/gộp tiếp (`BATCH_REVOKED`).
- **Quyền riêng tư QR công khai:** Không trả tên thật/SĐT/địa chỉ riêng tư; chỉ trả thông tin lô, `remaining_kg`, `chain_valid`, `qr_revoked`.
