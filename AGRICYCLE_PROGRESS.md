# AgriCycle — Tiến độ nâng cấp dự án

> **Tài liệu tiến độ chính thức hiện tại (chương trình Phase 0 → Phase 9):** xem [`docs/AGRICYCLE_PROGRESS.md`](docs/AGRICYCLE_PROGRESS.md).

Cập nhật lần cuối: **2027-01-01** · Baseline trước nâng cấp: `main` @ `7ee437a` · Nhánh hoàn tất Phase 8: **`feature/p8-release-ops-hardening` → `main`**.

## Tóm tắt nhanh
- **Đã triển khai trên Production (`main`, COD-only):** Toàn bộ **27 migration SQL** (**`73/73` bảng bật RLS**), hoàn tất Phase 0 → Phase 8 (`GO`, đóng `BUG-010` và `BUG-014`).
- **Chương trình kiểm toán & nâng cấp Phase 0 → 9:**
  - **Phase 0 → Phase 7:** ✅ **`GO`** (đã triển khai & xác minh live trên Production).
  - **Phase 8 (Kiểm thử, hiệu năng & phát hành):** ✅ **`GO` — Đã nghiệm thu & triển khai Production** (log redaction, `x-request-id`, restore drill, baseline độ trễ thật, runbook & rollback plan) — xem [`docs/acceptance/PHASE-08-ACCEPTANCE.md`](docs/acceptance/PHASE-08-ACCEPTANCE.md).
  - **Phase 9:** Bước cuối cùng!
- **Bộ tài liệu chuẩn Phase 0:** `docs/ARCHITECTURE.md`, `docs/FEATURE_MATRIX.md`, `docs/KNOWN_ISSUES.md`, `docs/BASELINE_TEST_REPORT.md`, `docs/IMPLEMENTATION_ROADMAP.md`, `docs/AGRICYCLE_PROGRESS.md`.
