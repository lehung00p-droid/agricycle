# Lộ trình mở rộng quy mô (Scale Roadmap) — AgriCycle

> Tài liệu lập kế hoạch dựa trên số đo thực tế từ **Phase 8** (`docs/PERFORMANCE_REPORT.md`) và các cổng an toàn **Phase 0 → Phase 9**.

## 1. SLO & hiệu năng hiện tại (tham chiếu thật Phase 8)
- **Độ trễ TTFB hiện đo (client VN → Vercel `iad1` → Supabase `ap-southeast-1`, 3 vòng):** `/healthz` p50 `1.194 ms`, `/` p50 `2.294 ms`, `/browse` p50 `2.136 ms`, `/logistics` p50 `921 ms`, `/carbon` p50 `1.563 ms`, `/prices` p50 `2.385 ms`.
- **Nút thắt chính:** Chênh lệch vùng địa lý giữa Vercel Functions (`iad1` — Mỹ) và Supabase PostgreSQL (`ap-southeast-1` — Singapore).
- **Hành động tối ưu ưu tiên cao (không đổi kiến trúc):** Chuyển Vercel Function Region sang **`sin1` (Singapore)** để giảm độ trễ khứ hồi DB xuống đáng kể, sau đó đo lại p50/p95.
- **SLO mục tiêu sau khi chuyển vùng `sin1`:**
  - `/healthz` sẵn sàng: `>= 99.5%` (giai đoạn pilot), p95 `< 500 ms`.
  - Trang đọc công khai (`/`, `/browse`, `/logistics`): p95 `< 1.200 ms`.
  - Tỷ lệ lỗi 5xx: `< 0.5%`.

## 2. Sức chứa, chi phí & hạn mức (Capacity & Quota)
- **Hiện trạng hạ tầng miễn phí/nhẹ:** Supabase PostgreSQL (79/79 bảng RLS, `ERROR_COUNT=0`), Upstash Redis/KV (rate-limit phân tán), Gemini `gemini-2.5-flash` (có giới hạn 429 → `AI_RATE_LIMITED` + bóc EXIF JPEG).
- **Quản trị quota theo tổ chức:** Sử dụng `subscription_plans`, `organization_subscriptions`, `org_api_keys` và RPC `check_org_entitlement`. Khi gói/trial hết hạn tự động hạ về `free` mà không xóa dữ liệu.
- **Quan sát & giám sát lỗi:** Đã sẵn `x-request-id` trên `/healthz`, `redactSensitiveFields` trong `src/lib/logger.ts`, và vị trí cấu hình `NEXT_PUBLIC_SENTRY_DSN` khi mở vận hành quy mô lớn.

## 3. Điều kiện mở rộng (Scale Gates) theo dữ liệu thật
| Mốc | Điều kiện vào (KPI / An toàn) | Hành động mở rộng | Rollback / An toàn |
|---|---|---|---|
| **Mốc 1 — Pilot Cam Lâm** | Hoàn tất ký kết với ≥ 2 hộ/HTX + ≥ 1 buyer COD; kiểm tra SMTP `/forgot-password` (`BUG-001`) | Kích hoạt `pilot.cam_lam_straw_enabled = true`, đo KPI `scope='pilot'` 4–6 tuần | Tắt flag hoặc thu hẹp vùng pilot |
| **Mốc 2 — Tối ưu vùng & E2E sau đăng nhập** | Chuyển Vercel `sin1`, đo lại latency; chạy `e2e/staging-smoke.spec.ts` đủ tài khoản staging | Bật `NEXT_PUBLIC_SENTRY_DSN` & cảnh báo uptime `/healthz` | Rollback deploy Vercel về bản `READY` trước đó |
| **Mốc 3 — Mở rộng toàn tỉnh Khánh Hòa** | `fillRate` & `onTimeDeliveryRate` ổn định (có mốc thời gian thật), `0` lỗi P0 thanh toán/tồn kho | Mở rộng danh mục phụ phẩm & đối tác vận tải (`carriers`) | Giữ nguyên `PAYMENT_PROVIDER=none` cho đến khi xong Gate 4 |
| **Mốc 4 — Thương mại hóa & thu phí** | Luật sư duyệt `2026.1-draft` (`BUG-006`), hoàn tất PayOS Sandbox + đối soát 1E, xác nhận thuế/hóa đơn | Tạo phiên bản phí mới, bật có kiểm soát `commercial.live_charging_enabled` / `live_billing_enabled` | Đóng ngay 2 feature flags + giữ snapshot cũ để đối soát |

## 4. Quản trị Feature Flags & Khôi phục thảm họa
- **Feature Flags (`public.feature_flags`):** `ai.workspace_enabled`, `carbon.esg_export_enabled`, `openapi.v1_enabled`, `b2b.rfq_enabled`, `pilot.cam_lam_straw_enabled`, `payments.payos_live_enabled` (**`false`**), `commercial.live_charging_enabled` (**`false`**), `commercial.live_billing_enabled` (**`false`**).
- **Khôi phục & rollback:** Tham chiếu `docs/ROLLBACK_PLAN.md` và `docs/INCIDENT_RUNBOOK.md`. Không xóa dữ liệu cũ, chỉ dùng migration cộng thêm hoặc forward-fix.
