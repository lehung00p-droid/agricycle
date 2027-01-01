# Sổ tay Xử lý Sự cố (Incident Runbook — Phase 8)

## 1. Phân loại mức độ
- **SEV-1 (P0):** `/healthz` trả `503` kéo dài, mất kết nối DB, rò rỉ dữ liệu hoặc lỗi mất tiền/trừ tồn kho kép.
- **SEV-2 (P1):** Một luồng chính lỗi (`/browse`, `/checkout`, `/login`, `/ai`), tỷ lệ `5xx` tăng đột biến.
- **SEV-3 (P2):** Lỗi hiển thị, chậm cục bộ, fallback provider (OSRM/Gemini).

## 2. Quy trình ứng phó nhanh
1. **Kiểm tra `/healthz`:** ghi nhận mã `x-request-id` và trường `db` (`up` / `error` / `not_configured`).
2. **Xem log có cấu trúc:** log đã qua `redactSensitiveFields` (ẩn secret/PII). Lọc theo `event` (`healthz.categories`, `query.*`, `ai.provider.http_error`).
3. **Kiểm tra trạng thái Supabase & Vercel:** xác minh dự án Supabase không tạm dừng, `get_advisors(security)` `ERROR_COUNT=0`, rollback Vercel deployment gần nhất nếu lỗi do code.
4. **Hậu kiểm:** tạo regression test trước khi đóng sự cố.
