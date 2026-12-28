# AgriCycle — Checklist Triển khai Staging & Production (Phase 5)

- **Nhánh chờ duyệt:** `feature/phase-5-competition-ready` (bao gồm trọn vẹn Phase 1 → Phase 5 trên nền `main` @ `18a5563`)
- **Môi trường:**
  - Supabase **Staging:** `dfuvvoyslrpzmekncumo`
  - Supabase **Production:** `anawrcyvbzqpmqydnylw`
  - Website **Production:** `https://agricycle-vn.vercel.app/`
- **Chính sách thanh toán hiện hành:** **`PAYMENT_PROVIDER=none` (COD-only)** — **KHÔNG** bật PayOS/VNPay/mock trong đợt phát hành này.
- **Quy tắc bí mật:** Tài liệu này **chỉ liệt kê TÊN biến môi trường**, tuyệt đối không ghi giá trị key/token/mật khẩu.

---

## Gate 1 — Kiểm tra mã nguồn & CI trước khi Merge

- [ ] Chủ dự án và người review xem xét diff giữa `main` (`18a5563`) và `feature/phase-5-competition-ready`.
- [ ] Xác nhận **17 migration lịch sử** (`20260101000000_core.sql` → `20261227000100_fix_material_batches_rls.sql`) **không bị chỉnh sửa**.
- [ ] Xác nhận CI GitHub Actions vượt qua `npm run lint`, `npm run typecheck`, `npm test -- --maxWorkers=1`, `npm run build`, và `npm audit` (`0 vulnerabilities`).
- [ ] Chạy bổ sung **`tests/sql/pg16-races.cjs`** trên môi trường CI/máy có **PostgreSQL 16 Server (`pg_ctl`)** để kiểm chứng race condition đa kết nối thực (cục bộ hiện chưa có `pg_ctl`).
- [ ] Xác nhận **không có secret** trong git diff và trong `AgriCycle-Final-Competition-Review.zip`.

---

## Gate 2 — Rà soát biến môi trường trên Vercel (CHỈ kiểm tra TÊN & phạm vi)

| Tên biến | Bắt buộc? | Phạm vi | Ghi chú |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Có | Production & Preview (Staging riêng) | URL đúng từng project (`anawrcy...` vs `dfuvvoy...`) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Có | Production & Preview | Hỗ trợ fallback `NEXT_PUBLIC_SUPABASE_ANON_KEY` |
| `SUPABASE_SERVICE_ROLE_KEY` | Có | Production & Preview (sensitive, server-only) | Không bao giờ lộ ra client |
| `NEXT_PUBLIC_SITE_URL` | Có | Production & Preview | Origin chuẩn cho canonical/OpenAPI/Auth |
| `PAYMENT_PROVIDER` | Có | Production & Preview | **Đặt cứng `none` (COD-only)** |
| `AI_PROVIDER` | Khuyến nghị | Production & Preview | `gemini` (hoặc `unconfigured` nếu tạm tắt) |
| `GEMINI_API_KEY` | Khi bật AI | Production & Preview (sensitive) | Server-only |
| `GEMINI_MODEL` | Tùy chọn | Production & Preview | Mặc định `gemini-flash-lite-latest` |
| `OPENAI_API_KEY` / `OPENAI_MODEL` | Tùy chọn | Dự phòng | Chỉ dùng nếu đổi `AI_PROVIDER=openai` |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Khuyến nghị | Production & Preview | Ưu tiên nếu cấu hình Upstash trực tiếp |
| `KV_REST_API_URL` / `KV_REST_API_TOKEN` | Fallback | Production & Preview (sensitive) | Tự tạo khi nối Vercel Upstash Redis |
| `NEXT_PUBLIC_OPERATOR_NAME`, `NEXT_PUBLIC_CONTACT_EMAIL`, `NEXT_PUBLIC_CONTACT_PHONE`, `NEXT_PUBLIC_CONTACT_ADDRESS` | Khuyến nghị | Production & Preview | Thông tin liên hệ footer & pháp lý |
| `RESEND_API_KEY`, `EMAIL_FROM` | Tùy chọn | Chưa bật | Bật sau khi xác minh domain gửi mail |
| `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED` | Tùy chọn | Chưa bật | Đặt `true` chỉ khi đã cấu hình OAuth |
| `PAYOS_CLIENT_ID`, `PAYOS_API_KEY`, `PAYOS_CHECKSUM_KEY`, `PAYMENT_WEBHOOK_SECRET` | **Chưa bật (hoãn)** | Chưa cấu hình | Chỉ dùng ở giai đoạn PayOS Sandbox |

---

## Gate 3 — Triển khai & Kiểm thử trên Staging (`dfuvvoyslrpzmekncumo`)

1. [ ] **Sao lưu database Staging** (snapshot / export schema trước khi chạy migration).
2. [ ] **Áp tuần tự đúng thứ tự 3 migration cộng thêm** (trong Supabase SQL Editor hoặc CLI `supabase db push`):
   1. `supabase/migrations/20261229000100_phase1_stability.sql`
   2. `supabase/migrations/20261229000200_phase3_innovation.sql`
   3. `supabase/migrations/20261229000300_phase4_business_esg.sql`
3. [ ] **Kiểm tra bảo mật RLS & Supabase Advisors:**
   - Xác nhận RLS bật trên cả 5 bảng mới: `order_idempotency_keys`, `consolidation_plans`, `consolidation_plan_items`, `seasonal_supply_forecasts`, `carbon_adjustments`.
   - Xác nhận `order_idempotency_keys` đã `revoke all from public, anon, authenticated`.
   - Xác nhận `0` cảnh báo lỗi `security_definer_view`.
4. [ ] **Nạp dữ liệu thử nghiệm cô lập:** chạy `supabase/seed_demo.sql` trên Staging.
5. [ ] **Thực hiện E2E thực tế trên Preview Vercel trỏ vào Staging:**
   - [ ] Đăng nhập `farmer1@demo.agricycle.test` và `buyer1@demo.agricycle.test`.
   - [ ] Đăng tin bằng **micro thật** (`VoiceListingAssistant`) trên Chrome/điện thoại + fallback nhập tay.
   - [ ] Kiểm thử `/ai` với **ảnh thật kích thước 300 KB, 1 MB và 4 MB** (xác nhận nén xong gửi thành công, có nhãn `Kết quả AI — cần đối chiếu thực tế`).
   - [ ] Kiểm thử `/sourcing`: tìm kiếm, lưu kế hoạch gom đa hộ (`save_consolidation_plan`), chặn trùng.
   - [ ] Kiểm thử `/seasons`: tạo dự báo mùa vụ (`create_seasonal_forecast`), xác nhận nông dân không tự đặt `confirmed`.
   - [ ] Kiểm thử `/prices`: xác nhận `< 2` mẫu hiện `Chưa đủ mẫu (< 2)`.
   - [ ] Kiểm thử `/cart` → `/checkout`: giá sỉ bậc thang (`2.000 × 100` → `150.000 đ`), khóa MOQ, đặt đơn COD 2 lần cùng idempotency key → chỉ 1 đơn, trừ kho 1 lần.
   - [ ] Kiểm thử `/farmer/orders` (`upsertShipment` có tải trọng/thể tích/báo giá thực tế) và `/organizations/[slug]` (`updateOrganization`).
   - [ ] Kiểm thử `/farmer/batches` → `/passport/[batchCode]` (ẩn danh vs có quyền, kiểm tra cân bằng khối lượng và `chain_valid`).
   - [ ] Kiểm thử `/carbon`: xuất cả 4 định dạng **PDF (In)**, **Excel `.xls`**, **CSV**, **JSON** (mở file `.xls` trên Excel/LibreOffice xác nhận đủ 4 sheet và không lỗi công thức).
   - [ ] Chạy Playwright E2E `e2e/public.spec.ts` trên URL Staging.
6. [ ] Kiểm tra log Vercel xác nhận **không** xuất hiện cảnh báo `rate_limit.fallback` khi gọi `/api/v1/categories` hoặc `/ai`.

---

## Gate 4 — Phát hành lên Production (`anawrcyvbzqpmqydnylw`)

Chỉ thực hiện sau khi **Gate 1, 2, 3 đều PASS** và Product Owner ký duyệt:

1. [ ] **Sao lưu database Production** ngay trước khi áp migration.
2. [ ] Áp đúng thứ tự 3 migration cộng thêm như Gate 3 (`20261229000100` → `20261229000200` → `20261229000300`).
3. [ ] Kiểm tra lại RLS bật trên mọi bảng mới và `0` lỗi `security_definer_view`.
4. [ ] Merge nhánh đã duyệt vào `main` → theo dõi Vercel deploy tới trạng thái **`READY`**.
5. [ ] **Smoke check sau triển khai (CHỈ ĐỌC, không tạo rác dữ liệu):**
   - [ ] `GET https://agricycle-vn.vercel.app/healthz` → HTTP `200`, `{"ok":true,"db":"up"}`.
   - [ ] Trang `/` hiển thị thống kê thật (không báo lỗi DB).
   - [ ] Kiểm tra `/browse`, `/browse?view=map`, `/sourcing`, `/seasons`, `/prices`, `/economics`, `/logistics`, `/ai`, `/carbon`, `/phuong-phap-tinh`.
   - [ ] Kiểm tra bản đồ hiển thị đúng **`Quần đảo Hoàng Sa (Việt Nam)`** & **`Quần đảo Trường Sa (Việt Nam)`** trên cả Desktop và Mobile.
   - [ ] Kiểm tra Light/Dark & VI/EN và đăng nhập thử tài khoản quản trị.

---

## Gate 5 — Rollback, Dọn dẹp & Giai đoạn sau

### Rollback nhanh nếu gặp sự cố sau khi merge
1. **Frontend/Serverless:** Vào Vercel Dashboard → **Deployments** → chọn bản `READY` trước đó (`cff8c6f` hoặc bản ổn định gần nhất) → **Promote to Production** (tức thời).
2. **Database:** Cả 3 migration mới đều **additive** (tương thích ngược với caller cũ). Không tự ý chạy `DROP TABLE` trên dữ liệu thật — nếu cần sửa, tạo migration hotfix tiến tới hoặc khôi phục từ bản sao lưu ở Gate 4.1.

### Dọn dẹp dữ liệu demo sau cuộc thi / kiểm thử
- [ ] Chạy **`supabase/seed_demo_cleanup.sql`** trên Staging để xóa sạch dữ liệu `de...` (đảm bảo `demo_users_left = 0`, `demo_listings_left = 0`).

### Kích hoạt PayOS ở giai đoạn sau (ĐANG HOÃN)
Chỉ bắt đầu khi hoàn tất toàn bộ mục ở `docs/OPERATIONS.md` §5: tạo PayOS Sandbox trên Staging → kiểm thử chữ ký/replay/hủy một phần `150.000 đ → 50.000 đ` (`review`, chặn giao hàng) → hoàn tiền 2 người duyệt → bật `payments.payos_live_enabled` và đổi `PAYMENT_PROVIDER=payos` sau khi được Product Owner phê duyệt.
