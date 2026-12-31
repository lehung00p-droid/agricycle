# Lộ trình triển khai AgriCycle — Phase 0 → Phase 9

> Cập nhật: **2027-01-01** · Baseline: **`7ee437a`** (`feature/p0-baseline-audit`).  
> Nguyên tắc: Làm **tuần tự từng phase**, mỗi phase kết thúc phải chạy đúng **Nghiệm thu Phase X** (`GO`) mới chuyển sang phase kế tiếp. Mọi migration chỉ cộng thêm (additive), bảo toàn dữ liệu hiện có, `PAYMENT_PROVIDER=none` (COD-only), `VIETNAM_MAX_BOUNDS` và lớp phủ chủ quyền **Hoàng Sa / Trường Sa (Việt Nam)**.

---

| Phase | Trọng tâm | Backlog ID xử lý | Migration dự kiến | Cổng nghiệm thu (Gate) |
|---|---|---|---|---|
| **Phase 0** | Kiểm kê toàn hệ thống, tái hiện lỗi live, chạy baseline test & lập backlog | `BUG-010` (một phần), kiểm kê `BUG-001`–`BUG-012` | Không | `00-Nghiem-thu-Phase-0.md` → GO |
| **Phase 1** | Chuẩn hóa dữ liệu, bảo mật & pháp lý (`/demands` ↔ `/ai`, địa giới 34 tỉnh + mapping cũ, đơn vị `kg/bó/bao`, `/privacy` Luật 91/2025 + NĐ 356/2025 + Esri/Gemini/Upstash/HIBP, lỗi đăng ký rõ ràng, `npm audit`) | `BUG-001`, `BUG-002`, `BUG-003`, `BUG-004`, `BUG-006`, `BUG-009` | Additive (quyền `anon`/policy `buyer_demands`, bảng mapping địa giới, version consent) | `01-Nghiem-thu-Phase-1.md` → GO |
| **Phase 2** | Hoàn thiện vòng đời giao dịch, COD/đối soát, phiếu cân/giao thiếu/tranh chấp, race & idempotency | `BUG-011` (giao dịch/tranh chấp) | Additive (phiếu cân, POD, tranh chấp, state transitions) | `02-Nghiem-thu-Phase-2.md` → GO |
| **Phase 3** | Marketplace B2B, hồ sơ chất lượng đầy đủ, RFQ nhiều báo giá, hợp đồng/kế hoạch định kỳ, RBAC & dashboard | `BUG-005`, `BUG-011` (B2B contracts/planning) | Additive (spec chất lượng, saved search, contracts/plans, verification docs) | `03-Nghiem-thu-Phase-3.md` → GO |
| **Phase 4** | Logistics, đối tác vận tải/dispatcher/driver, điểm tập kết/kho, adapter định tuyến đường bộ, gom nhiều hộ & POD | `BUG-007` (hubs/shipments), `BUG-008` | Additive (carriers, vehicles, route cache, pickup schedules) | `04-Nghiem-thu-Phase-4.md` → GO |
| **Phase 5** | AI nông nghiệp thực tế (EXIF strip, chống prompt injection, quota org), dữ liệu giá tách loại & dự báo mùa vụ có backtest | `BUG-007` (forecasts) | Additive (AI budget/quota, price quality metadata, forecast backtest) | `05-Nghiem-thu-Phase-5.md` → GO |
| **Phase 6** | Carbon ESG & hộ chiếu lô hàng QR (split/merge bảo toàn khối lượng, bằng chứng cân/POD/cự ly, audit & export) | `BUG-007` (batches/carbon evidence) | Additive (evidence status, split/merge links, audit export) | `06-Nghiem-thu-Phase-6.md` → GO |
| **Phase 7** | UI/UX, mobile-first, wizard đăng tin cho nông dân, PWA (không cache PII), Accessibility & SEO | Cải thiện UX toàn hệ thống | Không (hoặc tối thiểu cho draft sync) | `07-Nghiem-thu-Phase-7.md` → GO |
| **Phase 8** | Kiểm thử toàn diện, bảo mật/MFA admin, hiệu năng, observability, backup/restore drill & quy trình phát hành | `BUG-009`, `BUG-010`, `BUG-012` (ops) | Theo bản vá nếu cần | `08-Nghiem-thu-Phase-8.md` → GO |
| **Phase 9** | Thương mại hóa có kiểm soát: kế hoạch pilot, onboarding hỗ trợ, mô hình phí/gói SaaS & KPI chuẩn | `BUG-007` (pilot thật), `BUG-012` (commercial) | Additive (plans, entitlements, fee versions, support tickets) | `09-Nghiem-thu-Phase-9.md` → GO |

---

## Phụ thuộc quan trọng trước khi sang Phase 1
1. **Chủ dự án xử lý `BUG-001` trên Supabase Production (`anawrcyvbzqpmqydnylw`):** tắt **Confirm email** + **Enable Custom SMTP** (hoặc nhập App Password Gmail hợp lệ) để khôi phục đăng ký/quên mật khẩu.
2. **Nghiệm thu Phase 0 đạt GO** dựa trên `docs/BASELINE_TEST_REPORT.md` và `docs/KNOWN_ISSUES.md`.
3. **Thông tin pháp nhân/liên hệ & tài khoản Staging test** (tách biệt Production) nếu cần chạy E2E sau đăng nhập tự động.
