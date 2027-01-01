# Sổ lỗi & Backlog đã xác nhận — AgriCycle (Phase 0 Baseline)

> Cập nhật: **2027-01-01** · Baseline commit: **`7ee437a`** (`feature/p0-baseline-audit`).  
> Mọi mục đều phân loại rõ nguồn bằng chứng (**Live**, **DB chỉ đọc**, **Code**, **Test**). Không bịa kết quả, không ghi secret hay PII người dùng.

---

## 1. Danh mục lỗi & khoảng trống (Backlog ổn định `BUG-001` → `BUG-014`)

| ID | Mức | Vấn đề | Phase xử lý | Trạng thái |
|---|---|---|---|---|
| `BUG-001` | **P1** *(hạ từ P0)* | Đăng ký/đăng nhập **đã hoạt động lại** sau khi tắt `Confirm email`; đã tách `classifyRegisterAuthError()` + `consent_version` (`src/app/register/actions.ts`). Còn kiểm tra tắt `Enable Custom SMTP` trên Supabase Prod cho `/forgot-password` | **Cấu hình Prod** | Đã sửa code (chờ xác nhận SMTP Prod) |
| `BUG-002` | **P0** | Lệch dữ liệu `/demands` (hiện 0) vs `/ai` (hiện 2) do `anon` thiếu quyền `EXECUTE` trên `public.is_org_member(uuid)` + UI bỏ qua `error` | **Phase 1** | **Đã đóng — đã áp Staging & Prod** |
| `BUG-003` | **P1** | Dữ liệu `listings.region` còn tên cũ/mơ hồ (`tây nguyên`, `Long An`, `Tiền Giang`, `Bến Tre`, `Hậu Giang`) lệch bộ lọc 34 tỉnh/thành | **Phase 1** | **Đã đóng — đã áp Staging & Prod** |
| `BUG-004` | **P1** | Trang `/logistics` cộng lẫn `stock` khác đơn vị (`kg`, `bó`, `bao`) dưới nhãn *"Tổng tồn kho (đơn vị)"* | **Phase 1** | **Đã đóng — đã sửa & nghiệm thu** |
| `BUG-005` | **P1** | 12/12 tin active trên Production thiếu `moisture_pct`, `packaging_type`, `harvest_window`, `bulk_tiers` và tọa độ (`location_precision = 'unknown'`) *(đã xong schema/validation/form 7 trường chất lượng ở Phase 3, còn dữ liệu tin cũ trên Prod)* | **Phase 1 / 3** | Đã xong schema/code Phase 3 (mở về dữ liệu tin cũ) |
| `BUG-006` | **P1** | `/privacy` lỗi thời: còn ghi *Nghị định 13/2023/NĐ-CP* và *OpenStreetMap France* (thực tế dùng *Esri*), thiếu công bố *Gemini AI*, *Upstash Redis*, *Nominatim*, *HaveIBeenPwned* | **Phase 1** | **Đã sửa & áp DB Prod (chờ luật sư duyệt cuối)** |
| `BUG-007` | **P1** | Nhiều module Production trống dữ liệu (`0` điểm tập kết, `0` tổ chức, `0` lô QR, `0` mùa vụ, `0/4` bằng chứng vận đơn carbon → chưa tính được CO₂e ròng) | **Phase 1 / 4 / 6 / 9** | Mở (Data) |
| `BUG-008` | **P1** | Thiếu vai trò/hồ sơ đối tác vận tải (`transporter`/`driver`), xe, lịch chuyến và adapter định tuyến đường bộ thực tế *(đã triển khai đầy đủ schema, RPC, RLS, adapter OSRM/ORS fallback Haversine và UI ở Phase 4; chỉ còn cấu hình URL/API key tùy chọn nếu bật dịch vụ ngoài)* | **Phase 4** | **Đã đóng (code/DB Phase 4)** |
| `BUG-009` | **P2** | `npm audit` phát hiện **2 lỗ hổng moderate** ở dependency dev + cảnh báo `next lint` deprecated | **Phase 1 / 8** | **Đã sửa 2 moderate (`0 vuln`)**; còn `next lint` deprecated (Phase 8) |
| `BUG-010` | **P2** | Tài liệu kỹ thuật lệch nhau (`docs/OPERATIONS.md` còn ghi `cff8c6f` & 16 migration; `docs/ARCHITECTURE.md` cũ trước Phase 0 ghi 13 bảng; file `AGRICYCLE_PROGRESS.md` nằm ở root thay vì `docs/`) | **Phase 0 / 8** | Đã xử lý một phần ở Phase 0 |
| `BUG-011` | **P2** | Thiếu quy trình nghiệp vụ B2B nâng cao: MFA bắt buộc cho admin *(đã xong phiếu cân giao thiếu/reject, đối soát COD, tranh chấp SLA 72h ở Phase 2; và kế hoạch thu mua, hợp đồng cung ứng, duyệt ngân sách, xác minh pháp nhân ở Phase 3)* | **Phase 2 / 3 / 8** | Đã xong Phase 2 & 3 (còn MFA Phase 8) |
| `BUG-012` | **P2** | Thiếu lớp thương mại hóa & vận hành quy mô: cấu hình phí, gói doanh nghiệp/entitlement, KPI chuẩn hóa, diễn tập backup/restore, error monitoring (`NEXT_PUBLIC_SENTRY_DSN` chưa bật) | **Phase 8 / 9** | Mở |
| `BUG-013` | **P3** | `README.md` vẫn ghi `"Next.js 14 (App Router)"` lệch phiên bản thực tế `Next.js 15.5.31` | **Phase 1** | **Đã sửa ở Phase 1** |
| `BUG-014` | **P2** | Trang `/carbon` bị tràn ngang trên Mobile `390×844` (`scrollWidth = 532 > clientWidth = 390`, +142 px) *(đã sửa `.ledger` 1 cột + `.chip` wrap ở `<= 640px` tại Phase 7)* | **Phase 7** (UI/UX mobile) | **Đã đóng (Phase 7)** |

---

## 2. Chi tiết tái hiện & tiêu chí đóng lỗi

### `BUG-001` — Rủi ro Custom SMTP trên `/forgot-password` & thông báo lỗi đăng ký chung (P1 — đã hạ từ P0)
- **Cập nhật Nghiệm thu Phase 0 (`2026-12-31 15:54 UTC`):** Chủ dự án đã tắt **`Confirm email`** trên Supabase Production (`anawrcyvbzqpmqydnylw`). Kiểm tra DB chỉ đọc xác nhận **`auth.users = 12` (`12/12` confirmed, `public.users = 12`, `3` tài khoản mới trong 48h gần nhất, mới nhất `2026-12-31 13:47:06 UTC`)**, và `auth_logs` 24h qua có **`0` lỗi 4xx/5xx** (`POST /token` `200`, `GET /user` `200`). Như vậy luồng **Đăng ký & Đăng nhập đã hoạt động lại**.
- **Bằng chứng lịch sử:** Trước khi tắt `Confirm email`, ngày `2026-12-30T03:05:55Z` `POST /signup` từng lỗi `500` do `535 5.7.8 BadCredentials - gsmtp`. Code `src/app/register/actions.ts:34-36` vẫn gộp mọi lỗi từ Supabase thành *"Không thể xác thực. Kiểm tra thông tin và thử lại."*
- **Rủi ro còn lại:** Nếu `Enable Custom SMTP` vẫn bật với mật khẩu Gmail cũ trên `anawrcyvbzqpmqydnylw`, tính năng **Quên mật khẩu (`/forgot-password`)** vẫn sẽ lỗi `535` khi gửi mail khôi phục.
- **Phase & tiêu chí đóng:** Chủ dự án kiểm tra tắt `Enable Custom SMTP` (hoặc nhập Gmail App Password 16 ký tự); **Phase 1** bổ sung phân loại mã lỗi đăng ký/reset rõ ràng + logging cấu trúc (không lộ secret/PII).

### `BUG-002` — `/demands` hiện trống trong khi `/ai` báo 2 nhu cầu đang mở (P0)
- **Bằng chứng (Live + SQL):**
  - `GET https://agricycle-vn.vercel.app/demands` (HTTP `200`) chứa `"Chưa có nhu cầu thu mua nào"`, không chứa `"Đang mở"`.
  - `GET https://agricycle-vn.vercel.app/ai` (HTTP `200`) trả `open_demands_count` / `"nhu cầu đang mở"` = `2`.
  - SQL Production `buyer_demands` có `2` dòng `status = 'open'`.
  - `pg_policy` trên `public.buyer_demands`: policy `demands_select` áp dụng cho `{authenticated, anon}` và gọi `is_org_member(buyer_org_id)`. Kiểm tra `has_function_privilege('anon', 'public.is_org_member(uuid)', 'EXECUTE')` trả **`false`**!
  - `src/app/demands/page.tsx:22-29` destructure `const { data } = await supabase.from("buyer_demands")...` và **bỏ qua `error`** → nuốt lỗi `42501 permission denied` và hiển thị empty state giả.
- **Kỳ vọng:** Khách vãng lai thấy các nhu cầu công khai còn hạn (cùng số đếm với `/ai`), và khi query lỗi phải hiện `<Alert kind="error">` + `logger.error`, không hiển thị empty state giả.
- **Phase & tiêu chí đóng:** **Phase 1** (migration cấp quyền `EXECUTE` phù hợp hoặc viết lại policy an toàn không rò dữ liệu private, lọc nhất quán `needed_by`, bắt `error` ở `/demands` và `/ai`, thêm test SQL PGlite dưới role `anon` + `authenticated` + cross-org).

### `BUG-003` — Dữ liệu khu vực cũ/mơ hồ lệch hệ 34 tỉnh/thành (P1)
- **Bằng chứng (Live + SQL):** Production `listings` active gồm `tây nguyên` (2 tin, kg: 51), `Long An` (1 tin), `Tiền Giang` (1 tin), `Bến Tre` (1 tin), `Hậu Giang` (1 tin). Bộ lọc dùng 34 tỉnh/thành sau sáp nhập (`Nghị quyết 202/2025/QH15`, `src/lib/vietnam-places.ts`).
- **Tái hiện:** Mở `https://agricycle-vn.vercel.app/browse`, quan sát nhãn vùng trên thẻ tin (`tây nguyên`, `Long An`, `Tiền Giang`, `Bến Tre`).
- **Kỳ vọng:** Lưu nguyên bản địa chỉ lịch sử, ánh xạ tỉnh cũ → tỉnh mới có phiên bản (Long An → Tây Ninh, Tiền Giang → Đồng Tháp, Bến Tre → Vĩnh Long, Hậu Giang → TP. Cần Thơ); **không** tự gán vùng mơ hồ `"tây nguyên"` thành 1 tỉnh cụ thể; hỗ trợ tìm kiếm không dấu cả tên cũ lẫn mới.
- **Phase & tiêu chí đóng:** **Phase 1** (schema mapping + backfill báo cáo các dòng không ánh xạ + test tìm kiếm tên cũ/mới).

### `BUG-004` — `/logistics` cộng lẫn đơn vị `kg`, `bó`, `bao` (P1)
- **Bằng chứng (Live + Code):** `GET /logistics` chứa tiêu đề `"Tổng tồn kho (đơn vị)"`. `src/app/logistics/page.tsx:31-38` làm `cur.totalStock += Number(l.stock ?? 0)` không quy đổi theo `categories.weight_per_unit_kg`.
- **Kỳ vọng:** Tách rõ tổng khối lượng quy đổi (`kg` / `tấn` có nguồn hệ số), số lượng theo đơn vị gốc, tồn giữ chỗ và tồn khả dụng; cảnh báo riêng những dòng thiếu hệ số quy đổi.
- **Phase & tiêu chí đóng:** **Phase 1** (tái cấu trúc hàm tính tồn + test đơn vị trộn `kg`/`bó`/`bao` + cập nhật UI `/logistics`).

### `BUG-005` — Hồ sơ tin đăng thiếu thông số chất lượng & vị trí (P1)
- **Bằng chứng (SQL Prod):** `12/12` tin active có `moisture_pct IS NULL`, `packaging_type IS NULL`, `harvest_window IS NULL`, `bulk_tiers` rỗng và `location_precision = 'unknown'` (`with_coords = 0`).
- **Kỳ vọng:** Bổ sung đầy đủ các trường chất lượng (độ ẩm, tạp chất, trọng lượng kiện, ngày thu hoạch, bảo quản, chứng nhận, grade, hạn bán) phân biệt rõ *chưa khai báo* với giá trị `0`, hỗ trợ xác minh lô.
- **Phase & tiêu chí đóng:** **Phase 1** (chuẩn đơn vị & data dict) + **Phase 3** (schema & form động theo danh mục, hiển thị rõ trên `/browse` và `/browse/[id]`).

### `BUG-006` — `/privacy` lỗi thời về pháp lý & nhà cung cấp hạ tầng (P1)
- **Bằng chứng (Live + Code):** `GET /privacy` chứa `"13/2023"` (`91/2025: False`, `356/2025: False`) và `"OpenStreetMap France"` (`Esri: False`, `Gemini: False`, `Upstash: False`, `HaveIBeenPwned: False`). Trong khi `src/components/map/leaflet-map.tsx` tải tile từ `server.arcgisonline.com` (Esri), `src/app/api/geo/*` gọi Nominatim OSM, `src/modules/ai/provider.ts` gọi Gemini, `src/lib/rate-limit.ts` gọi Upstash Redis/KV, `src/lib/password-breach.ts` gọi HIBP.
- **Kỳ vọng:** Đối chiếu Luật Bảo vệ dữ liệu cá nhân `91/2025/QH15` và Nghị định `356/2025/NĐ-CP` (hiệu lực `01/01/2026`) từ nguồn chính thức, cập nhật đầy đủ bên nhận dữ liệu thực tế, thời hạn lưu trữ, workflow yêu cầu truy xuất/xóa dữ liệu, và gắn nhãn cần chuyên gia pháp lý duyệt cuối cùng (không điền pháp nhân giả).
- **Phase & tiêu chí đóng:** **Phase 1**.

### `BUG-007` — Các module vận hành trên Production chưa có dữ liệu thực/mẫu có nhãn (P1)
- **Bằng chứng (SQL Prod):** `collection_hubs = 0`, `organizations = 0`, `material_batches = 0`, `seasonal_supply_forecasts = 0`, `shipments = 0`, `order_items (completed) = 4` nhưng `0/4` có bằng chứng vận đơn nên `/carbon` chỉ hiện `382,5 kg` CO₂e gộp ước tính (chưa tính ròng).
- **Lưu ý:** Đây là khoảng trống dữ liệu/vận hành, **không** phải bịa số liệu. Không tự chèn chứng từ giả lên Production.
- **Phase & tiêu chí đóng:** **Phase 4 / 6 / 9** (công cụ nhập liệu, quy trình chứng từ & kế hoạch pilot có nhãn minh bạch).

### `BUG-008` — Thiếu vai trò vận tải & định tuyến đường bộ thực tế (P1)
- **Bằng chứng (Code):** `src/lib/route-access.ts` chỉ có `buyer | farmer | admin`. `src/modules/logistics/estimator.ts` tính khoảng cách đường chim bay (Haversine).
- **Phase & tiêu chí đóng:** **Phase 4** (hồ sơ đối tác vận tải/dispatcher/driver, route provider adapter có fallback đường chim bay gắn nhãn rõ, POD/phiếu cân).

### `BUG-009` — 2 lỗ hổng `npm audit` moderate & cảnh báo `next lint` deprecated (P2)
- **Bằng chứng:** `npm audit` ngày `2027-01-01` trả exit `1` (`2 moderate`: `@isaacs/nonrecursive-glob-match 1.0.1-1.1.10`, `minimatch 11.0.0-11.0.24` dưới `@ts-morph/common` và `@typescript-eslint/typescript-estree`). `npm run lint` in cảnh báo `next lint is deprecated and will be removed in Next.js 16`.
- **Phase & tiêu chí đóng:** **Phase 1 / 8** (cập nhật lockfile an toàn bằng `npm audit fix` sau khi kiểm tương thích, không `--force`).

### `BUG-010` — Tài liệu vận hành & vị trí tiến độ lệch nhau (P2)
- **Bằng chứng:** Trước Phase 0, `docs/OPERATIONS.md` còn tham chiếu commit cũ `cff8c6f` & 16 migration; `docs/ARCHITECTURE.md` còn mô tả 13 bảng; chưa có `docs/AGRICYCLE_PROGRESS.md` (chỉ có file ở thư mục gốc).
- **Phase & tiêu chí đóng:** Đã chuẩn hóa `docs/ARCHITECTURE.md`, `docs/FEATURE_MATRIX.md`, `docs/KNOWN_ISSUES.md`, `docs/BASELINE_TEST_REPORT.md`, `docs/IMPLEMENTATION_ROADMAP.md`, `docs/AGRICYCLE_PROGRESS.md` trong Phase 0; đồng bộ `docs/OPERATIONS.md` tại Phase 8.

### `BUG-011` — Thiếu luồng doanh nghiệp B2B & ngoại lệ giao dịch nâng cao (P2)
- **Phạm vi:** Hợp đồng cung ứng dài hạn, kế hoạch thu mua tháng/quý, ngân sách & duyệt nội bộ, phiếu cân giao thiếu/reject hàng, workflow tranh chấp SLA, MFA bắt buộc cho admin.
- **Phase & tiêu chí đóng:** **Phase 2** (giao nhận/tranh chấp), **Phase 3** (B2B planning/contracts/scorecards), **Phase 8** (MFA/bảo mật).

### `BUG-012` — Thiếu lớp thương mại hóa, KPI chuẩn & giám sát lỗi tập trung (P2)
- **Phạm vi:** Chưa có bảng cấu hình phí/gói SaaS/entitlement, chưa cấu hình `NEXT_PUBLIC_SENTRY_DSN`, chưa diễn tập khôi phục backup DB.
- **Phase & tiêu chí đóng:** **Phase 8** (observability/restore drill), **Phase 9** (pilot/commercial model/entitlements/KPI).

### `BUG-013` — `README.md` lệch phiên bản Next.js (P3)
- **Bằng chứng:** `README.md:5` vẫn ghi `Next.js 14 (App Router)` trong khi `package.json` cài `next: 15.5.31` và `react: 19.2.9`.
- **Phase & tiêu chí đóng:** **Phase 1 / 7 / 8** (cập nhật `README.md` đồng bộ stack & script).

### `BUG-014` — Trang `/carbon` bị tràn ngang trên Mobile `390×844` (P2)
- **Bằng chứng:** Quét Playwright chỉ đọc ngày `2026-12-31` (`qa0-live-check.mjs`) trên `https://agricycle-vn.vercel.app/carbon` ở viewport `390×844` trả **`scrollWidth = 532 > clientWidth = 390`** (dư **142 px**). 11 route công khai khác đều `390/390` sạch và toàn bộ 12 route desktop `1440×900` đều `1440/1440` sạch.
- **Tái hiện:** Mở `https://agricycle-vn.vercel.app/carbon` trên màn hình điện thoại rộng `390px` và kéo ngang.
- **Kỳ vọng:** `scrollWidth <= clientWidth` (bảng/card/ledger co giãn hoặc cuộn trong khung `overflow-x-auto`).
- **Phase & tiêu chí đóng:** **Phase 7** (audit responsive `360/390/768/1024/1440px`), đóng khi Playwright xác nhận `overflow = false`.

---

## 3. Các hạng mục CHƯA THỂ XÁC MINH ở Phase 0

- **Thanh toán online PayOS Sandbox:** Chưa kiểm chứng (đang hoãn `PAYMENT_PROVIDER=none`, COD-only).
- **Email giao dịch Resend & Google OAuth:** Chưa bật/chưa cấu hình trên Production.
- **Diễn tập backup/restore DB thực tế & kiểm tra tải:** Chưa thực hiện (thuộc Phase 8).
- **Playwright sau đăng nhập trên Staging (`e2e/staging-smoke.spec.ts`):** Không chạy lại trong Phase 0 cục bộ do biến `E2E_STAGING_EMAIL` / `E2E_STAGING_PASSWORD` không được đặt trong shell local (`NOT RUN`).
- **Node 22 vs Node 26:** Local chạy `v26.13.1`, CI chạy `22` — cần kiểm tra lại độ khớp khi phát hành Phase 8.
