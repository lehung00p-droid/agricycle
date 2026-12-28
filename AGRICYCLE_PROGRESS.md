# AgriCycle — Tiến độ nâng cấp dự án

Cập nhật lần cuối: **2026-12-29**

| Giai đoạn | Nội dung chính | Trạng thái | Ghi chú / Nhánh |
| --- | --- | --- | --- |
| **Phase 0** | Kiểm toán độc lập tại commit `18a5563` | ✅ Hoàn thành | Đã lưu toàn bộ 23 tài liệu tại `docs/audit/` |
| **Phase 1** | Sửa lỗi & ổn định hệ thống (`A01`–`A09` + cô lập giỏ hàng theo user) | ✅ Hoàn thành (chờ duyệt) | Nhánh `feature/phase-1-stability` (`74a3b74`); migration `20261229000100_phase1_stability.sql` **chưa áp lên Supabase thật** |
| **Phase 2** | Nâng cấp giao diện & trải nghiệm người dùng (UI/UX, Light/Dark, VI/EN, Print PDF, Skeleton, Playwright QA) | ✅ Hoàn thành (chờ duyệt) | Nhánh `feature/phase-2-ui-ux` (`de6d376`); không sửa DB migration; `30/30` Playwright PASS |
| **Phase 3** | Tính năng sáng tạo (giọng nói đăng bán, ghép cung–cầu, gom hàng nhiều nông hộ, TCO, logistics tải trọng+thể tích+đa điểm, bản đồ mùa vụ) | ✅ Hoàn thành (chờ duyệt) | Nhánh `feature/phase-3-innovation` (`351d860`); migration `20261229000200_phase3_innovation.sql` **chưa áp lên Supabase thật** |
| **Phase 4** | Bảng giá phụ phẩm (`/prices`), hiệu quả kinh tế (`/economics`), Carbon ESG nâng cao + Excel `.xls`, QR cân bằng khối lượng | ✅ Hoàn thành (chờ duyệt) | Nhánh `feature/phase-4-business-esg` (`a495570`); migration `20261229000300_phase4_business_esg.sql` **chưa áp lên Supabase thật**; `187/187` tests, `15/15` Playwright PASS |
| **Phase 5** | QA tổng thể, kiểm thử Playwright (`63` lượt + `6` kiểm tra chủ quyền bản đồ), audit i18n/link & bộ 5 tài liệu dự thi | ✅ Hoàn thành (chờ duyệt merge/deploy) | Nhánh `feature/phase-5-competition-ready`; `lint`/`typecheck`/`audit` `0` lỗi, `33/33` (`187/187`) Vitest, `build` `55/55` (`53` page routes), `8/8` `local-http`, `57/57` public + `6/6` map + `4/4` auth + `2/2` interactive Playwright PASS |

## Bộ tài liệu dự thi & bàn giao (Phase 5)
- `docs/FINAL_QA_REPORT.md` — Báo cáo kiểm thử 17 lĩnh vực và các giới hạn chưa xác minh trên live.
- `docs/DEMO_SCRIPT.md` — Kịch bản demo 9 bước (~6–7 phút) dùng dữ liệu cô lập `supabase/seed_demo.sql`.
- `docs/COMPETITION_PRESENTATION.md` — Đề cương thuyết trình 12 slide.
- `docs/JUDGE_QA.md` — 12 câu hỏi khó từ ban giám khảo kèm trả lời trung thực.
- `docs/PRODUCTION_CHECKLIST.md` — Quy trình triển khai Staging → Production (3 migration mới tuần tự, tên biến môi trường, rollback).

## Thứ tự 3 migration cộng thêm (CHƯA áp lên Supabase thật)
1. `supabase/migrations/20261229000100_phase1_stability.sql`
2. `supabase/migrations/20261229000200_phase3_innovation.sql`
3. `supabase/migrations/20261229000300_phase4_business_esg.sql`

## Nguyên tắc bảo toàn xuyên suốt
- Không sửa `main` (`18a5563`), không push/merge/deploy Production hay áp migration lên DB thật khi chưa có phê duyệt rõ ràng.
- Bảo toàn `VIETNAM_MAX_BOUNDS`, lớp phủ chủ quyền **Quần đảo Hoàng Sa (Việt Nam)** & **Quần đảo Trường Sa (Việt Nam)**, danh mục **34 tỉnh/thành sau sáp nhập (`Nghị quyết 202/2025/QH15`)**, và `PAYMENT_PROVIDER=none` (COD-only).
