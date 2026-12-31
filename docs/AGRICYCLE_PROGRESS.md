# AgriCycle — Tiến độ chương trình Phase 0 → Phase 9

> Cập nhật: **2027-01-01** · Nhánh hiện tại: **`feature/p0-baseline-audit`** (tách từ `main` @ **`7ee437a`**).  
> Quy tắc: Làm tuần tự từng Phase (`0` → `9`), sau mỗi Phase chạy đúng prompt **Nghiệm thu Phase X** (`GO`) mới chuyển sang Phase kế tiếp.

---

## 1. Bảng tiến độ tổng thể

| Phase | Tên | Nhánh / Commit | Trạng thái | Ghi chú |
|---|---|---|---|---|
| **Phase 0** | Kiểm kê toàn hệ thống & tái hiện lỗi | `feature/p0-baseline-audit` (từ `7ee437a`) | **Hoàn tất — chờ Nghiệm thu Phase 0** | Đã cập nhật đủ 6 tài liệu chuẩn, xác minh live + DB + test baseline |
| **Phase 1** | Chuẩn hóa dữ liệu, bảo mật & pháp lý | — | Chưa bắt đầu | Chờ Nghiệm thu 0 (`GO`) & chủ dự án gỡ blocker SMTP `BUG-001` |
| **Phase 2** | Giao dịch, đơn hàng & thanh toán | — | Chưa bắt đầu | — |
| **Phase 3** | Marketplace B2B & dashboard doanh nghiệp | — | Chưa bắt đầu | — |
| **Phase 4** | Logistics, kho & điểm tập kết | — | Chưa bắt đầu | — |
| **Phase 5** | AI & dữ liệu thị trường | — | Chưa bắt đầu | — |
| **Phase 6** | Carbon, ESG & truy xuất nguồn gốc | — | Chưa bắt đầu | — |
| **Phase 7** | UI/UX, mobile & thương hiệu | — | Chưa bắt đầu | — |
| **Phase 8** | Kiểm thử, hiệu năng & phát hành | — | Chưa bắt đầu | — |
| **Phase 9** | Thương mại hóa, đối tác & mở rộng | — | Chưa bắt đầu | — |

---

## 2. Tóm tắt Phase 0

### Đã hoàn thành
- Khảo sát đầy đủ repo: **53 `page.tsx`**, **12 `route.ts`**, **21 `actions.ts`**, **13 thư mục `src/modules/`**, **20 migrations SQL**, **46 bảng `public` (46/46 bật RLS)**.
- Xác minh chỉ đọc trên Production (`https://agricycle-vn.vercel.app/` / `anawrcyvbzqpmqydnylw`) và Staging (`dfuvvoyslrpzmekncumo`).
- Truy nguyên chính xác nguyên nhân gốc của **`BUG-001`** (Custom Gmail SMTP `535 5.7.8 BadCredentials` chặn đăng ký mới) và **`BUG-002`** (`anon` thiếu `EXECUTE` trên `public.is_org_member(uuid)` + `/demands` bỏ qua `error`).
- Tái hiện đầy đủ các phát hiện **`BUG-003`** (tỉnh cũ & `tây nguyên`), **`BUG-004`** (`/logistics` cộng lẫn `kg`/`bó`/`bao`), **`BUG-005`** (12/12 tin thiếu độ ẩm & tọa độ), **`BUG-006`** (`/privacy` cũ NĐ 13/2023 & ghi nhầm OSM France thay vì Esri/Gemini/Upstash/HIBP), **`BUG-007`** (các bảng vận hành trống trên Prod).
- Chạy đầy đủ baseline: `lint` PASS, `typecheck` PASS, `test` PASS (`34/34` file, `192/192` test), `build` sạch PASS (`55/55`), `playwright public.spec.ts` live read-only PASS (`10/10`), `npm audit` ghi nhận `2 moderate`.
- Xuất bộ tài liệu chuẩn:
  - `docs/ARCHITECTURE.md`
  - `docs/FEATURE_MATRIX.md`
  - `docs/KNOWN_ISSUES.md`
  - `docs/BASELINE_TEST_REPORT.md`
  - `docs/IMPLEMENTATION_ROADMAP.md`
  - `docs/AGRICYCLE_PROGRESS.md` (và đồng bộ liên kết từ `AGRICYCLE_PROGRESS.md` ở root)

### Chưa chạy / Blockers / Giả định
- **Blocker `BUG-001` (cần thao tác chủ dự án trên Supabase Dashboard `anawrcyvbzqpmqydnylw`):** tắt `Confirm email` + tắt `Enable Custom SMTP` (hoặc cấp App Password Gmail 16 ký tự hợp lệ).
- **NOT RUN:** `e2e/staging-smoke.spec.ts` (thiếu `E2E_STAGING_EMAIL` / `E2E_STAGING_PASSWORD` trong shell local), `bash tests/sql/concurrency.sh` (PG16 concurrency để CI/Phase 2 xác nhận lại).
- **Rủi ro môi trường:** Local chạy Node `v26.13.1` trong khi CI chạy Node `22`. Chạy `npm run build` song song với `lint`/`typecheck`/`next dev` gây xung đột `.next/types`.
- **Giả định:** Giữ `PAYMENT_PROVIDER=none` (COD-only), không thay đổi `main`, không triển khai hay ghi dữ liệu lên Staging/Production trong Phase 0.

---

## 3. Thứ tự 20 migration SQL hiện có (không sửa đổi ở Phase 0)
1. `20260101000000_core.sql`
2. `20260101000100_marketplace.sql`
3. `20260101000200_rls.sql`
4. `20260101000300_functions.sql`
5. `20260101000400_geo.sql`
6. `20261225000100_order_integrity.sql`
7. `20261225000200_data_integrity.sql`
8. `20261225000300_reconciliation.sql`
9. `20261225000400_listing_location.sql`
10. `20261225000500_admin_queue.sql`
11. `20261226000100_organizations_marketplace_b2b.sql`
12. `20261226000200_rfq_messaging.sql`
13. `20261226000300_logistics_passport.sql`
14. `20261226000400_ai_intelligence.sql`
15. `20261226000500_carbon_esg.sql`
16. `20261226000600_enterprise_knowledge_advisors.sql`
17. `20261227000100_fix_material_batches_rls.sql`
18. `20261229000100_phase1_stability.sql`
19. `20261229000200_phase3_innovation.sql`
20. `20261229000300_phase4_business_esg.sql`

---

## 4. Biến môi trường (CHỈ ghi TÊN biến)
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL`, `RESEND_API_KEY`, `EMAIL_FROM`, `PAYMENT_PROVIDER`, `PAYMENT_WEBHOOK_SECRET`, `PAYOS_CLIENT_ID`, `PAYOS_API_KEY`, `PAYOS_CHECKSUM_KEY`, `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`, `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED`, `NEXT_PUBLIC_OPERATOR_NAME`, `NEXT_PUBLIC_CONTACT_EMAIL`, `NEXT_PUBLIC_CONTACT_PHONE`, `NEXT_PUBLIC_CONTACT_ADDRESS`, `NEXT_PUBLIC_SENTRY_DSN`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `KV_REST_API_URL`, `KV_REST_API_TOKEN`, `AI_PROVIDER`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `OPENAI_API_KEY`, `OPENAI_MODEL`, `E2E_BASE_URL`, `E2E_STAGING_EMAIL`, `E2E_STAGING_PASSWORD`.

---

## 5. Hướng dẫn kiểm tra thủ công nhanh (Smoke Test Phase 0)
- **Khách** mở `https://agricycle-vn.vercel.app/healthz` → thấy `{"ok":true,"db":"up"}`.
- **Khách** mở `/demands` → hiện đang báo *"Chưa có nhu cầu thu mua nào"* (xác nhận lỗi `BUG-002`); mở `/ai` → thấy thống kê nhu cầu đang mở = `2`.
- **Khách** mở `/logistics` → thấy bảng mật độ có tiêu đề *"Tổng tồn kho (đơn vị)"* (xác nhận lỗi `BUG-004`).
- **Khách** mở `/browse` → thấy vùng `tây nguyên`, `Long An`, `Tiền Giang`, `Bến Tre` (xác nhận `BUG-003`).
- **Khách** mở `/privacy` → thấy `Nghị định 13/2023/NĐ-CP` và `OpenStreetMap France` (xác nhận `BUG-006`).
- **Khách** mở `/browse?view=map` → kiểm tra hiển thị giới hạn Việt Nam và đủ nhãn **Quần đảo Hoàng Sa (Việt Nam)** & **Quần đảo Trường Sa (Việt Nam)**.
