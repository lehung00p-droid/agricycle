# AgriCycle — Phase 1 Stability Report (`feature/phase-1-stability`)

- **Ngày thực hiện:** 2026-12-29
- **Nhánh làm việc:** `feature/phase-1-stability` (tách từ `main` @ `18a5563`)
- **Trạng thái `main` / Production / Staging:** **KHÔNG chỉnh sửa, KHÔNG merge, KHÔNG deploy, KHÔNG áp migration lên Supabase thật.**
- **Thanh toán:** Giữ nguyên `PAYMENT_PROVIDER=none` (chỉ COD).
- **Bảo toàn bắt buộc:** `VIETNAM_MAX_BOUNDS`, lớp phủ chủ quyền **Quần đảo Hoàng Sa (Việt Nam)** & **Quần đảo Trường Sa (Việt Nam)** trong `LeafletMap`, và hệ thống **34 tỉnh/thành sau sáp nhập (`Nghị quyết 202/2025/QH15`)**.

---

## 1. Tóm tắt các hạng mục đã sửa (`A01`–`A09` + Cô lập giỏ hàng)

| Mã | Vấn đề Phase 0 | Giải pháp đã triển khai | Kiểm chứng |
| --- | --- | --- | --- |
| **A01** | Chưa có khóa chống tạo đơn trùng (`idempotency`) | Bổ sung bảng `order_idempotency_keys` (RLS bật, `revoke all`), nâng `place_order(..., p_idempotency_key default null)` với SHA-256 canonical payload + `on conflict do nothing` chặn gửi trùng đồng thời, báo `IDEMPOTENCY_CONFLICT` khi đổi payload cùng key. Phía UI (`checkout-form.tsx`) giữ nguyên `intentRef` UUID khi lỗi mạng để retry an toàn. | `tests/sql/phase1-stability.test.ts` (PASS) |
| **A02** | Giá sỉ bậc thang (`bulk_tiers`) và phí ship lệch giữa giỏ hàng, checkout và DB | Tạo engine dùng chung `src/lib/pricing.ts` (`effectiveUnitPrice`, `normalizeBulkTiers`, `quoteCartLines`) dùng số nguyên VND khớp `public.effective_unit_price`. Đồng bộ tại `cart-store.ts`, `add-to-cart.tsx`, `/browse/[id]`, `/cart`, `checkout/actions.ts` (`quoteCheckout` đọc phí ship live từ `settings`) và `checkout-form.tsx`. Kịch bản chuẩn `2.000 đ × 100` (bậc `100 → 1.500 đ`) = **`150.000 đ`**. | Unit + SQL `49 / 50 / 99 / 100` (PASS) |
| **A03** | Nhập CSV chưa siết `status`, dễ công khai nhầm dữ liệu sai hoặc bỏ qua cột lạ | `src/modules/organizations/csv.ts` + `bulk_create_listings` chuẩn hóa `lower(trim(status))` (`HIDDEN` → `hidden`), từ chối status không hợp lệ (`INVALID_LISTING_STATUS`), phát hiện & chặn `unsupportedColumns`, hỗ trợ parser `bulk_tiers` (JSON hoặc `50:1800;100:1500`), hiển thị `Sẽ công khai X tin · Lưu ẩn Y tin` trong `BulkCsvImporter`. | Unit + SQL (PASS) |
| **A04** | Giới hạn MOQ chưa đồng nhất giữa Form/CSV/Giỏ/Checkout/RFQ/DB | Thống nhất `MAX_ORDER_QTY = 100_000` tại `validation.ts`, `organizations/schemas.ts`, `cart-store.ts`, `listing-form.tsx`, migration `20261229000100_phase1_stability.sql` (`listings_moq_max_check`, `validate_bulk_tiers`, `edit_listing`, `bulk_create_listings`). Chặn đặt hàng khi `belowMoq` trên cả UI lẫn DB. | Unit + SQL (PASS) |
| **A05** | Bộ lọc `/browse` trộn lẫn tồn kho, MOQ và số lượng cần mua | Tách rõ tham số lọc trong `src/lib/queries.ts` và `src/app/browse/page.tsx`: `desiredQty` (`stock >= qty AND min_order_qty <= qty`), `minStock`, `maxMoq`, `unit` (giữ `minQty` làm alias tương thích ngược). | `typecheck` + `build` (PASS) |
| **A06** | Tải ảnh > 1 MB vào AI dễ lỗi giới hạn Server Action, kẹt trạng thái hoặc suy diễn độ ẩm | Thêm `computeTargetDimensions`, `estimateDataUrlBinaryBytes`, `compressImageFileToDataUrl` (giữ nguyên `compressImage` & `ImageError` cho `ImageUploader`), đặt `experimental.serverActions.bodySizeLimit = "3mb"` trong `next.config.mjs`, `MAX_IMAGE_DATA_URL_BYTES = 2_400_000`, bọc `try/catch/finally` đủ 4 handler trong `ai-workspace.tsx`, cập nhật prompt cấm suy diễn độ ẩm đo lường từ ảnh đơn lẻ. | Unit (300 KB / 1 MB / 4 MB + mock prompt, PASS) |
| **A07** | Form đăng/sửa tin thiếu 5 trường B2B | Nối đầy đủ `minOrderQty`, `moisturePct`, `packagingType`, `harvestWindow`, `bulkTiers` (kèm builder `+ Thêm bậc giá`) xuyên suốt `listing-form.tsx`, `farmer/actions.ts`, `farmer/listings/[id]/edit/page.tsx` và RPC `create_listing` / `edit_listing`. | SQL round-trip + `build` (PASS) |
| **A08** | Thiếu UI cho `updateOrganization()` và `upsertShipment()` | Thêm `OrgEditForm` vào `src/app/organizations/[slug]/org-controls.tsx` (mount tại `page.tsx` cho `canManage`). Tải `shipments` tại `src/app/farmer/orders/page.tsx` và bổ sung form thu gọn `"Cập nhật vận đơn"` gọi `upsertShipment()` trong `src/app/farmer/orders/item-actions.tsx`. | SQL RBAC + `build` (PASS) |
| **A09** | Test B2B trong `tests/sql/organizations-b2b.test.ts` phụ thuộc thứ tự chạy | Tách fixture độc lập trong `describe("B2B bulk CSV import, MOQ, tiered pricing & trust score")` để mọi test chạy độc lập được. | `vitest -t "imports valid rows"` (PASS) |
| **Bonus (Bảo mật phiên)** | Giỏ hàng `localStorage` có thể rò rỉ khi đổi tài khoản trên cùng thiết bị | Nâng `agricycle-cart` lên `version: 3` với `ownerId` + `syncOwner(userId)` và component `src/components/cart-session-sync.tsx` gắn trong `site-header.tsx`. | Unit (PASS) |

---

## 2. Migration mới (CHƯA áp lên Supabase Staging/Production)

- **File:** `supabase/migrations/20261229000100_phase1_stability.sql`
- **Tính chất:** Additive (không sửa 17 migration lịch sử trước đó).
- **Nội dung chính:**
  - Tạo bảng `public.order_idempotency_keys` (`rls enabled`, `revoke all from public, anon, authenticated`).
  - Thêm constraint `listings_moq_max_check check (min_order_qty <= 100000)`.
  - Cập nhật `validate_bulk_tiers`, `edit_listing`, `bulk_create_listings` (chuẩn hóa & kiểm tra nghiêm `status`, giới hạn `min_order_qty <= 100000`).
  - Tạo lại `place_order(jsonb, jsonb, text, text, text, text default null)` hỗ trợ khóa idempotency nguyên tử và giữ tương thích ngược cho caller 5 tham số.

> **Cảnh báo:** Cần áp và kiểm thử migration này trên Supabase Staging (`dfuvvoyslrpzmekncumo`) trước khi merge vào `main` và áp lên Production (`anawrcyvbzqpmqydnylw`).

---

## 3. Danh sách tệp thay đổi chính

- **Migration:** `supabase/migrations/20261229000100_phase1_stability.sql`
- **Cấu hình:** `next.config.mjs`, `tsconfig.json` (loại trừ `docs/` khỏi TypeScript scan)
- **Thư viện lõi:** `src/lib/pricing.ts`, `src/lib/image-compress.ts`, `src/lib/validation.ts`, `src/lib/action-result.ts`, `src/lib/cart-store.ts`, `src/lib/queries.ts`, `src/lib/i18n/catalog.ts`
- **Component & Trang:** `src/components/cart-session-sync.tsx`, `src/components/site-header.tsx`, `src/components/add-to-cart.tsx`, `src/components/listing-form.tsx`, `src/app/browse/page.tsx`, `src/app/browse/[id]/page.tsx`, `src/app/cart/page.tsx`, `src/app/checkout/actions.ts`, `src/app/checkout/checkout-form.tsx`, `src/app/farmer/actions.ts`, `src/app/farmer/listings/[id]/edit/page.tsx`, `src/app/farmer/orders/page.tsx`, `src/app/farmer/orders/item-actions.tsx`, `src/app/organizations/[slug]/org-controls.tsx`, `src/app/organizations/[slug]/page.tsx`, `src/app/ai/ai-workspace.tsx`
- **Modules:** `src/modules/organizations/schemas.ts`, `src/modules/organizations/csv.ts`, `src/modules/ai/schemas.ts`, `src/modules/ai/provider.ts`
- **Kiểm thử:** `tests/sql/organizations-b2b.test.ts`, `tests/sql/phase1-stability.test.ts`, `tests/unit/phase1-stability.test.ts`
- **Tài liệu:** `docs/audit/` (23 tệp báo cáo Phase 0), `docs/PHASE_1_REPORT.md`, `AGRICYCLE_PROGRESS.md`

---

## 4. Kết quả kiểm thử thực tế (Local)

| Lệnh kiểm tra | Kết quả |
| --- | --- |
| `npm run lint` | **PASS** — `0` errors, `0` warnings |
| `npm run typecheck` | **PASS** — `0` errors |
| `npx vitest run tests/sql/organizations-b2b.test.ts -t "imports valid rows"` (`A09`) | **PASS** — `1 passed \| 3 skipped` |
| `npm test -- --maxWorkers=1` (lượt cuối liền mạch) | **PASS** — `29/29` test files, `170/170` tests |
| `npm run build` (loopback env, `PAYMENT_PROVIDER=none`) | **PASS** — `51/51` routes built |
| `node tests/local-http.cjs` | **PASS** — `8/8` checks |
| `npm audit` | **PASS** — `found 0 vulnerabilities` |
| `tests/sql/pg16-races.cjs` (PostgreSQL 16 concurrency) | **CHƯA CHẠY** — máy cục bộ hiện không cài `pg_ctl` / PostgreSQL Server |

---

## 5. Giới hạn còn tồn tại (chưa xác minh trên môi trường thật)

- Chưa áp `20261229000100_phase1_stability.sql` lên Supabase Staging hoặc Production.
- Chưa chạy kiểm thử race condition đa kết nối thực trên PostgreSQL 16 (`pg_ctl` không có sẵn trong môi trường này); logic idempotency đã được kiểm chứng ở tầng PGlite.
- Chưa chạy Playwright E2E thật hoặc gọi Gemini API live với ảnh 1–4 MB sau khi nén trong trình duyệt thực (mới kiểm chứng logic nén/kích thước và prompt qua unit test + mock fetch).
- Chưa merge vào `main` và chưa deploy Vercel.
