# AgriCycle — Tiến độ chương trình Phase 0 → Phase 9

> Cập nhật: **2027-01-02** · Nhánh hiện tại: **`feature/p9-commercial-pilot-scale`** → **`main`** (từ nền Phase 8 @ **`36606dd`**).  
> Quy tắc: Làm tuần tự từng Phase (`0` → `9`), sau mỗi Phase chạy đúng prompt **Nghiệm thu Phase X** (`GO`) mới chuyển sang Phase kế tiếp.

---

## 1. Bảng tiến độ tổng thể

| Phase | Tên | Nhánh / Commit | Trạng thái | Ghi chú |
|---|---|---|---|---|
| **Phase 0** | Kiểm kê toàn hệ thống & tái hiện lỗi | `feature/p0-baseline-audit` (từ `7ee437a`) | **GO — Đã nghiệm thu Phase 0** | Xem `docs/acceptance/PHASE-00-ACCEPTANCE.md` (`10/10` tiêu chí gate PASS; `0` lỗi console/network live) |
| **Phase 1** | Chuẩn hóa dữ liệu, bảo mật & pháp lý | `feature/p1-data-security-legal` → `main` | **GO — Đã nghiệm thu & triển khai Production** | Migration #21 (`20270101000100`) đã áp trên Staging & Prod (`50/50` RLS, `ERROR_COUNT=0`); `36/36` (`201/201`) tests PASS, `0` audit vuln, xem `docs/acceptance/PHASE-01-ACCEPTANCE.md` |
| **Phase 2** | Giao dịch, đơn hàng & thanh toán | `feature/p2-transactions-disputes` → `main` | **GO — Đã nghiệm thu & triển khai Production (COD-only)** | Migration #23 (`20270102000100`) đã áp Staging & Prod (`54/54` RLS, `ERROR_COUNT=0`); `37/37` (`207/207`) tests PASS, `0` audit vuln, xem `docs/acceptance/PHASE-02-ACCEPTANCE.md` |
| **Phase 3** | Marketplace B2B & dashboard doanh nghiệp | `feature/p3-b2b-marketplace` → `main` | **GO — Đã nghiệm thu & triển khai Production (COD-only)** | Migration #24 (`20270103000100`) đã áp Staging & Prod (`59/59` RLS, `ERROR_COUNT=0`); `39/39` (`214/214`) tests PASS, `0` audit vuln, xem `docs/acceptance/PHASE-03-ACCEPTANCE.md` |
| **Phase 4** | Logistics, kho & điểm tập kết | `feature/p4-logistics-hubs-dispatch` → `main` | **GO — Đã nghiệm thu & triển khai Production** | Migration #25 (`20270104000100`) đã áp Staging & Prod (`68/68` RLS, `ERROR_COUNT=0`); `41/41` (`220/220`) tests PASS, `0` audit vuln, xem `docs/acceptance/PHASE-04-ACCEPTANCE.md` |
| **Phase 5** | AI & dữ liệu thị trường | `feature/p5-ai-market-data` → `main` | **GO — Đã nghiệm thu & triển khai Production** | Migration #26 (`20270105000100`) đã áp Staging & Prod (`70/70` RLS, `ERROR_COUNT=0`); guardrails + EXIF strip + market stats/backtest PASS, xem `docs/acceptance/PHASE-05-ACCEPTANCE.md` |
| **Phase 6** | Carbon, ESG & truy xuất nguồn gốc | `feature/p6-carbon-esg-traceability` → `main` | **GO — Đã nghiệm thu & triển khai Production** | Migration #27 (`20270106000100`) đã áp Staging & Prod (`73/73` RLS, `ERROR_COUNT=0`); split/merge conservation, QR revoke, evidence audit & ESG bundle PASS, xem `docs/acceptance/PHASE-06-ACCEPTANCE.md` |
| **Phase 7** | UI/UX, mobile & thương hiệu | `feature/p7-ui-ux-mobile-pwa` → `main` | **GO — Đã nghiệm thu & triển khai Production** | Đóng `BUG-014` (`/carbon` mobile `532px` → `390px`), PWA `sw.js` tĩnh công khai, offline banner, `prefers-reduced-motion`, SEO private `noindex`, xem `docs/acceptance/PHASE-07-ACCEPTANCE.md` |
| **Phase 8** | Kiểm thử, hiệu năng & phát hành | `feature/p8-release-ops-hardening` → `main` | **GO — Đã nghiệm thu & triển khai Production** | Log redaction, `/healthz` `x-request-id`, restore drill 27 migration, latency baseline thật, đóng `BUG-010`, xem `docs/acceptance/PHASE-08-ACCEPTANCE.md` |
| **Phase 9** | Thương mại hóa, đối tác & mở rộng | `feature/p9-commercial-pilot-scale` → `main` | **GO — Đã nghiệm thu & triển khai Production (khóa thu phí/billing)** | Migration #28 (`20270109000100`, `79/79` RLS); fee/plan/entitlement/API key/ticket SLA & KPI engine, `docs/PILOT_PLAN.md`, `COMMERCIAL_MODEL.md`, `KPI_DICTIONARY.md`, `PARTNER_ONBOARDING.md`, `SCALE_ROADMAP.md`, xem `docs/acceptance/PHASE-09-ACCEPTANCE.md` |

---

## 2. Tóm tắt Phase 0

### Đã hoàn thành (kể cả Nghiệm thu Phase 0)
- Khảo sát đầy đủ repo: **53 `page.tsx`**, **12 `route.ts`**, **21 `actions.ts`**, **13 domain modules**, **20 migrations SQL**, **46 bảng `public` (46/46 bật RLS)**.
- Xác minh chỉ đọc trên Production (`https://agricycle-vn.vercel.app/` / `anawrcyvbzqpmqydnylw`) và Staging (`dfuvvoyslrpzmekncumo`).
- **Cập nhật quan trọng từ Nghiệm thu Phase 0 (`2026-12-31 15:54 UTC`):** Sau khi chủ dự án tắt `Confirm email`, **`auth.users = 12/12` confirmed, `public.users = 12`, `3` user mới trong 48h gần nhất, `0` lỗi auth trong 24h** → hạ `BUG-001` từ P0 xuống P1 (chỉ còn kiểm tra tắt `Enable Custom SMTP` cho `/forgot-password` và thông báo lỗi đăng ký rõ ràng).
- Truy nguyên chính xác nguyên nhân gốc của **`BUG-002`** (`anon` thiếu `EXECUTE` trên `public.is_org_member(uuid)` + `/demands` bỏ qua `error`).
- Quét trình duyệt chỉ đọc **24 lượt** (`12` route × Desktop `1440×900` + Mobile `390×844`): **`24/24` HTTP `200`, `0` console error, `0` `pageerror`, `0` failed request**, Hoàng Sa & Trường Sa hiển thị đủ trên 3 bản đồ; phát hiện **`BUG-014`** (`/carbon` mobile tràn ngang `532px/390px`) và **`BUG-013`** (`README.md` ghi Next.js 14).
- Xuất đủ bộ tài liệu chuẩn + báo cáo nghiệm thu `docs/acceptance/PHASE-00-ACCEPTANCE.md` (**kết luận: `GO` cho Phase 0**).

### Chưa chạy / Blockers / Giả định
- **Cần chủ dự án kiểm tra thêm (`BUG-001` P1):** Tắt `Enable Custom SMTP` (hoặc cấp App Password Gmail 16 ký tự) trên Supabase `anawrcyvbzqpmqydnylw` để đảm bảo `/forgot-password` không bị lỗi `535`.
- **NOT RUN:** `e2e/staging-smoke.spec.ts` (thiếu `E2E_STAGING_EMAIL` / `E2E_STAGING_PASSWORD` trong shell local), `bash tests/sql/concurrency.sh` (PG16 concurrency để CI/Phase 2 xác nhận lại).
- **Rủi ro môi trường:** Local chạy Node `v26.13.1` trong khi CI chạy Node `22`. Chạy `npm run build` song song với `lint`/`typecheck`/`next dev` gây xung đột `.next/types`.
- **Giả định:** Giữ `PAYMENT_PROVIDER=none` (COD-only), không thay đổi `main`, không triển khai hay ghi dữ liệu lên Staging/Production trong Phase 0.

---

## 2.5. Tóm tắt Phase 1 (đã nghiệm thu `GO` & áp Migration #21 lên Staging + Production)
- **`1.1` Nhu cầu & AI (`BUG-002`):** Thêm `buyer_demands.visibility` (`public | org_only | private`), tách RLS `demands_select_public` (khách `anon` không còn gọi `is_org_member`) & `demands_select_member`, lọc hạn theo `Asia/Ho_Chi_Minh`, đồng bộ `get_market_price_reference()`, bắt `error` trên `/demands` (không nuốt lỗi).
- **`1.2` Địa giới 34 tỉnh/thành (`BUG-003`):** Bảng `admin_regions` (`34` đơn vị `NQ-202-2025-QH15`), `admin_region_aliases`, cột `region_original` / `province_code` / `region_resolution_status` trên `listings`, `resolve_vietnam_region()`, `backfill_listing_regions()` (không ghi đè `manual_confirmed`, giữ `"tây nguyên"` là `ambiguous`), `confirm_listing_region()`, mở rộng tìm kiếm `/browse` theo tên cũ & mới (`src/lib/queries.ts`, `src/lib/vietnam-places.ts`).
- **`1.3` Đơn vị & tồn kho (`BUG-004`):** Chuẩn hóa thêm `cuộn`, `m³`; cột `unit_weight_kg_override`, `conversion_source`, `weight_precision`; RPC `listing_unit_weight_kg(uuid)` (`security definer` lọc `active`/owner/admin); viết `src/lib/inventory.ts` và sửa `/logistics` tách rõ khối lượng quy đổi kg/tấn với tồn theo từng đơn vị gốc (không cộng lẫn `kg/bó/bao`).
- **`1.4` Bảo mật & MFA (`BUG-001`, `BUG-009`):** `npm audit fix --legacy-peer-deps` (`2 moderate` → **`0 vulnerabilities`**); tách `src/lib/auth-errors.ts` phân loại lỗi đăng ký an toàn (không lộ secret/PII); thêm `src/lib/admin-mfa.ts` + trạng thái `REQUIRE_ADMIN_MFA` tại `/admin/system`.
- **`1.5` & `1.6` Quyền riêng tư & Pháp lý (`BUG-006`):** Cập nhật `/privacy` & `/terms` (`2026.1-draft`) viện dẫn **Luật 91/2025/QH15** và **Nghị định 356/2025/NĐ-CP** (rà soát `2027-01-01`), thay OSM France bằng **Esri ArcGIS**, bổ sung **Gemini AI**, **Upstash Redis/KV**, **Nominatim**, **HIBP k-anonymity**; thêm bảng `policy_consents` (immutable, cho phép cascade delete khi dọn user) và `privacy_requests` (SLA 2 ngày / 15 ngày) kèm UI tại `/profile`.
- **Tài liệu bàn giao Phase 1:** `docs/DATA_DICTIONARY.md`, `docs/SECURITY_REVIEW.md`, `docs/PRIVACY_DATA_MAP.md`, `docs/MIGRATION_PLAN.md`; cập nhật `README.md` (`BUG-013`).
- **Kiểm thử Nghiệm thu Phase 1:** `i18n` `1587` key (`0` dup), `lint` `0`, `typecheck` `0`, `test:sql` **`18/18` (`104/104`)**, `npm test` **`36/36` file / `201/201` ca PASS (`34.81s`)**, `build` sạch **`55/55`**, `local-http.cjs` **`8/8` PASS**, `npm audit` **`0 vulnerabilities`**.
- **Xác minh DB Staging & Production:** Migration #21 đã áp và ghi `schema_migrations` trên cả Staging (`dfuvvoyslrpzmekncumo`, `50/50` RLS, `ERROR_COUNT=0`) lẫn Production (`anawrcyvbzqpmqydnylw`, `50/50` RLS, `3/3` triggers, `ERROR_COUNT=0`, `listings=12`, `demands=2`, `users=14`, `orders=10`, `carbon_ledger=8`, `region_breakdown={"ambiguous":2,"canonical":6,"mapped_from_former":4}`, `market_ref.open_demands_scope='public_active'`).
- **Tài liệu nghiệm thu:** `docs/acceptance/PHASE-01-ACCEPTANCE.md` (**`GO` cho Phase 1**, giữ lưu ý kiểm tra `Enable Custom SMTP` cho `/forgot-password` và luật sư duyệt cuối `2026.1-draft`).

## 3. Thứ tự 28 migration SQL hiện có (đã áp đủ 28/28 lên Staging & Prod)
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
21. **`20270101000100_phase1_data_security_legal.sql`** *(Phase 1 — đã áp Staging & Prod)*
22. **`20270101000200_phase1_listings_column_grants.sql`** *(Phase 1 forward-fix `QA1-FIX-03` — đã áp Staging & Prod)*
23. **`20270102000100_phase2_transactions_disputes.sql`** *(Phase 2: phiếu cân, đối soát COD, khiếu nại SLA 72h — đã áp Staging & Prod)*
24. **`20270103000100_phase3_b2b_marketplace.sql`** *(Phase 3: thông số chất lượng, tìm kiếm đã lưu, kế hoạch thu mua, hợp đồng cung ứng, hồ sơ xác minh tổ chức — đã áp Staging & Prod)*
25. **`20270104000100_phase4_logistics_hubs_dispatch.sql`** *(Phase 4: đối tác vận tải, phương tiện, tồn kho/lịch hẹn điểm tập kết, báo giá cước, điều phối chuyến & POD chống trùng — đã áp Staging & Prod)*
26. **`20270105000100_phase5_ai_market_prefs.sql`** *(Phase 5: tùy chọn tắt cảnh báo thị trường & nhật ký đánh giá AI chỉ admin — đã áp Staging & Prod)*
27. **`20270106000100_phase6_carbon_passport_evidence.sql`** *(Phase 6: bảo toàn khối lượng split/merge, thu hồi QR, bằng chứng carbon & audit bất biến — đã áp Staging & Prod)*
28. **`20270109000100_phase9_commercial_plans_tickets.sql`** *(Phase 9: ticket hỗ trợ SLA, cấu hình phí phiên bản hóa, gói SaaS, entitlement & API key băm SHA-256 — đã áp Staging & Prod, `79/79` RLS, `ERROR_COUNT=0`, khóa thu phí/billing thật)*

---

## 4. Biến môi trường (CHỈ ghi TÊN biến)
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL`, `RESEND_API_KEY`, `EMAIL_FROM`, `PAYMENT_PROVIDER`, `PAYMENT_WEBHOOK_SECRET`, `PAYOS_CLIENT_ID`, `PAYOS_API_KEY`, `PAYOS_CHECKSUM_KEY`, `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`, `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED`, `NEXT_PUBLIC_OPERATOR_NAME`, `NEXT_PUBLIC_CONTACT_EMAIL`, `NEXT_PUBLIC_CONTACT_PHONE`, `NEXT_PUBLIC_CONTACT_ADDRESS`, `NEXT_PUBLIC_SENTRY_DSN`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `KV_REST_API_URL`, `KV_REST_API_TOKEN`, `AI_PROVIDER`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `OPENAI_API_KEY`, `OPENAI_MODEL`, `REQUIRE_ADMIN_MFA`, `E2E_BASE_URL`, `E2E_STAGING_EMAIL`, `E2E_STAGING_PASSWORD`.

---

## 5. Hướng dẫn kiểm tra thủ công nhanh (Smoke Test Phase 0)
- **Khách** mở `https://agricycle-vn.vercel.app/healthz` → thấy `{"ok":true,"db":"up"}`.
- **Khách** mở `/demands` → hiện đang báo *"Chưa có nhu cầu thu mua nào"* (xác nhận lỗi `BUG-002`); mở `/ai` → thấy thống kê nhu cầu đang mở = `2`.
- **Khách** mở `/logistics` → thấy bảng mật độ có tiêu đề *"Tổng tồn kho (đơn vị)"* (xác nhận lỗi `BUG-004`).
- **Khách** mở `/browse` → thấy vùng `tây nguyên`, `Long An`, `Tiền Giang`, `Bến Tre` (xác nhận `BUG-003`).
- **Khách** mở `/privacy` → thấy `Nghị định 13/2023/NĐ-CP` và `OpenStreetMap France` (xác nhận `BUG-006`).
- **Khách** mở `/browse?view=map` → kiểm tra hiển thị giới hạn Việt Nam và đủ nhãn **Quần đảo Hoàng Sa (Việt Nam)** & **Quần đảo Trường Sa (Việt Nam)**.
