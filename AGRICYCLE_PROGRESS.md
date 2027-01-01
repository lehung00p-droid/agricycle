# AgriCycle — Tiến độ nâng cấp dự án

> **Tài liệu tiến độ chính thức hiện tại (chương trình Phase 0 → Phase 9):** xem [`docs/AGRICYCLE_PROGRESS.md`](docs/AGRICYCLE_PROGRESS.md).

Cập nhật lần cuối: **2027-01-02** · Baseline trước nâng cấp: `main` @ `7ee437a` · Nhánh hoàn tất Phase 9: **`feature/p9-commercial-pilot-scale` → `main`**.

## Tóm tắt nhanh
- **Đã triển khai trên Production (`main`, COD-only):** Toàn bộ **28 migration SQL** (**`79/79` bảng bật RLS**), hoàn tất **Phase 0 → Phase 9 (`GO`)**, đóng `BUG-010`, `BUG-012` (code/DB/ops) và `BUG-014`.
- **Chương trình kiểm toán & nâng cấp Phase 0 → 9:**
  - **Phase 0 → Phase 8:** ✅ **`GO`** (đã triển khai & xác minh live trên Production).
  - **Phase 9 (Thương mại hóa, đối tác & mở rộng):** ✅ **`GO` — Đã nghiệm thu & triển khai Production** (ticket SLA, cấu hình phí phiên bản hóa, gói SaaS/entitlement/API key, KPI engine & bộ tài liệu pilot/scale; khóa `live_charging_enabled = false`, `live_billing_enabled = false`, `PAYMENT_PROVIDER = none`) — xem [`docs/acceptance/PHASE-09-ACCEPTANCE.md`](docs/acceptance/PHASE-09-ACCEPTANCE.md).
- **Bộ tài liệu chuẩn Phase 0:** `docs/ARCHITECTURE.md`, `docs/FEATURE_MATRIX.md`, `docs/KNOWN_ISSUES.md`, `docs/BASELINE_TEST_REPORT.md`, `docs/IMPLEMENTATION_ROADMAP.md`, `docs/AGRICYCLE_PROGRESS.md`.
