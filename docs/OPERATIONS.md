# AgriCycle — Trạng thái vận hành & Bàn giao (COD-Only)

Cập nhật: **2026-12-27** · Nhánh phát hành hiện tại: `main` (`cff8c6f`) → PR hoàn thiện Đợt D: `feature/dot-d-hardening-e2e`.

## 1. Tổng quan trạng thái các đợt triển khai

| Đợt | Phạm vi | Trạng thái |
|---|---|---|
| **Program 1C** | Khắc phục thanh toán/đối soát (`150k/50k`), dual-control allocation, `confirm_stock_return`, `PAYMENT_METHOD_DISABLED`, bảo toàn tọa độ & bản đồ Việt Nam (`VIETNAM_MAX_BOUNDS`, Hoàng Sa / Trường Sa) | LIVE trên Production & Staging |
| **Đợt A** | Design System "AgriCycle Precision Circularity" (Light/Dark, `vi`/`en`), Admin Reconciliation UI (`/admin/reconciliation`), trạng thái lỗi DB rõ ràng | LIVE trên Production & Staging |
| **Đợt B** | Organizations/HTX RBAC (`/organizations`), B2B Marketplace (MOQ, giá bậc thang, CSV import), Demand Board (`/demands`), RFQ & thương lượng (`/rfq`), Chat Realtime (`/messages`), Collection Hubs & Logistics (`/logistics`), Digital Material Passport QR (`/farmer/batches`, `/passport/[batchCode]`) | LIVE trên Production & Staging |
| **Đợt C** | AI Agricultural Intelligence (`/ai`, adapter Gemini/OpenAI/Unconfigured, thống kê giá thật `get_market_price_reference`), Carbon Intelligence & ESG CSV/JSON (`/carbon`, `/api/carbon/export`), Enterprise Admin (`/admin/organizations`, `/admin/system`), Knowledge Center (`/knowledge`), Open API v1 zero-PII (`/api/v1/*`, `/developers`), siết Supabase Advisors (`41/41` RLS, `0` lỗi `security_definer_view`) | LIVE trên Production & Staging |
| **Đợt D (COD-only)** | Upstash Redis rate-limit (`KV_REST_API_*` fallback), Gemini AI LIVE (mặc định `gemini-flash-lite-latest`, luôn gắn nhãn `verified: false`), kiểm tra mật khẩu rò rỉ HIBP k-anonymity phía server (miễn phí, fail-open), sửa vòng lặp RLS `material_batches` (`20261227000100`), bộ Playwright E2E Production (chỉ đọc) & Staging (sau đăng nhập), tài liệu vận hành này | Đang hoàn tất trên `feature/dot-d-hardening-e2e` |

## 2. Hạ tầng đang chạy

- **Production Web:** `https://agricycle-vn.vercel.app/` (Vercel project `agricycle-vn`, `PAYMENT_PROVIDER=none`, chỉ COD)
- **Supabase Production:** ref `anawrcyvbzqpmqydnylw` (`41/41` bảng bật RLS, `pg_cron` job `agricycle-expire-unpaid-orders` chạy `*/5 * * * *`, `0` lỗi `security_definer_view`)
- **Supabase Staging:** ref `dfuvvoyslrpzmekncumo` (`41/41` bảng bật RLS, áp đủ 16 migration, `pg_cron` hoạt động)
- **Bản đồ & chủ quyền:** Luôn giữ nguyên `VIETNAM_MAX_BOUNDS` và lớp phủ **Quần đảo Hoàng Sa (Việt Nam)** & **Quần đảo Trường Sa (Việt Nam)** trong `LeafletMap`.

## 3. Danh mục biến môi trường (CHỈ ghi TÊN biến — tuyệt đối không ghi giá trị)

| Tên biến | Phạm vi Vercel | Mục đích |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `production`, `preview` (theo nhánh cho Staging) | URL dự án Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `production`, `preview` (theo nhánh cho Staging) | Khóa publishable công khai phía client |
| `SUPABASE_SERVICE_ROLE_KEY` | `production`, `preview` (sensitive, server-only) | Quyền server cho webhook / tác vụ đặc quyền |
| `NEXT_PUBLIC_SITE_URL` | `production`, `preview` | Origin chuẩn cho canonical URL, OpenAPI và callback Auth |
| `PAYMENT_PROVIDER` | `production`, `preview` | Hiện đặt **`none`** (COD-only; khóa `mock`/`vnpay`/PayOS) |
| `AI_PROVIDER` | `production`, `preview` | Đang bật `gemini` |
| `GEMINI_API_KEY` | `production`, `preview` (sensitive, server-only) | Khóa API gọi Gemini thật |
| `GEMINI_MODEL` | tùy chọn | Mặc định `gemini-flash-lite-latest` (có thể ghim ví dụ `gemini-3.8-flash`) |
| `OPENAI_API_KEY` / `OPENAI_MODEL` | tùy chọn | Adapter dự phòng nếu đổi `AI_PROVIDER=openai` |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | tùy chọn | Ưu tiên nếu cấu hình trực tiếp Upstash |
| `KV_REST_API_URL` / `KV_REST_API_TOKEN` | `production`, `preview` (sensitive) | Biến Vercel Upstash KV — `src/lib/rate-limit.ts` tự động dùng làm fallback |
| `KV_URL`, `REDIS_URL`, `KV_REST_API_READ_ONLY_TOKEN` | `production`, `preview` | Do tích hợp Vercel Upstash Redis tạo tự động |
| `NEXT_PUBLIC_OPERATOR_NAME`, `NEXT_PUBLIC_CONTACT_EMAIL`, `NEXT_PUBLIC_CONTACT_PHONE`, `NEXT_PUBLIC_CONTACT_ADDRESS` | `production`, `preview` | Thông tin liên hệ hiển thị ở footer/trang pháp lý |
| `RESEND_API_KEY`, `EMAIL_FROM` | tùy chọn (chưa bật) | Gửi email thông báo qua Resend |
| `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED` | tùy chọn (chưa bật) | Bật đăng nhập Google OAuth |
| `PAYOS_CLIENT_ID`, `PAYOS_API_KEY`, `PAYOS_CHECKSUM_KEY`, `PAYMENT_WEBHOOK_SECRET` | **chưa bật (hoãn)** | Chỉ cấu hình khi mở lại thanh toán online |

## 4. Chính sách bảo mật hiện hành (Đợt D)

- **Chống mật khẩu rò rỉ miễn phí (HIBP k-anonymity):** `src/lib/password-breach.ts` chỉ gửi 5 ký tự hex đầu của SHA-1 kèm header `Add-Padding: true` tới `api.pwnedpasswords.com/range/{prefix5}` khi đăng ký (`/register`), đặt lại mật khẩu (`/reset-password`) và đổi mật khẩu (`/profile`). Fail-open khi API ngoài timeout/lỗi (`2500 ms`); **không** log mật khẩu, prefix, suffix hay hash.
- **Nhãn minh bạch AI:** Mọi kết quả từ Gemini/OpenAI đều trả `verified: false`, `source: "ai_unverified"` và hiển thị nhãn `"Kết quả AI — cần đối chiếu thực tế"`.
- **Nhãn minh bạch Carbon ESG:** Mọi số liệu CO₂e đều ghi rõ `"Ước tính nội bộ tham khảo — không phải tín chỉ carbon đã kiểm định"` (`verified_carbon_credit: false`), cộng 1 chiều người bán ở phạm vi toàn nền tảng và xuất CSV chống formula injection.
- **Open API v1:** Chỉ đọc, rate-limit `60 req/phút/IP`, cam kết không lộ PII (`pii_excluded: true`).

## 5. Checklist mở lại thanh toán online PayOS (giai đoạn sau)

Chỉ thực hiện sau khi hoàn tất toàn bộ bước sau trên **Staging (`dfuvvoyslrpzmekncumo`)**:

1. Tạo kênh PayOS Sandbox và nạp biến `PAYOS_CLIENT_ID`, `PAYOS_API_KEY`, `PAYOS_CHECKSUM_KEY`, `PAYMENT_WEBHOOK_SECRET` chỉ trên phạm vi Preview Staging.
2. Kiểm thử chữ ký webhook, replay/idempotency, hủy một phần `150.000 ₫ → 50.000 ₫` (đảm bảo rơi vào trạng thái giữ đối soát `review`, chặn `confirmed`/`shipping`/`completed`).
3. Kiểm thử hủy link cũ ngoài transaction DB và cấp link mới (`payment_intents`).
4. Kiểm thử hoàn tiền có chứng từ và phê duyệt kép (`request_current_allocation` → `approve_allocation`).
5. Nghiệm thu đối soát COD + PayOS Sandbox + `pg_cron` giải phóng hàng quá hạn.
6. Chỉ khi có phê duyệt chính thức của Product Owner: bật cờ `payments.payos_live_enabled` trong `/admin/system` và đổi `PAYMENT_PROVIDER=payos` trên Production.
