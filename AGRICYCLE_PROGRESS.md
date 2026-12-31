# AgriCycle — Tiến độ nâng cấp dự án

> **Tài liệu tiến độ chính thức hiện tại (chương trình Phase 0 → Phase 9):** xem [`docs/AGRICYCLE_PROGRESS.md`](docs/AGRICYCLE_PROGRESS.md).

Cập nhật lần cuối: **2027-01-01** · Baseline production đang chạy: `main` @ **`7ee437a`** · Nhánh làm việc hiện tại: **`feature/p0-baseline-audit`**.

## Tóm tắt nhanh
- **Đã triển khai trên Production (`7ee437a`, COD-only):** Toàn bộ 20 migration SQL (46/46 bảng bật RLS), bản đồ Esri giữ nguyên `VIETNAM_MAX_BOUNDS` và nhãn **Quần đảo Hoàng Sa (Việt Nam)** & **Quần đảo Trường Sa (Việt Nam)**, sửa kiểm giá checkout kèm idempotency, cảnh báo chưa đủ dữ liệu vận chuyển trên `/carbon`.
- **Chương trình kiểm toán & nâng cấp Phase 0 → 9:**
  - **Phase 0 (Kiểm kê, tái hiện lỗi & Nghiệm thu 0):** ✅ **`GO`** trên nhánh `feature/p0-baseline-audit` — xem [`docs/acceptance/PHASE-00-ACCEPTANCE.md`](docs/acceptance/PHASE-00-ACCEPTANCE.md).
  - **Phase 1 (Chuẩn hóa dữ liệu, bảo mật & pháp lý):** ✅ Hoàn tất mã nguồn + migration số 21 (`20270101000100`) trên nhánh **`feature/p1-data-security-legal`** (`36/36` `200/200` test PASS, `0` audit vuln) — chờ **Nghiệm thu Phase 1**.
  - **Phase 2 → 9:** Chưa bắt đầu (thực hiện tuần tự từng phase + nghiệm thu đạt `GO`).
- **Bộ tài liệu chuẩn Phase 0:** `docs/ARCHITECTURE.md`, `docs/FEATURE_MATRIX.md`, `docs/KNOWN_ISSUES.md`, `docs/BASELINE_TEST_REPORT.md`, `docs/IMPLEMENTATION_ROADMAP.md`, `docs/AGRICYCLE_PROGRESS.md`.
