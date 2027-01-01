# Báo cáo Nghiệm thu — Phase 9 (Thương mại hóa, đối tác và mở rộng)

> Ngày nghiệm thu: **2027-01-02**  
> Nguồn đối chiếu: `09-Thuong-mai-hoa-va-mo-rong.md` & `09-Nghiem-thu-Phase-9.md`  
> Nhánh kiểm định: **`feature/p9-commercial-pilot-scale`** (tách từ `main` @ **`36606dd`**)  
> Trạng thái cờ an toàn: `PAYMENT_PROVIDER=none` (COD-only), `commercial.live_charging_enabled=false`, `commercial.live_billing_enabled=false`.

## 1. Bảng truy vết yêu cầu (`9.1` → `9.7` vs `QA-09-01` → `QA-09-07`)

| ID | Tiêu chí | Ca kiểm thử | Môi trường / Role | Expected | Actual | Bằng chứng | Verdict | ID bug |
|---|---|---|---|---|---|---|---|---|
| `9.1` | Kế hoạch pilot phạm vi nhỏ Cam Lâm (rơm rạ / xoài), owner, tiêu chuẩn, điều kiện vào/ra | `QA-09-01` | Tài liệu + feature flag `pilot.cam_lam_straw_enabled` | Có quy trình rõ, ghi rõ phụ thuộc đối tác chưa ký | Đã hoàn thiện, không bịa đối tác | `docs/PILOT_PLAN.md`, Migration #28 | **PASS** | — |
| `9.2` | Onboarding, FAQ, ticket hỗ trợ, SLA & escalation có RLS + audit | `QA-09-02` | PGlite (`member`, `outsider`, `admin`) | Người ngoài bị chặn, SLA > created_at, admin leo thang ghi `admin_audit_logs` | Đạt 100% | `public.support_tickets`, `create_support_ticket`, `update_support_ticket_status`, `docs/PARTNER_ONBOARDING.md`, `tests/sql/phase9-commercial-plans-tickets.test.ts` | **PASS** | — |
| `9.3` | Mô hình phí phiên bản hóa, ưu đãi, hoàn một phần, không tự thu phí thật | `QA-09-03` | Unit + PGlite | `1.000.000 × 2% = 20.000`, miễn 100% → `0`, hoàn `250.000` → `15.000`, `chargedLive=false` | Đạt 100% | `src/modules/commercial/engine.ts`, `commercial_fee_configs`, `order_fee_snapshots`, `docs/COMMERCIAL_MODEL.md`, `tests/unit/phase9-commercial-kpi.test.ts` | **PASS** | — |
| `9.4` | Gói doanh nghiệp, entitlement server, quota API key, revoke, hết hạn không mất dữ liệu | `QA-09-04` | PGlite (`owner`, `member`, `outsider`, `admin`) | Hết trial tự rơi về `free`, chặn tạo key mới, giữ nguyên dữ liệu lịch sử | Đạt 100% | `subscription_plans`, `organization_subscriptions`, `org_api_keys`, `check_org_entitlement`, `issue_org_api_key`, `revoke_org_api_key`, `tests/sql/phase9-commercial-plans-tickets.test.ts` | **PASS** | — |
| `9.5` | Từ điển KPI tách `pilot/demo/production`, khử trùng, thiếu dữ liệu báo `null` | `QA-09-05` | Unit fixture 3 đơn pilot + 1 demo + 1 duplicate | Loại đơn `demo`, khử trùng `orderId`, `GMV=1.000.000`, `liveRevenue=0`, `onTimeDeliveryRate=null` | Đạt 100% | `src/modules/commercial/engine.ts`, `docs/KPI_DICTIONARY.md`, `tests/unit/phase9-commercial-kpi.test.ts` | **PASS** | — |
| `9.6` | Tài liệu thương mại trung thực, FAQ, không bịa partner/revenue/chứng thực | `QA-09-06` | Rà soát tài liệu đối chiếu `FEATURE_MATRIX.md` | Khớp thực tế, đánh dấu phụ thuộc pháp nhân & đối tác | Đạt | `docs/PARTNER_ONBOARDING.md`, `docs/PILOT_PLAN.md` | **PASS** | — |
| `9.7` | Lộ trình scale theo latency thật Phase 8, quota, feature flags, rollback | `QA-09-07` | Đối chiếu `PERFORMANCE_REPORT.md` & `feature_flags` | Nêu rõ nút thắt `iad1` → `sin1`, ngưỡng mở rộng & rollback | Đạt | `docs/SCALE_ROADMAP.md`, `docs/ROLLBACK_PLAN.md` | **PASS** | — |

## 2. Báo cáo lỗi & kiểm tra hồi quy
- Không phát sinh lỗi hồi quy P0/P1 mới.
- **Kết quả kiểm thử cục bộ thực tế:**
  - `SECRET_PII_SCAN=CLEAN`
  - `npm run lint`: `0` lỗi / `0` cảnh báo (chỉ lưu ý `next lint` deprecated)
  - `npm run typecheck`: `0` lỗi
  - `npm run test:sql -- --maxWorkers=1`: **`25/25` file, `124/124` ca PASS**
  - `npm test -- --maxWorkers=1`: **`50/50` file, `242/242` ca PASS**
  - Clean `.next` + `npm run build`: **`57/57` trang PASS**
  - `node tests/local-http.cjs`: **`8/8` PASS**
  - `npm audit --audit-level=moderate`: **`0 vulnerabilities`**
- **Kết quả Migration #28 (`20270109000100_phase9_commercial_plans_tickets.sql`):**
  - Staging (`dfuvvoyslrpzmekncumo`): **`79/79` bảng RLS (`rls_disabled = 0`)**, `pilot_fee_ok = 1`, `safe_plans_cnt = 3`, `ERROR_COUNT = 0`, `WARN_COUNT = 3` (baseline).
  - Production (`anawrcyvbzqpmqydnylw`): **`79/79` bảng RLS (`rls_disabled = 0`)**, `listings = 12, demands = 2, users = 14, orders = 10, carbon_ledger = 8`, `pilot_fee_ok = 1`, `safe_plans_cnt = 3`, `ERROR_COUNT = 0`, `WARN_COUNT = 3` (baseline).

## 3. Hướng dẫn chủ dự án bấm thử nhanh
1. **Kiểm tra cấu hình phí & gói trên Supabase Dashboard (chỉ đọc):** Mở bảng `commercial_fee_configs` → kiểm tra `FEE-2027.1-PILOT` có `rate_bps = 200`, `waiver_pct = 100`, `live_charging_enabled = false`. Mở `subscription_plans` → kiểm tra cả 3 gói (`free`, `coop_pro`, `enterprise`) đều có `live_billing_enabled = false`. [ ] Đạt
2. **Kiểm tra feature flags:** Mở `/admin/system` (đăng nhập `admin`) → xác nhận `commercial.live_charging_enabled` = Tắt, `commercial.live_billing_enabled` = Tắt, `payments.payos_live_enabled` = Tắt, `pilot.cam_lam_straw_enabled` = Bật. [ ] Đạt
3. **Kiểm tra `/healthz` Production:** Mở `https://agricycle-vn.vercel.app/healthz` → HTTP `200`, JSON `{"ok":true,"db":"up"}`, có header `x-request-id`. [ ] Đạt
4. **Kiểm tra bản đồ chủ quyền:** Mở `/browse?view=map` và `/logistics` trên điện thoại & máy tính → giữ nguyên giới hạn Việt Nam và nhãn **Quần đảo Hoàng Sa (Việt Nam)** & **Quần đảo Trường Sa (Việt Nam)**. [ ] Đạt

## 4. Kết luận cuối
- **Kết luận: `GO` cho ứng viên kỹ thuật / staging & triển khai nền tảng Phase 9** (tiếp tục khóa thu phí thật, khóa billing thật và giữ `PAYMENT_PROVIDER=none`).
- **Quyết định còn chờ chủ dự án / đối tác ngoài:** Ký thỏa thuận pilot thực địa Cam Lâm (`BUG-007`), kiểm tra tắt `Enable Custom SMTP` cho `/forgot-password` (`BUG-001`), luật sư duyệt `2026.1-draft` (`BUG-006`), cân nhắc chuyển Vercel Region `iad1` → `sin1`, và quyết định riêng trước khi bật PayOS/thu phí/billing thật.
