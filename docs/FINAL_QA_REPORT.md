# AgriCycle — Báo cáo Kiểm thử Kỹ thuật Tổng thể (Phase 5 Final QA Report)

- **Ngày thực hiện:** 2026-12-29
- **Nhánh làm việc:** `feature/phase-5-competition-ready` (tách từ `feature/phase-4-business-esg` @ `a495570`)
- **Nền gốc `main`:** `18a5563` (**KHÔNG chỉnh sửa, KHÔNG merge, KHÔNG push, KHÔNG deploy**)
- **Trạng thái cơ sở dữ liệu:** **20 migration** trong `supabase/migrations/` (17 migration lịch sử giữ nguyên + 3 migration cộng thêm Phase 1/3/4 **chưa áp lên Supabase Staging/Production thật**).
- **Chế độ thanh toán:** `PAYMENT_PROVIDER=none` (COD-only, theo quyết định quản trị rủi ro).

---

## 1. Tổng hợp tiến độ lũy kế (Phase 0 → Phase 5)

| Giai đoạn | Nhánh / Commit | Trọng tâm | Migration mới |
| --- | --- | --- | --- |
| **Phase 0** | `main` (`18a5563`) | Kiểm toán độc lập mã nguồn (`docs/audit/`, 23 tài liệu) | — |
| **Phase 1** | `feature/phase-1-stability` (`74a3b74`) | Vá lỗi `A01`–`A09` + cô lập giỏ hàng `ownerId` (`agricycle-cart` v3) | `20261229000100_phase1_stability.sql` |
| **Phase 2** | `feature/phase-2-ui-ux` (`de6d376`) | Nâng cấp 14 hạng mục UI/UX, Light/Dark, VI/EN, Print PDF, 5 skeleton | Không có |
| **Phase 3** | `feature/phase-3-innovation` (`351d860`) | 6 tính năng sáng tạo: Voice-to-listing, Matching, Gom hàng đa hộ, TCO, Logistics `kg+m³+đa điểm`, Bản đồ mùa vụ | `20261229000200_phase3_innovation.sql` |
| **Phase 4** | `feature/phase-4-business-esg` (`a495570`) | Bảng giá `/prices`, ROI `/economics`, Carbon ESG chống trùng + điều chỉnh bất biến, 4 định dạng (PDF/Excel `.xls`/CSV/JSON), QR cân bằng khối lượng | `20261229000300_phase4_business_esg.sql` |
| **Phase 5** | `feature/phase-5-competition-ready` | QA tổng thể, kiểm thử Playwright (`63` lượt + `6` kiểm tra chủ quyền bản đồ), audit i18n/link, bộ 5 tài liệu dự thi & ZIP rà soát cuối | Không có |

---

## 2. Kết quả cổng chất lượng tự động (Thực tế chạy trên máy cục bộ)

| Hạng mục kiểm tra | Lệnh / Công cụ | Kết quả | Chi tiết xác minh |
| --- | --- | --- | --- |
| **ESLint** | `npm run lint` | **PASS** | `0` errors, `0` warnings (lưu ý Next 15 nhắc `next lint` deprecated khi lên Next 16) |
| **TypeScript** | `npm run typecheck` | **PASS** | `0` errors |
| **Bảo mật dependency** | `npm audit --audit-level=low` | **PASS** | `found 0 vulnerabilities` |
| **Unit + SQL (PGlite)** | `npm test -- --maxWorkers=1` | **PASS** | **`33/33` test files, `187/187` tests** (`164.83s`, bao gồm RLS, Orders, Settlement, Phase 1/3/4, Seed, AI, Geo, Carbon, HIBP, PayOS offline) |
| **Production Build** | `npm run build` (`PAYMENT_PROVIDER=none`, loopback env) | **PASS** | `Generating static pages (55/55)` (`53` `page.tsx` routes + API/metadata routes, `BUILD_EXIT=0`) |
| **Local HTTP & Logging** | `node tests/local-http.cjs` | **PASS** | **`8/8`** (`/browse/invalid-id` → `404`, `/healthz` `503`/`200`, trạng thái lỗi DB vs rỗng, không lộ `sensitive-fixture`) |
| **i18n Catalog Audit** | Quét UTF-8 `src/lib/i18n/catalog.ts` & `src/**/*.{ts,tsx}` | **PASS** | **`1.485`** khóa phân biệt hoa–thường, **`0` trùng lặp thực** (`Ordinal`), **`0` thiếu bản dịch** |
| **Internal Link Audit** | Quét tĩnh `href="/..."` trên `src/` so với `src/app/**/page.tsx` | **PASS** | **`53` page routes**, **`0` liên kết gãy** |
| **Playwright Public Sweep** | `phase5-full-qa.cjs` (19 route × 3 viewport) | **PASS** | **`57/57`** (`1440×900`, `768×1024`, `390×844`: `HTTP 200`, có `<h1>` hiển thị, `overflow <= 1`, `0` `pageerror`) |
| **Chủ quyền bản đồ** | Playwright kiểm tra DOM trên `/browse?view=map`, `/seasons`, `/logistics` | **PASS** | **`6/6`** (Desktop & Mobile đều hiển thị đầy đủ **`Quần đảo Hoàng Sa (Việt Nam)`** và **`Quần đảo Trường Sa (Việt Nam)`**) |
| **Chuyển hướng bảo vệ** | Playwright kiểm tra `/dashboard`, `/farmer/create`, `/checkout`, `/admin` | **PASS** | **`4/4`** chuyển hướng sạch về `/login` (`HTTP 200`, không lỗi `500`) |
| **Tương tác giao diện** | Playwright kiểm tra Light↔Dark & VI↔EN trên `/` và `/sourcing` | **PASS** | **`2/2`** (`html.dark` bật/tắt đúng; `<h1>` dịch đúng hai chiều VI↔EN, `0` `pageerror`) |

> **Tổng kết lỗi phát hiện & đã sửa trong lượt QA + Pre-Push Audit Phase 5:**
> - **Đã sửa (Pre-Push):** `next.config.mjs` đổi `Permissions-Policy` từ `microphone=()` → `microphone=(self)` để không chặn micro của tính năng *Đăng bán bằng giọng nói* (Phase 3) trên web thật; cập nhật `src/app/sitemap.ts` bổ sung các trang công khai mới (`/sourcing`, `/seasons`, `/prices`, `/economics`, `/logistics`, `/ai`, `/carbon`, `/demands`, `/organizations`, `/knowledge`, `/developers`).
> - Không có lỗi chức năng/giao diện/liên kết/bản dịch và không cần sửa SQL migration trong Phase 5.

> *Ghi chú nhỏ về i18n audit:* Khi quét không phân biệt hoa–thường có 10 cặp hợp lệ khác chữ hoa/thường (ví dụ `"sản phẩm"` / `"products"` và `"Sản phẩm"` / `"Products"`, `"còn"` / `"left"` và `"Còn"` / `"Available"`). Đã xác nhận lại bằng `StringComparer.Ordinal`: **`0` khóa trùng lặp trong JavaScript/TypeScript**.

---

## 3. Ma trận kiểm thử 17 lĩnh vực nghiệp vụ

| # | Lĩnh vực | Mức xác minh | Bằng chứng kiểm thử | Chưa xác minh trên hạ tầng live |
| --- | --- | --- | --- | --- |
| 1 | **Authentication** | Unit + SSR | `tests/unit/auth.test.ts` (13), `tests/unit/password-breach.test.ts` (3), Playwright redirect `4/4` | Luồng email thật / Supabase Auth live / Google OAuth |
| 2 | **Authorization / RLS** | SQL PGlite | `tests/sql/rls.test.ts` (20), `organizations-b2b.test.ts` (4), `enterprise-advisors.test.ts` (3) | Xác nhận Advisors trên Staging sau khi áp 3 migration mới |
| 3 | **Marketplace B2B** | SQL + Unit + UI | `phase1-stability.test.ts` (A02/A03/A04/A07), Playwright `/browse` (`3/3`) | Kiểm thử trực quan với ảnh listing thật trên Staging |
| 4 | **Giỏ hàng (Cart)** | Unit + UI | `carbon-format-cart.test.ts` (10), `phase1-stability.test.ts` (`ownerId` v3), Playwright `/cart` | — |
| 5 | **COD & Idempotency** | SQL + Unit | `phase1-stability.test.ts` (`order_idempotency_keys`, `2.000×100→150.000 đ`), `settlement.test.ts` (19) | `pg16-races.cjs` trên PG16 đa kết nối; đặt đơn COD E2E trên Staging |
| 6 | **Quản lý đơn hàng** | SQL + UI | `orders.test.ts` (13), `settlement.test.ts` (19), `upsertShipment` UI | E2E đơn hàng đầy đủ với dữ liệu thật trên Staging |
| 7 | **Tồn kho & Đồng thời** | SQL PGlite | `orders.test.ts`, `phase1-stability.test.ts`, `phase3-innovation.test.ts` | **`tests/sql/pg16-races.cjs` (máy cục bộ thiếu `pg_ctl`)** |
| 8 | **Chat Realtime** | SQL PGlite | `rfq-messaging.test.ts` (3) — cô lập tuyệt đối tin nhắn giữa các bên | Kênh WebSocket Supabase Realtime giữa 2 trình duyệt live |
| 9 | **RFQ & Thương lượng** | SQL PGlite | `rfq-messaging.test.ts` (`accept_rfq_and_create_order`, chặn convert trùng) | Thao tác E2E trên Staging |
| 10 | **Ghép nối cung–cầu** | Unit + UI | `phase3-innovation.test.ts` (7), Playwright `/sourcing` (`3/3` + VI/EN/Dark) | Ghép nối trên tập tin đăng thật Staging |
| 11 | **Gom hàng đa nông hộ** | Unit + SQL PGlite | `phase3-innovation.test.ts` (`save_consolidation_plan`, `DUPLICATE_ALLOCATION`, `shortfall_kg`) | Áp migration Phase 3 lên Staging |
| 12 | **Logistics (`kg + m³ + đa điểm`)** | Unit + SQL + UI | `logistics-estimator.test.ts` (4), `phase3-innovation.test.ts`, Playwright `/logistics` (`3/3`, Hoàng Sa/Trường Sa) | So khớp cước với đơn vị vận tải thực tế |
| 13 | **AI Agricultural Intelligence** | Unit + UI | `ai-provider.test.ts` (4), `phase1-stability.test.ts` (nén 300 KB/1 MB/4 MB), Playwright `/ai` | Gọi Gemini live với ảnh điện thoại thật; **micro vật lý** cho Voice-to-listing |
| 14 | **QR Digital Material Passport** | SQL PGlite | `logistics-passport.test.ts` (3), `phase4-business-esg.test.ts` (cân bằng khối lượng + ẩn vận đơn công khai) | Quét QR bằng camera điện thoại trên URL Staging |
| 15 | **Carbon ESG & 4 định dạng** | Unit + SQL + UI | `carbon-esg.test.ts` (2), `carbon-report.test.ts` (2), `phase4-business-esg.test.ts` (chống trùng, điều chỉnh bất biến, Excel `.xls`/CSV/JSON/PDF), Playwright `/carbon` | Mở file `.xls` trực tiếp bằng MS Excel / Google Sheets sau khi xuất dữ liệu thật |
| 16 | **Admin Dashboard & Đối soát** | SQL + Auth | `admin-queue.test.ts` (3), `settlement.test.ts` (19), Playwright `/admin` → `/login` | Đăng nhập admin thực trên Staging |
| 17 | **Responsive UI, i18n & Map** | Playwright + Audit | `57/57` public, `6/6` map sovereignty, `2/2` Dark/VI-EN, `1.485` khóa i18n, `0` link gãy | Kiểm tra trên thiết bị iOS Safari / Android Chrome vật lý |

---

## 4. Danh sách 19 route công khai đã quét Playwright

`/`, `/browse`, `/browse?view=map`, `/sourcing`, `/seasons`, `/prices`, `/economics`, `/logistics`, `/ai`, `/carbon`, `/phuong-phap-tinh`, `/cart`, `/demands`, `/organizations`, `/knowledge`, `/developers`, `/leaderboard`, `/login`, `/register` (mỗi route kiểm tra tại `1440×900`, `768×1024`, `390×844`).

4 route chuyển hướng bảo vệ: `/dashboard`, `/farmer/create`, `/checkout`, `/admin` (đều về `/login` với HTTP `200`).

---

## 5. Giới hạn & các hạng mục CHƯA xác minh trên hạ tầng thật

Báo cáo này **không** tuyên bố đã hoàn thành các kiểm chứng đòi hỏi hạ tầng ngoài phạm vi cục bộ:

1. **Chưa áp 3 migration mới lên Supabase live:**
   - `20261229000100_phase1_stability.sql`
   - `20261229000200_phase3_innovation.sql`
   - `20261229000300_phase4_business_esg.sql`
   *(Cần áp tuần tự trên Staging `dfuvvoyslrpzmekncumo` trước khi lên Production `anawrcyvbzqpmqydnylw`.)*
2. **Chưa chạy `tests/sql/pg16-races.cjs` cục bộ:** máy hiện tại không cài PostgreSQL 16 Server (`pg_ctl`); đã thay thế một phần bằng kiểm thử SQL trên PGlite, bắt buộc chạy lại `pg16-races.cjs` trên CI/Staging có PostgreSQL 16.
3. **Chưa E2E với dữ liệu/dịch vụ live:** Supabase Auth/Storage/Realtime, Gemini API với ảnh chụp thực tế `300 KB / 1 MB / 4 MB`, micro vật lý Web Speech API trên trình duyệt di động thật, và Upstash Redis logs thực tế.
4. **Thanh toán trực tuyến đang chủ động hoãn:** `PAYMENT_PROVIDER=none` (COD-only); chưa chạy PayOS Sandbox hoặc giao dịch ngân hàng thật.
5. **Báo cáo Carbon ESG & AI giữ cam kết minh bạch:** Chưa có kiểm định tín chỉ carbon độc lập (MRV/Verra/Gold Standard) và chưa benchmark độ chính xác AI trên bộ ảnh lớn có nhãn.

---

## 6. Kết luận sẵn sàng

- **Cấp mã nguồn & trình diễn cục bộ:** **SẴN SÀNG (`GO` cho rà soát trước Staging & trình diễn dự thi theo `DEMO_SCRIPT.md`).**
- **Triển khai Production trực tiếp:** **CHỜ DUYỆT (`HOLD` cho đến khi hoàn thành Gate 1–3 trong `docs/PRODUCTION_CHECKLIST.md`).**
