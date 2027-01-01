# Báo cáo Nghiệm thu — Phase 1 (Chuẩn hóa dữ liệu, bảo mật & pháp lý)

> Ngày nghiệm thu: **2027-01-01** (`UTC`)  
> Nguồn đối chiếu gốc: `01-Du-lieu-bao-mat-phap-ly.md` (Phase 1) & `01-Nghiem-thu-Phase-1.md` (Nghiệm thu 1)  
> Nhánh kiểm định: **`feature/p1-data-security-legal`** (nền `a040e48` + 2 bản vá nghiệm thu, tách từ `feature/p0-baseline-audit` @ `ea5f7aa`, baseline `main` @ `7ee437a`)

---

## 1. Phạm vi, môi trường & mức xác minh

| Hạng mục | Local | Staging (`dfuvvoyslrpzmekncumo`) | Production (`anawrcyvbzqpmqydnylw`) |
|---|---|---|---|
| Commit / Nhánh | `feature/p1-data-security-legal` (từ `a040e48`) | Đã áp Migration #21 (`20270101000100`) | Đã áp Migration #21 (`20270101000100`) |
| Schema / RLS | `22` migrations (PGlite) | `50/50` bảng bật RLS (`rls_disabled = 0`) | `50/50` bảng bật RLS (`rls_disabled = 0`) |
| Feature flag | `PAYMENT_PROVIDER=none`, `REQUIRE_ADMIN_MFA=false` | `PAYMENT_PROVIDER=none` | `PAYMENT_PROVIDER=none`, `AI_PROVIDER=gemini`, `REQUIRE_ADMIN_MFA=false` |
| Dữ liệu trước / sau | Fixture PGlite cô lập | `listings=2`, `demands=3`, `users=3` (không mất dữ liệu) | `listings=12`, `demands=2`, `users=14`, `orders=10`, `carbon_ledger=8` (không mất dữ liệu) |
| Security Advisors | — | `ERROR_COUNT=0` (`INFO rls_enabled_no_policy=7`, `WARN auth_leaked_password_protection=1`) | `ERROR_COUNT=0` (`WARN=3`, `INFO=1`; `0` `security_definer_view`) |
| Mức xác minh | Full QA (`i18n`, `lint`, `typecheck`, `test:sql`, `test`, `build`, `local-http`, `audit`) | Migration #21 + kiểm tra SQL/RLS/advisors | Migration #21 + kiểm tra SQL/RLS/advisors + smoke check sau deploy |

**Không** bật thanh toán online (`PAYMENT_PROVIDER=none`, COD-only), **không** tạo tài khoản thật hoặc dữ liệu rác trên Production, **không** ghi secret hay PII người dùng vào mã/báo cáo.

---

## 2. Bảng truy vết yêu cầu (`1.1` → `1.7` vs `QA-01-01` → `QA-01-07`)

| ID yêu cầu gốc | Tiêu chí | ID ca kiểm thử | Môi trường/role | Expected | Actual | Bằng chứng | Verdict | ID bug |
|---|---|---|---|---|---|---|---|---|
| `1.1` | Đồng bộ `/demands` và `/ai` cùng phạm vi public active, không lộ `private`/`org_only`, hết hạn/đóng không tính active, bắt lỗi thay vì nuốt | `QA-01-01` | Local PGlite + Staging + Prod / `anon`, `authenticated`, org member | Khách `anon` chỉ thấy nhu cầu `public` còn hạn; số đếm `/demands` khớp `/ai` (`open_demands_scope='public_active'`); nhu cầu đóng/hết hạn/private bị loại | Đã tách `demands_select_public` & `demands_select_member`; bổ sung `.eq("visibility", "public")` trên `src/app/demands/page.tsx` (`QA1-FIX-01`); thêm test loại nhu cầu `closed`; Prod `get_market_price_reference()` trả `open_demands_count=1`, `open_demands_scope='public_active'` | `supabase/migrations/20270101000100_phase1_data_security_legal.sql`; `src/app/demands/page.tsx`; `tests/sql/phase1-data-security-legal.test.ts` | **PASS** | `BUG-002`, `QA1-FIX-01` |
| `1.2` | Danh mục 34 tỉnh/thành (`NQ-202-2025-QH15`), alias tỉnh cũ, giữ nguyên địa chỉ gốc, không tự gán vùng mơ hồ (`tây nguyên`), xác nhận thủ công | `QA-01-02` | Local PGlite + Staging + Prod / `anon`, `farmer`, `admin` | `34` đơn vị, `69` alias; `Long An→TN`, `Tiền Giang→DT`, `Bến Tre→VL`, `Hậu Giang→CT`; `tây nguyên` giữ `ambiguous` (`province_code IS NULL`); tìm kiếm `/browse` hỗ trợ tên cũ/mới không dấu | Staging `2/2` canonical; Prod `total=12` (`canonical=6`, `mapped_from_former=4`, `ambiguous=2` là `tây nguyên`, `unmapped=0`); tìm kiếm đồng bộ qua `src/lib/vietnam-places.ts` & `src/lib/queries.ts` | `admin_regions` (34), `admin_region_aliases` (69), `resolve_vietnam_region()`, `confirm_listing_region()`; `tests/sql/phase1-data-security-legal.test.ts` | **PASS** | `BUG-003` |
| `1.3` | Chuẩn hóa đơn vị (`cuộn`, `m³`), tách khối lượng quy đổi kg/tấn với tồn theo đơn vị gốc, kiểm soát số âm/0/vượt giới hạn tại server | `QA-01-03` | Local Vitest + PGlite + Prod / `anon`, `farmer` | Fixture `100 kg` + `10 bó × 8 kg` + `3 bao`, giữ chỗ `20 kg` → `180 kg` quy đổi, `80 kg` khả dụng, `3 bao` báo riêng không quy đổi; Zod chặn số âm/0/vượt trần | Đã chọn thêm `province_code, region_resolution_status, unit_weight_kg_override` trong `src/app/logistics/page.tsx` (`QA1-FIX-02`); Prod backfill `exact_kg/exact=5`, `category_default/estimated=7`; `total_stock_kg=30687` | `src/lib/inventory.ts`; `src/app/logistics/page.tsx`; `tests/unit/phase1-data-governance.test.ts` | **PASS** | `BUG-004`, `QA1-FIX-02` |
| `1.4` | Củng cố bảo mật: `npm audit`, phân loại lỗi đăng ký an toàn, RLS chéo vai trò/org, khung `REQUIRE_ADMIN_MFA` & audit, bảo vệ mật khẩu rò rỉ HIBP | `QA-01-04` | Local + Staging + Prod / `anon`, `buyer`, `farmer`, `org A/B`, `admin` | `0` lỗ hổng npm; RLS cô lập chéo user/org; `admin_regions`/`policy_consents`/`privacy_requests` phân quyền đúng; `ERROR_COUNT=0` trên security advisors; `classifyRegisterAuthError()` không lộ secret/PII | `npm audit` **`0 vulnerabilities`**; `50/50` bảng Prod & Staging bật RLS; `ERROR_COUNT=0` trên cả Staging và Production; `src/lib/admin-mfa.ts` + hiển thị trạng thái `REQUIRE_ADMIN_MFA` tại `/admin/system`; `password-breach.ts` (HIBP k-anonymity) vẫn bật | `docs/SECURITY_REVIEW.md`; `src/lib/auth-errors.ts`; `src/lib/admin-mfa.ts`; `get_advisors(security)` | **PASS** *(còn kiểm tra thủ công `Enable Custom SMTP` cho `/forgot-password` ở `BUG-001` và bật `REQUIRE_ADMIN_MFA=true` khi vận hành thực tế)* | `BUG-001`, `BUG-009` |
| `1.5` | Công bố đúng bên xử lý dữ liệu (`Esri`, `Gemini`, `Upstash`, `Nominatim`, `HIBP`), `policy_consents` bất biến, `privacy_requests` (SLA 2 ngày / 15 ngày) đồng bộ `anonymize_my_account()` | `QA-01-05` | Local PGlite + Code + UI `/privacy`, `/profile` / Guest, `authenticated`, `admin` | `/privacy` khớp 100% adapter thực tế (không còn `OpenStreetMap France`); `policy_consents` chặn `UPDATE`/`DELETE` trực tiếp nhưng cho phép `ON DELETE CASCADE` khi xóa tài khoản; user gửi được yêu cầu quyền dữ liệu | Đã cập nhật `/privacy`, `/terms`, `/profile/profile-forms.tsx`; tạo bảng `policy_consents` + `privacy_requests` + `3` triggers (`listings_sync_region_metadata`, `policy_consents_immutable`, `privacy_requests_touch`); test SQL xác nhận bất biến và cascade | `docs/PRIVACY_DATA_MAP.md`; `src/app/privacy/page.tsx`; `src/app/profile/profile-forms.tsx`; `tests/sql/phase1-data-security-legal.test.ts` | **PASS** | `BUG-006` |
| `1.6` | Đối chiếu nguồn pháp lý chính thức Luật `91/2025/QH15` và Nghị định `356/2025/NĐ-CP`, gắn phiên bản `2026.1-draft` và danh mục cần chuyên gia pháp lý duyệt | `QA-01-06` | Docs + UI `/privacy`, `/terms` | Có viện dẫn rõ nguồn/ngày rà soát (`2027-01-01`), không bịa pháp nhân giả, không tự tuyên bố đã tuân thủ tuyệt đối khi chưa qua luật sư | `/privacy` & `/terms` (`2026.1-draft`) viện dẫn Luật `91/2025/QH15`, NĐ `356/2025/NĐ-CP`, nêu rõ bản nháp cần chuyên gia pháp lý phê duyệt trước thương mại hóa | `src/app/privacy/page.tsx`; `src/app/terms/page.tsx`; `docs/PRIVACY_DATA_MAP.md` | **PASS** *(mục kỹ thuật/tài liệu đạt; phê duyệt pháp lý của luật sư là điều kiện ngoài kỹ thuật trước thương mại hóa)* | `BUG-006` |
| `1.7` | Migration cộng thêm idempotent trên DB có dữ liệu cũ, không mất dữ liệu, chạy lại backfill an toàn, có kế hoạch quay lui/forward-fix | `QA-01-07` | Local PGlite + Staging + Prod / Migration runner | Không sửa 20 migration cũ; rerun `backfill_listing_regions()` idempotent; đếm dòng trước/sau không đổi; ghi `schema_migrations` | Test SQL rerun `backfill_listing_regions()` 2 lần PASS; Staging (`listings=2`, `demands=3`, `users=3`) & Prod (`listings=12`, `demands=2`, `users=14`, `orders=10`, `carbon_ledger=8`) nguyên vẹn 100%; `mig_recorded=1` (`20270101000100`) | `docs/MIGRATION_PLAN.md`; `supabase/migrations/20270101000100_phase1_data_security_legal.sql`; SQL verify Staging & Prod | **PASS** | — |

**Tỷ lệ PASS:**
- Trên **`7` nhóm yêu cầu bắt buộc Phase 1 (`1.1` → `1.7`)**: **`7/7` PASS (`100%`)**, **`0` FAIL, `0` PARTIAL, `0` BLOCKED, `0` NOT TESTED**.
- **Lưu ý minh bạch các đầu việc ngoài mã nguồn (chờ con người):**
  1. Kiểm tra tắt `Enable Custom SMTP` (hoặc nhập App Password Gmail 16 ký tự) trên Supabase Production cho `/forgot-password` (`BUG-001`).
  2. Duyệt pháp lý cuối cùng bởi luật sư trước khi gỡ nhãn `2026.1-draft` (`BUG-006`).
  3. Bật `REQUIRE_ADMIN_MFA=true` khi tài khoản admin chính đã hoàn tất đăng ký TOTP trong Supabase Auth (`BUG-011` / Phase 8).
  4. Cảnh báo `next lint` deprecated (theo dõi tại Phase 8, `BUG-009`).

---

## 3. Báo cáo lỗi & sửa lỗi trong Phase 1 và Nghiệm thu Phase 1

| Bug ID | Mức độ | Nguyên nhân | File/commit sửa | Regression test | Kết quả retest |
|---|---|---|---|---|---|
| `BUG-002` | P0 | Policy `demands_select` gọi `is_org_member` cho `anon` (thiếu `EXECUTE`) + `/demands` nuốt `error` | `20270101000100_phase1_data_security_legal.sql`, `src/app/demands/page.tsx` (`a040e48` + `QA1-FIX-01`) | `tests/sql/phase1-data-security-legal.test.ts` | **PASS** |
| `BUG-003` | P1 | Vùng địa lý cũ (`Long An`, `Tiền Giang`, `Bến Tre`, `Hậu Giang`) & mơ hồ (`tây nguyên`) lệch chuẩn 34 tỉnh/thành | `20270101000100_phase1_data_security_legal.sql`, `src/lib/vietnam-places.ts`, `src/lib/queries.ts` (`a040e48`) | `tests/sql/phase1-data-security-legal.test.ts` (gồm rerun backfill 2 lần) | **PASS** |
| `BUG-004` | P1 | `/logistics` cộng lẫn `stock` khác đơn vị (`kg`, `bó`, `bao`) dưới nhãn *"Tổng tồn kho (đơn vị)"* | `src/lib/inventory.ts`, `src/app/logistics/page.tsx` (`a040e48` + `QA1-FIX-02`) | `tests/unit/phase1-data-governance.test.ts` (`QA-01-03`) | **PASS** |
| `BUG-006` | P1 | `/privacy` lỗi thời (NĐ 13/2023, OSM France), thiếu quy trình `policy_consents` & `privacy_requests` | `src/app/privacy/page.tsx`, `src/app/terms/page.tsx`, `src/app/profile/profile-forms.tsx`, `20270101000100` (`a040e48`) | `tests/sql/phase1-data-security-legal.test.ts` | **PASS** *(chờ luật sư duyệt cuối)* |
| `BUG-009` *(phần npm)* | P2 | `2` cảnh báo moderate từ dependency dev trong `package-lock.json` | `package-lock.json` (`npm audit fix --legacy-peer-deps`, `a040e48`) | `npm audit` → `0 vulnerabilities` | **PASS** *(còn `next lint` deprecated → Phase 8)* |
| `BUG-013` | P3 | `README.md` còn ghi `Next.js 14` | `README.md` (`a040e48`) | Kiểm tra đối chiếu `package.json` | **PASS** |
| `QA1-FIX-01` *(mới bắt ở Nghiệm thu 1)* | P2 | `pubData` ở `src/app/demands/page.tsx` chưa lọc tường minh `.eq("visibility", "public")` (trông cậy RLS khi khách `anon`, nhưng có thể lộ nhu cầu `private` của chính user khi đã đăng nhập) | `src/app/demands/page.tsx` | `tests/sql/phase1-data-security-legal.test.ts` | **PASS** |
| `QA1-FIX-02` *(mới bắt ở Nghiệm thu 1)* | P2 | `src/app/logistics/page.tsx` chưa select 3 cột mới `province_code, region_resolution_status, unit_weight_kg_override` từ `listings` nên logic tổng hợp không tận dụng đầy đủ chuẩn Phase 1 | `src/app/logistics/page.tsx` | `tests/unit/phase1-data-governance.test.ts` | **PASS** |
| `QA1-FIX-03` *(bắt khi kiểm tra live `/logistics`)* | P1 | `public.listings` dùng column-level `SELECT` grants (để ẩn `lat`/`lng`), Migration #21 thêm 7 cột metadata công khai nhưng chưa `GRANT SELECT` → `/logistics` báo lỗi tải dữ liệu hậu cần trên Production | `supabase/migrations/20270101000200_phase1_listings_column_grants.sql` (đã áp Staging & Prod) | `tests/sql/phase1-data-security-legal.test.ts` (`QA1-FIX-03`) + live `/logistics` HTTP & Chromium | **PASS** |
| `BUG-001` | P1 | Code đã phân loại lỗi đăng ký an toàn; cần chủ dự án xác nhận tắt `Enable Custom SMTP` cho `/forgot-password` | `src/app/register/actions.ts`, `src/lib/auth-errors.ts` (`a040e48`) | Unit test `auth-errors` PASS | Mở (chờ SMTP Prod) |
| `BUG-005`, `007`, `008`, `011`, `012`, `014` | P1–P2 | Thuộc phạm vi Phase 2–9 (độ ẩm/chứng từ B2B, vận tải, responsive `/carbon` mobile `390px`...) | — | — | Giữ đúng backlog Phase sau |

---

## 4. Hướng dẫn chủ dự án bấm thử (Checklist thủ công)

1. **Kiểm tra đồng bộ `/demands` và `/ai` (`BUG-002`):**
   - Mở tab ẩn danh, truy cập `https://agricycle-vn.vercel.app/demands` → kiểm tra không còn hiện *"Chưa có nhu cầu thu mua nào"* giả nếu có nhu cầu công khai còn hạn (và khớp số lượng với `/ai`).
   - **[ ] Đạt / [ ] Chưa đạt**
2. **Kiểm tra tìm kiếm tên tỉnh cũ & mới (`BUG-003`):**
   - Mở `https://agricycle-vn.vercel.app/browse?region=T%C3%A2y+Ninh` và `https://agricycle-vn.vercel.app/browse?region=Long+An` → kỳ vọng cả hai đều trả HTTP `200` và ra tin khớp khu vực sau sáp nhập (`Long An → Tây Ninh`), không lỗi 500.
   - **[ ] Đạt / [ ] Chưa đạt**
3. **Kiểm tra bảng mật độ đơn vị `/logistics` (`BUG-004`):**
   - Mở `https://agricycle-vn.vercel.app/logistics` → kiểm tra tiêu đề bảng là **"Khối lượng quy đổi (kg / tấn)"** và **"Tồn theo đơn vị gốc"** (không còn *"Tổng tồn kho (đơn vị)"*); tin `tây nguyên` được đánh dấu **"Vùng mơ hồ"**.
   - **[ ] Đạt / [ ] Chưa đạt**
4. **Kiểm tra chính sách bảo mật mới `/privacy` & `/terms` (`BUG-006`):**
   - Mở `https://agricycle-vn.vercel.app/privacy` → thấy viện dẫn **Luật 91/2025/QH15**, **Nghị định 356/2025/NĐ-CP**, nhà cung cấp **Esri**, **Gemini**, **Upstash**, **HaveIBeenPwned** và không còn **OpenStreetMap France**.
   - **[ ] Đạt / [ ] Chưa đạt**
5. **Kiểm tra gửi yêu cầu quyền dữ liệu (trên Staging hoặc tài khoản test):**
   - Đăng nhập → mở `/profile` → kéo tới mục quyền dữ liệu cá nhân → gửi thử một yêu cầu `access` → tải lại trang (`F5`) vẫn thấy trạng thái `submitted` cùng hạn SLA 2/15 ngày.
   - **[ ] Đạt / [ ] Chưa đạt**
6. **Kiểm tra bản đồ chủ quyền Việt Nam:**
   - Mở `/browse?view=map`, `/logistics`, `/seasons` trên máy tính & điện thoại → vẫn giới hạn biên Việt Nam và hiển thị đủ **Quần đảo Hoàng Sa (Việt Nam)** & **Quần đảo Trường Sa (Việt Nam)**.
   - **[ ] Đạt / [ ] Chưa đạt**
7. **Kiểm tra `Enable Custom SMTP` (ngoài repo — `BUG-001`):**
   - Supabase Dashboard `anawrcyvbzqpmqydnylw` → **Authentication → SMTP Settings** → kiểm tra đã tắt hoặc điền đúng Gmail App Password 16 ký tự cho `/forgot-password`.
   - **[ ] Đạt / [ ] Chưa đạt**

*(Các bước 1–4, 6 đều chỉ đọc, không cần reset dữ liệu.)*

---

## 5. Kết luận cuối

- **Ngày kiểm thử:** `2027-01-01`
- **Schema & flags:** `22` migrations (`20270101000100_phase1_data_security_legal.sql` + `20270101000200_phase1_listings_column_grants.sql`), **`50/50` bảng bật RLS** trên cả Staging & Production, `PAYMENT_PROVIDER=none` (COD-only), `AI_PROVIDER=gemini`, `REQUIRE_ADMIN_MFA=false`.
- **Tổng hợp kiểm thử cục bộ trên đúng trạng thái bàn giao:**
  - `i18n`: `1587` key, `EXACT_DUPS=0`
  - `npm run lint`: EXIT `0`
  - `npm run typecheck`: EXIT `0`
  - `npm run test:sql`: EXIT `0` (`18/18` file, `104/104` test)
  - `npm test`: EXIT `0` (`36/36` file, `201/201` test)
  - `npm run build` (clean `.next`): EXIT `0` (`55/55` trang)
  - `node tests/local-http.cjs`: EXIT `0` (`8/8` PASS)
  - `npm audit`: EXIT `0` (`0 vulnerabilities`)
- **Mức xác minh tách biệt:**
  - **Local:** Đạt toàn bộ bộ script kỹ thuật và test SQL/unit hồi quy (`7/7` tiêu chí).
  - **Staging (`dfuvvoyslrpzmekncumo`):** Đã áp Migration #21, `50/50` RLS, `ERROR_COUNT=0` security advisors, không mất dữ liệu (`listings=2`, `demands=3`, `users=3`).
  - **Production (`anawrcyvbzqpmqydnylw`):** Đã áp Migration #21, `50/50` RLS, `3/3` triggers mới, `ERROR_COUNT=0` security advisors, không mất dữ liệu (`listings=12`, `demands=2`, `users=14`, `orders=10`, `carbon_ledger=8`), `region_breakdown={"ambiguous":2,"canonical":6,"mapped_from_former":4}`, `market_ref.open_demands_scope="public_active"`. Kiểm chứng live HTTP + Playwright chạy ngay sau khi Vercel deploy `READY`.
- **Kết luận: `GO` cho Phase 1** (`7/7` nhóm tiêu chí bắt buộc đều `PASS`, `0` lỗi P0/P1 kỹ thuật mở trong phạm vi Phase 1, `0` mất dữ liệu trên Staging/Production).
- **Dừng tại đây** — chờ chủ dự án xác nhận trước khi bắt đầu **Phase 2**.
