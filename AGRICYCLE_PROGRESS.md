# AgriCycle — Tiến độ nâng cấp dự án

> **Tài liệu tiến độ chính thức hiện tại (chương trình Phase 0 → Phase 9):** xem [`docs/AGRICYCLE_PROGRESS.md`](docs/AGRICYCLE_PROGRESS.md).

Cập nhật lần cuối: **2027-01-01** · Baseline trước nâng cấp: `main` @ `7ee437a` · Nhánh hoàn tất Phase 5: **`feature/p5-ai-market-data` → `main`**.

## Tóm tắt nhanh
- **Đã triển khai trên Production (`main`, COD-only):** Toàn bộ **26 migration SQL** (**`70/70` bảng bật RLS**), bản đồ Esri giữ nguyên `VIETNAM_MAX_BOUNDS` và nhãn **Quần đảo Hoàng Sa (Việt Nam)** & **Quần đảo Trường Sa (Việt Nam)**, đồng bộ `/demands` vs `/ai`, danh mục **34 tỉnh/thành**, pháp lý `2026.1-draft`, giao dịch/đối soát COD/tranh chấp SLA 72h, B2B, đối tác vận tải/hub/routing fallback/POD, AI guardrails/bóc EXIF/đánh giá tiếng Việt, thống kê giá & dự báo mùa vụ có backtest.
- **Chương trình kiểm toán & nâng cấp Phase 0 → 9:**
  - **Phase 0 → Phase 4:** ✅ **`GO`** (đã triển khai & xác minh live trên Production).
  - **Phase 5 (AI & dữ liệu thị trường):** ✅ **`GO` — Đã nghiệm thu & triển khai Production** (`70/70` RLS, `ERROR_COUNT=0`) — xem [`docs/acceptance/PHASE-05-ACCEPTANCE.md`](docs/acceptance/PHASE-05-ACCEPTANCE.md).
  - **Phase 6 → 9:** Đang tiếp tục thực hiện tuần tự từng phase + nghiệm thu đạt `GO`.
- **Bộ tài liệu chuẩn Phase 0:** `docs/ARCHITECTURE.md`, `docs/FEATURE_MATRIX.md`, `docs/KNOWN_ISSUES.md`, `docs/BASELINE_TEST_REPORT.md`, `docs/IMPLEMENTATION_ROADMAP.md`, `docs/AGRICYCLE_PROGRESS.md`.
