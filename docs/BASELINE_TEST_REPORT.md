# Báo cáo kiểm thử đường cơ sở & Đánh giá dữ liệu — Phase 0

> Ngày chạy: **2027-01-01** · Nhánh: `feature/p0-baseline-audit` (tách từ `main` @ `7ee437a`)  
> Môi trường local: Windows, Node `v26.13.1`, npm `11.20.0` · CI cấu hình: Node `22`.  
> Mọi kiểm tra đối với Production (`https://agricycle-vn.vercel.app/`, Supabase `anawrcyvbzqpmqydnylw`) đều **chỉ đọc**.

---

## 1. Ma trận môi trường

| Hạng mục | Local (`feature/p0-baseline-audit`) | Staging (`dfuvvoyslrpzmekncumo`) | Production (`anawrcyvbzqpmqydnylw`) |
|---|---|---|---|
| Commit / Nhánh | `7ee437a` → nhánh audit cục bộ | `staging` @ `7ee437a` (ghi nhận từ lịch sử triển khai) | `main` @ `7ee437a` (`https://agricycle-vn.vercel.app/`) |
| `public` tables / RLS | 20 migration (test trên PGlite) | `46 / 46` bảng bật RLS | `46 / 46` bảng bật RLS |
| `GET /healthz` | Build placeholder env | Không gọi ghi ở Phase 0 | HTTP `200`, `{"ok":true,"db":"up"}` |
| Thanh toán | `PAYMENT_PROVIDER=none` | `PAYMENT_PROVIDER=none` | `PAYMENT_PROVIDER=none` (COD-only) |
| AI | Chưa đặt key trong shell test | Đã bật trước đó (chưa chạy lại) | `gemini` đang hoạt động (`ai_runs = 1`) |
| `Permissions-Policy` | Cấu hình `microphone=(self)` | Không đo ở Phase 0 | `camera=(), microphone=(self), geolocation=(self), payment=()` |

---

## 2. Kết quả chạy bộ kiểm thử baseline

| Lệnh | Môi trường | Exit | Kết quả thực tế | Thời gian | Ghi chú |
|---|---|---:|---|---|---|
| `npm run lint` | Local | `0` | **PASS** — `No ESLint warnings or errors` | ~20s | Cảnh báo `next lint` sẽ bị gỡ ở Next.js 16 |
| `npm run typecheck` | Local | `0` | **PASS** — `tsc --noEmit` sạch | ~25s | Chạy tách biệt với `next build` |
| `npm test` (gồm cả `tests/sql/*`) | Local (PGlite) | `0` | **PASS** — `34/34` file, `192/192` ca | `33.38s` | Gồm 17 file SQL + 17 file unit |
| `npm run build` (chạy song song lần 1) | Local | `1` | FAIL (xung đột `.next/types` do chạy cùng `lint`/`typecheck`/dev) | `1m09s` | Lỗi môi trường chạy song song, không phải lỗi code |
| `npm run build` (clean `.next`, tuần tự) | Local | `0` | **PASS** — `55/55` page entries, `Middleware 96.4 kB` | `1m30s` | Compile `35.6s`; log `query.readCategories` do dùng placeholder URL |
| `npm audit` | Local | `1` | **2 moderate** (0 low / 0 high / 0 critical) | ~5s | `@isaacs/nonrecursive-glob-match` & `minimatch` (dev deps) |
| `E2E_BASE_URL=https://agricycle-vn.vercel.app npx playwright test e2e/public.spec.ts` | Live Prod (chỉ đọc) | `0` | **PASS** — `10/10` (desktop + mobile) | `30.9s` | Lần thử đầu truyền nhầm `PLAYWRIGHT_BASE_URL` nên chạy vào dev server nội bộ |
| `e2e/staging-smoke.spec.ts` | Staging | — | **NOT RUN** | — | Thiếu biến `E2E_STAGING_EMAIL` & `E2E_STAGING_PASSWORD` trong shell local |
| `npm run test:sql` | Local (PGlite) | `0` | **PASS** — `17/17` file, `100/100` ca | `22.20s` | Đã kiểm chứng lại ở Nghiệm thu 0 |
| `node tests/local-http.cjs` | Local built server | `0` | **PASS** — `8/8` ca (`/browse/invalid-id` 404, error/empty states, log sạch) | ~5s | Chạy sau clean `build` với stub `127.0.0.1:49127` |
| `bash tests/sql/concurrency.sh` (PG16) | Local | — | **NOT RUN** | — | Chưa chạy lại ở Phase 0 (sẽ kiểm chứng ở Phase 2 / CI Ubuntu) |

---

## 3. Tái hiện các phát hiện live (`0.4` — chỉ đọc)

| Đường dẫn / Nguồn | HTTP | Kết quả xác minh thực tế | Backlog ID |
|---|---:|---|---|
| `GET /healthz` | `200` | `{"ok":true,"db":"up"}`; `Permissions-Policy` có `microphone=(self)` | Baseline OK |
| `GET /sitemap.xml` | `200` | Có đủ `/sourcing`, `/seasons`, `/prices`, `/economics` | Baseline OK |
| `GET /demands` | `200` | Hiển thị **`Chưa có nhu cầu thu mua nào`** (`Đang mở: False`) | **`BUG-002`** |
| `GET /ai` | `200` | Hiển thị `open_demands_count` / **`nhu cầu đang mở`**, `gemini` active | **`BUG-002`** |
| `GET /logistics` | `200` | Hiển thị **`Tổng tồn kho (đơn vị)`** & **`Chưa có điểm tập kết nào`** | **`BUG-004`**, **`BUG-007`** |
| `GET /browse` | `200` | Chứa `tây nguyên`, `Long An`, `Tiền Giang`, `Bến Tre`, `Đồng Tháp` | **`BUG-003`** |
| `GET /carbon` | `200` | Hiển thị `382,5`, `0/4`, `chưa trừ vận chuyển`, `Chưa đủ dữ liệu` | **`BUG-007`** |
| `GET /privacy` | `200` | Chứa `13/2023`, `OpenStreetMap France`; **thiếu** `91/2025`, `356/2025`, `Esri`, `Gemini`, `Upstash`, `HaveIBeenPwned` | **`BUG-006`** |
| `GET /prices` | `200` | Chứa `Chưa đủ mẫu`, `trung vị` | Baseline OK |
| Supabase Auth logs | Lịch sử / Hiện tại | `2026-12-30`: từng lỗi `535 5.7.8` trên `/signup`; **`2026-12-31` (sau khi tắt `Confirm email`): `0` lỗi 4xx/5xx trong 24h, `3` user mới confirmed** | **`BUG-001` (hạ P1)** |

---

## 4. Đánh giá chất lượng dữ liệu DB (`0.6` — chỉ đọc, không PII)

### 4.1. So sánh Production vs Staging
| Chỉ tiêu | Production (`anawrcyvbzqpmqydnylw`) | Staging (`dfuvvoyslrpzmekncumo`) | Nhận định |
|---|---:|---:|---|
| Tin active (`listings`) | `12` | `2` | Prod thiếu toàn bộ độ ẩm & tọa độ (`12/12`) |
| Nhu cầu đang mở (`buyer_demands`) | `2` | `3` | Prod `anon` không đọc được (`BUG-002`) |
| Điểm tập kết (`collection_hubs`) | `0` | `0` | Trống ở cả 2 môi trường |
| Tổ chức / HTX (`organizations`) | `0` | `1` | Chưa có tổ chức thật trên Prod |
| Lô nguyên liệu QR (`material_batches`) | `0` | `6` | Chưa có lô truy xuất trên Prod |
| Dự báo mùa vụ (`seasonal_supply_forecasts`) | `0` | `0` | Trống ở cả 2 môi trường |
| Vận đơn (`shipments`) | `0` | `1` | `0/4` đơn hoàn thành trên Prod có bằng chứng vận đơn |
| Đơn hàng / dòng hoàn thành | `9` / `4` | — | `carbon_ledger = 8` dòng (2 chiều buyer/seller) |
| Người dùng `auth.users` / `public.users` | `12` / `12` (`12` confirmed, `3` mới/48h, `0` lỗi auth/24h) | — | Đăng ký & đăng nhập đã hoạt động lại sau khi tắt `Confirm email` |

### 4.2. Phân bổ vùng & đơn vị trên Production (`listings.status = 'active'`)
- `An Giang`: `1` tin, `385 bao`
- `Bến Tre` *(tỉnh cũ trước sáp nhập → Vĩnh Long)*: `1` tin, `190 bao`
- `Cần Thơ`: `1` tin, `120 bó`
- `Đắk Lắk`: `1` tin, `2.499 kg`
- `Đồng Tháp`: `1` tin, `300 bó`
- `Gia Lai`: `1` tin, `130 bao`
- `Hậu Giang` *(tỉnh cũ → TP. Cần Thơ)*: `1` tin, `180 bó`
- `Lâm Đồng`: `1` tin, `220 bao`
- `Long An` *(tỉnh cũ → Tây Ninh)*: `1` tin, `1.085 kg`
- `tây nguyên` *(mơ hồ, viết thường, **không** gán 1 tỉnh)*: `2` tin, `51 kg`
- `Tiền Giang` *(tỉnh cũ → Đồng Tháp)*: `1` tin, `3.200 kg`

**Chất lượng trường B2B & tọa độ (12/12 tin active trên Prod):** `location_precision = 'unknown'`, `with_coords = 0`, `with_moisture = 0`, `with_packaging = 0`, `with_harvest_window = 0`, `with_bulk_tiers = 0`.

### 4.3. Danh mục & hệ số quy đổi (`public.categories` trên Prod)
Đủ **8 danh mục active**, đều có `weight_per_unit_kg` và `co2e_factor_kg_per_kg`:
- `rom-ra` (Rơm rạ): `kg=1, bó=8, bao=25, tấn=1000`, CO₂e `0.2000`
- `tran` (Trấu): `kg=1, bao=20, tấn=1000`, CO₂e `0.3000`
- `ba-ca-phe` (Bã cà phê): `kg=1, bao=15, tấn=1000`, CO₂e `0.2500`
- `vo-ca-phe` (Vỏ cà phê): `kg=1, bao=20, tấn=1000`, CO₂e `0.2000`
- `vo-trai-cay` (Vỏ trái cây): `kg=1, thùng=10, tấn=1000`, CO₂e `0.1500`
- `phan-chuong` (Phân chuồng): `kg=1, bao=30, tấn=1000`, CO₂e `0.4000`
- `vo-dua` (Xơ dừa / gáo dừa): `kg=1, trái=0.5, bao=20, tấn=1000`, CO₂e `0.2200`
- `thai-mia` (Bã mía): `kg=1, bó=10, tấn=1000`, CO₂e `0.1800`

### 4.4. Cấu hình `public.settings` (chỉ ghi tên key)
`fraud.max_orders_per_pair_per_day`, `leaderboard.timezone`, `shipping.flat_fee`, `shipping.free_over`.

---

## 5. Quét trình duyệt chỉ đọc (Nghiệm thu Phase 0 — Desktop `1440×900` & Mobile `390×844`)

Chạy Playwright headless trên `https://agricycle-vn.vercel.app` (CHỈ `GET`, không submit form) cho **12 route công khai** × 2 viewport = **24 lượt tải trang**:
- `/`, `/browse`, `/browse?view=map`, `/demands`, `/ai`, `/logistics`, `/carbon`, `/privacy`, `/seasons`, `/prices`, `/login`, `/register`.
- **HTTP status:** `24/24` đạt **`200`**.
- **Console errors / `pageerror` / Failed requests (`>=400`):** **`0 / 0 / 0`** trên toàn bộ 24 lượt.
- **Chủ quyền bản đồ:** `/browse?view=map`, `/logistics`, `/seasons` đều hiển thị đủ **`Quần đảo Hoàng Sa (Việt Nam)`** và **`Quần đảo Trường Sa (Việt Nam)`** trên cả desktop & mobile.
- **Tràn ngang (`scrollWidth > clientWidth`):** `23/24` đạt sạch; phát hiện **`1` lỗi P2 mới (`BUG-014`)**: **`/carbon` ở mobile `390×844` có `scrollW = 532 > clientW = 390` (+142 px)**.

## 6. Lệnh kiểm tra lại nhanh (Phase 0)

```powershell
# Chạy tuần tự để tránh xung đột .next/types
npm run lint
npm run typecheck
npm test
$env:NEXT_PUBLIC_SUPABASE_URL="https://example.supabase.co"
$env:NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY="placeholder-key-for-build"
$env:NEXT_PUBLIC_SITE_URL="http://localhost:3000"
npm run build
# E2E công khai chỉ đọc trên Production
$env:E2E_BASE_URL="https://agricycle-vn.vercel.app"
npx playwright test e2e/public.spec.ts --reporter=list
```
