# Báo cáo Nghiệm thu — Phase 0 (Kiểm kê toàn hệ thống & tái hiện lỗi)

> Ngày nghiệm thu: **2027-01-01** (`2026-12-31T16:11Z` UTC)  
> Nguồn đối chiếu gốc: `00-Kiem-ke-va-tai-hien-loi.md` (Phase 0) & `00-Nghiem-thu-Phase-0.md` (Nghiệm thu 0)  
> Nhánh kiểm định: **`feature/p0-baseline-audit`** (nền commit `be938d6`, tách từ `main` @ `7ee437a`)

---

## 1. Phạm vi, môi trường & mức xác minh

| Hạng mục | Local | Staging (`dfuvvoyslrpzmekncumo`) | Production (`anawrcyvbzqpmqydnylw`) |
|---|---|---|---|
| Commit / Nhánh | `feature/p0-baseline-audit` (từ `7ee437a`) | `staging` @ `7ee437a` | `main` @ `7ee437a` (`https://agricycle-vn.vercel.app/`) |
| Schema / RLS | `20` migrations (PGlite) | `46/46` bảng bật RLS | `46/46` bảng bật RLS |
| Feature flag | `PAYMENT_PROVIDER=none` (COD-only) | `PAYMENT_PROVIDER=none` | `PAYMENT_PROVIDER=none`, `AI_PROVIDER=gemini` |
| Mức xác minh | Chạy đầy đủ `lint`, `typecheck`, `test`, `test:sql`, `build`, `audit` | SQL chỉ đọc (`NOT RUN` E2E sau login do thiếu biến `E2E_STAGING_EMAIL`/`PASSWORD`) | HTTP chỉ đọc + Playwright 24 lượt (Desktop/Mobile) + SQL/Auth logs chỉ đọc |

**Không** tạo tài khoản thật, **không** ghi dữ liệu lên Staging/Production, **không** sửa `main`, **không** deploy hay push, **không** lộ secret/PII.

---

## 2. Bảng truy vết yêu cầu (`0.1` → `0.7` vs `QA-00-01` → `QA-00-07`)

| ID yêu cầu gốc | Tiêu chí | ID ca kiểm thử | Môi trường/role | Expected | Actual | Bằng chứng | Verdict | ID bug |
|---|---|---|---|---|---|---|---|---|
| `0.1` | Ghi nhận phiên bản, commit, nhánh, runtime, lockfile, migration, flags và không suy đoán live cùng commit | `QA-00-01` | Local + Prod (chỉ đọc) / QA | Đủ commit, Node/npm, Next/React, 20 migrations, đối chiếu Prod/Staging rõ ràng | Đã ghi nhận đầy đủ; phát hiện `README.md` còn ghi Next 14 (`BUG-013`) | `docs/BASELINE_TEST_REPORT.md` mục 1; `package.json`; `git log` | **PASS** | `BUG-013` |
| `0.2` | Truy vết 6 luồng qua UI, action/API, module, RPC, RLS, job + Mermaid + phụ thuộc ngoài | `QA-00-02` | Local code / QA | Mỗi file/hàm/bảng tồn tại thực tế, module thiếu được nêu rõ | `MISSING_PATHS=0`, đã sửa câu lệch `"10 domain modules"` → `"13 domain modules"` và ghi rõ thiếu vai trò vận tải | `docs/ARCHITECTURE.md`; script kiểm đường dẫn | **PASS** | `BUG-008` |
| `0.3` | Kiểm kê toàn bộ route (`53` page + `12` route) kể cả trang ẩn/admin/auth/API và ma trận 7 vai trò | `QA-00-03` | Local code / QA | Không sót route nào; header links khớp; mỗi dòng có bằng chứng | `53` `page.tsx`, `12` `route.ts`, `21` `actions.ts`, `28` dòng Vai trò × Luồng; đủ `src/components/site-header.tsx` | `docs/FEATURE_MATRIX.md` | **PASS** | — |
| `0.4a` | Tái hiện lệch `/demands` vs `/ai` | `QA-00-04` | Live Prod + SQL chỉ đọc / `anon` | Xác nhận hoặc bác bỏ bằng bằng chứng sống | Xác nhận `/demands` trống dù DB có `2` open demands (`anon` thiếu `EXECUTE` trên `is_org_member` + nuốt `error`); `/ai` hiện `2` | `docs/KNOWN_ISSUES.md` (`BUG-002`) | **PASS** | `BUG-002` |
| `0.4b` | Tái hiện địa danh cũ, đơn vị trộn, độ ẩm thiếu, carbon gross/net, `/privacy` vs Esri | `QA-00-04` | Live Prod + SQL chỉ đọc / Guest | Đủ bước tái hiện và bằng chứng thực tế | Xác nhận `tây nguyên` + 4 tỉnh cũ (`BUG-003`), `Tổng tồn kho (đơn vị)` (`BUG-004`), `12/12` tin thiếu độ ẩm & tọa độ (`BUG-005`), `/privacy` cũ NĐ 13/2023 & OSM France (`BUG-006`), `382,5 kg` gộp & `0/4` vận đơn (`BUG-007`) | `docs/BASELINE_TEST_REPORT.md` mục 3–4 | **PASS** | `BUG-003`–`BUG-007` |
| `0.4c` | Đối chiếu lại trạng thái Auth / đăng ký sau khi chủ dự án tắt `Confirm email` | `QA-00-04` | Live Prod SQL + `auth_logs` / QA | Không giữ kết luận cũ đã lỗi thời | Phát hiện Phase 0 ghi cũ (`9` users, đăng ký lỗi P0); đã cập nhật số thật **`12/12` confirmed, `3` user mới/48h, `0` lỗi auth/24h**; hạ `BUG-001` xuống **P1** (còn kiểm tra SMTP cho `/forgot-password` + thông báo lỗi chung) | SQL `auth.users` & `auth_logs` 24h | **PASS** | `BUG-001` |
| `0.5a` | Chạy baseline kỹ thuật `lint`, `typecheck`, `test`, `test:sql`, `build`, `audit` | `QA-00-05` | Local / QA | Có exit code, log sạch, ghi rõ lỗi sẵn có | `lint` `0`, `typecheck` `0`, `test` `0` (`34/34`, `192/192`), `test:sql` `0`, `build` sạch `0` (`55/55`), `audit` `1` (`2 moderate` dev deps) | `docs/BASELINE_TEST_REPORT.md` mục 2 | **PASS** | `BUG-009` |
| `0.5b` | Quét trình duyệt console/network/overflow trên Live Prod (Desktop & Mobile) | `QA-00-05` | Live Prod (chỉ đọc) / Guest | Không lỗi console/network 4xx–5xx; phát hiện tràn ngang nếu có | `24/24` HTTP `200`, `0` console error, `0` `pageerror`, `0` failed request; Hoàng Sa & Trường Sa hiển thị đủ trên 3 bản đồ; phát hiện **`/carbon` mobile `390px` tràn `532px` (+142 px)** (`BUG-014`) | `docs/BASELINE_TEST_REPORT.md` mục 5; Playwright `public.spec.ts` `10/10` | **PASS** | `BUG-014` |
| `0.5c` | Chạy E2E sau đăng nhập trên Staging (`e2e/staging-smoke.spec.ts`) | `QA-00-05` | Staging / Test account | Đạt nếu có biến môi trường; ghi rõ nếu thiếu | Chưa chạy lại ở Phase 0 vì thiếu `E2E_STAGING_EMAIL` và `E2E_STAGING_PASSWORD` trong shell local | `docs/BASELINE_TEST_REPORT.md` mục 2 | **NOT TESTED** *(ngoài gate kiểm kê Phase 0; bắt buộc ở Phase 1–2 / 8)* | — |
| `0.6` | Đánh giá dữ liệu thật/demo/projected/verified, hệ số quy đổi và đơn vị | `QA-00-06` | Prod + Staging SQL chỉ đọc / QA | Phân biệt rõ tự khai/ước tính/xác minh và hệ số `weight_per_unit_kg` | Đủ 8 danh mục active có `weight_per_unit_kg`, phân loại rõ `0` hubs/batches/forecasts/shipments trên Prod và `1` org / `6` batches / `1` shipment trên Staging | `docs/BASELINE_TEST_REPORT.md` mục 4 | **PASS** | `BUG-007` |
| `0.7` | Lập backlog có ID, severity, root cause, phase đích, tiêu chí đóng & dependency | `QA-00-07` | Local docs / QA | Mỗi lỗi có đủ thuộc tính và ánh xạ Phase 1–9 | `BUG-001` → `BUG-014` đầy đủ trong `docs/KNOWN_ISSUES.md` & `docs/IMPLEMENTATION_ROADMAP.md` | `docs/KNOWN_ISSUES.md`, `docs/IMPLEMENTATION_ROADMAP.md` | **PASS** | — |

**Tỷ lệ PASS:**
- Trên toàn bộ **`11` tiêu chí truy vết**: **`10/11` PASS (`90.9%`)**, **`1` NOT TESTED** (`0.5c` — `e2e/staging-smoke.spec.ts` thiếu credentials Staging ở shell local), `0` FAIL, `0` PARTIAL, `0` BLOCKED.
- Trên **`10` tiêu chí bắt buộc cho gate kiểm kê/baseline Phase 0**: **`10/10` PASS (`100%`)**.

---

## 3. Báo cáo lỗi & sửa lỗi trong Nghiệm thu Phase 0

| Bug ID | Mức độ | Nguyên nhân | File/commit sửa | Regression test | Kết quả retest |
|---|---|---|---|---|---|
| `BUG-001` *(hạ từ P0 → P1)* | P1 | Tài liệu Phase 0 dùng snapshot cũ (`9` users) trước khi chủ dự án tắt `Confirm email` trên Prod. Rủi ro còn lại: `Enable Custom SMTP` cho `/forgot-password` & lỗi chung ở `src/app/register/actions.ts` | `docs/KNOWN_ISSUES.md`, `docs/BASELINE_TEST_REPORT.md`, `docs/FEATURE_MATRIX.md`, `docs/ARCHITECTURE.md` | Đọc lại `auth.users` & `auth_logs` 24h | **PASS (hết lỗi đăng ký/đăng nhập; theo dõi SMTP `/forgot-password` ở Phase 1)** |
| `QA0-DOC-01` | P3 | `docs/ARCHITECTURE.md` ghi `"10 domain modules"` trước đoạn liệt kê 13 thư mục con | `docs/ARCHITECTURE.md` | Script kiểm `src/modules` | **PASS** |
| `BUG-013` *(mới ghi nhận)* | P3 | `README.md:5` vẫn ghi `"Next.js 14 (App Router)"` thay vì `Next.js 15.5.31` | Ghi backlog (Phase 1/7/8) | — | Mở (không chặn GO Phase 0) |
| `BUG-014` *(mới ghi nhận)* | P2 | `/carbon` tràn ngang trên mobile `390×844` (`scrollW=532 > clientW=390`) | Ghi backlog (Phase 7) | Quét Playwright `qa0-live-check.mjs` | Mở (không chặn GO Phase 0, sửa ở Phase 7) |
| `BUG-002`–`BUG-012` | P0–P2 | Lỗi nghiệp vụ/dữ liệu/pháp lý/ops đã được kiểm kê và gán Phase 1–9 | Backlog Phase 1–9 | — | Đúng phạm vi Phase 0 |

---

## 4. Hướng dẫn chủ dự án bấm thử (Checklist thủ công)

1. **Kiểm tra Đăng ký / Đăng nhập sau khi tắt `Confirm email`:**
   - Mở `https://agricycle-vn.vercel.app/login` (role: Guest).
   - Đăng nhập bằng tài khoản thử đã có → kỳ vọng vào `/dashboard`, tải lại trang (`F5`) vẫn giữ phiên đăng nhập.
   - **[ ] Đạt / [ ] Chưa đạt**
2. **Kiểm tra `Enable Custom SMTP` (phòng lỗi `/forgot-password`):**
   - Mở Supabase Dashboard dự án `anawrcyvbzqpmqydnylw` → **Authentication → SMTP Settings**.
   - Kiểm tra công tắc **Enable Custom SMTP** đã tắt chưa (hoặc đã nhập đúng Gmail App Password 16 ký tự).
   - **[ ] Đạt / [ ] Chưa đạt**
3. **Tái hiện lỗi `/demands` vs `/ai` (`BUG-002` — sẽ sửa ở Phase 1):**
   - Mở tab ẩn danh, truy cập `/demands` → thấy *"Chưa có nhu cầu thu mua nào"*.
   - Mở `/ai` → thấy mục nhu cầu đang mở báo **`2`**.
   - **[ ] Đạt / [ ] Chưa đạt**
4. **Tái hiện lỗi `/logistics` (`BUG-004`) và `/browse` (`BUG-003`):**
   - Mở `/logistics` → bảng mật độ hiện tiêu đề *"Tổng tồn kho (đơn vị)"*.
   - Mở `/browse` → thấy tin ghi `tây nguyên`, `Long An`, `Tiền Giang`, `Bến Tre`.
   - **[ ] Đạt / [ ] Chưa đạt**
5. **Kiểm tra bản đồ chủ quyền Việt Nam:**
   - Mở `/browse?view=map`, `/logistics`, `/seasons` trên máy tính và điện thoại.
   - Kiểm tra khung bản đồ giới hạn vùng Việt Nam và thấy rõ **Quần đảo Hoàng Sa (Việt Nam)** & **Quần đảo Trường Sa (Việt Nam)**.
   - **[ ] Đạt / [ ] Chưa đạt**
6. **Kiểm tra tràn ngang `/carbon` trên điện thoại (`BUG-014` — sẽ sửa ở Phase 7):**
   - Mở `/carbon` bằng điện thoại (hoặc DevTools rộng `390px`) → kéo thử ngang để thấy bảng/thẻ hiện đang rộng hơn màn hình (`532px`).
   - **[ ] Đạt / [ ] Chưa đạt**

*(Toàn bộ kịch bản đều chỉ đọc, không cần reset dữ liệu.)*

---

## 5. Kết luận cuối

- **Mức xác minh:** Local (PASS đầy đủ bộ script), Staging (SQL chỉ đọc; E2E sau login `NOT TESTED` do thiếu env), Production (chỉ đọc HTTP + SQL + Auth logs + 24 lượt Playwright Desktop/Mobile).
- **Lỗi tồn tại được gán đúng Phase:** `BUG-001` (P1, chỉ còn SMTP `/forgot-password` & error msg), `BUG-002` (P0 → Phase 1), `BUG-003`–`BUG-006` (P1 → Phase 1), `BUG-007`/`BUG-008` (P1 → Phase 4/6/9), `BUG-009` (P2 → Phase 1/8), `BUG-011`–`BUG-012` (P2 → Phase 2/3/8/9), `BUG-013` (P3), `BUG-014` (P2 → Phase 7).
- **Kết luận: `GO` cho Phase 0** (đủ điều kiện kiểm kê, tái hiện lỗi, baseline kiểm thử sạch và backlog phân công đúng Phase; **không** yêu cầu sửa hết lỗi nghiệp vụ toàn hệ thống trong Phase 0).
- **Dừng tại đây** — chờ chủ dự án xác nhận trước khi bắt đầu **Phase 1**.
