# AgriCycle — Tiến độ nâng cấp dự án

> **Tài liệu tiến độ chính thức hiện tại (chương trình Phase 0 → Phase 9):** xem [`docs/AGRICYCLE_PROGRESS.md`](docs/AGRICYCLE_PROGRESS.md).

Cập nhật lần cuối: **2027-01-01** · Baseline trước nâng cấp: `main` @ `7ee437a` · Nhánh hoàn tất Phase 3: **`feature/p3-b2b-marketplace` → `main`**.

## Tóm tắt nhanh
- **Đã triển khai trên Production (`main`, COD-only):** Toàn bộ **24 migration SQL** (**`59/59` bảng bật RLS**), bản đồ Esri giữ nguyên `VIETNAM_MAX_BOUNDS` và nhãn **Quần đảo Hoàng Sa (Việt Nam)** & **Quần đảo Trường Sa (Việt Nam)**, đồng bộ `/demands` vs `/ai`, danh mục **34 tỉnh/thành (`NQ-202-2025-QH15`)**, chuẩn hóa đơn vị trên `/logistics` (gồm forward-fix `QA1-FIX-03`), pháp lý `2026.1-draft` (`91/2025/QH15`, `356/2025/NĐ-CP`), phiếu cân/đối soát COD/tranh chấp SLA 72h và năng lực B2B (thông số chất lượng, kế hoạch thu mua, hợp đồng cung ứng, xác minh pháp nhân, xuất CSV chống formula injection).
- **Chương trình kiểm toán & nâng cấp Phase 0 → 9:**
  - **Phase 0 (Kiểm kê, tái hiện lỗi & Nghiệm thu 0):** ✅ **`GO`** — xem [`docs/acceptance/PHASE-00-ACCEPTANCE.md`](docs/acceptance/PHASE-00-ACCEPTANCE.md).
  - **Phase 1 (Chuẩn hóa dữ liệu, bảo mật & pháp lý):** ✅ **`GO` — Đã nghiệm thu & triển khai Production** (`36/36` `201/201` test PASS, `0` audit vuln, `50/50` RLS, `ERROR_COUNT=0`) — xem [`docs/acceptance/PHASE-01-ACCEPTANCE.md`](docs/acceptance/PHASE-01-ACCEPTANCE.md).
  - **Phase 2 (Giao dịch, đơn hàng & đối soát):** ✅ **`GO` — Đã nghiệm thu & triển khai Production (COD-only)** (`37/37` `207/207` test PASS, `0` audit vuln, `54/54` RLS, `ERROR_COUNT=0`) — xem [`docs/acceptance/PHASE-02-ACCEPTANCE.md`](docs/acceptance/PHASE-02-ACCEPTANCE.md).
  - **Phase 3 (Marketplace B2B & dashboard doanh nghiệp):** ✅ **`GO` — Đã nghiệm thu & triển khai Production (COD-only)** (`39/39` `214/214` test PASS, `0` audit vuln, `59/59` RLS, `ERROR_COUNT=0`) — xem [`docs/acceptance/PHASE-03-ACCEPTANCE.md`](docs/acceptance/PHASE-03-ACCEPTANCE.md).
  - **Phase 4 → 9:** Đang tiếp tục thực hiện tuần tự từng phase + nghiệm thu đạt `GO`.
- **Bộ tài liệu chuẩn Phase 0:** `docs/ARCHITECTURE.md`, `docs/FEATURE_MATRIX.md`, `docs/KNOWN_ISSUES.md`, `docs/BASELINE_TEST_REPORT.md`, `docs/IMPLEMENTATION_ROADMAP.md`, `docs/AGRICYCLE_PROGRESS.md`.
