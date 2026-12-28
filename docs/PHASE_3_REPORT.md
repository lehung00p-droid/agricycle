# AgriCycle — Phase 3 Creative Features Report (`feature/phase-3-innovation`)

- **Ngày thực hiện:** 2026-12-29
- **Nhánh làm việc:** `feature/phase-3-innovation` (tách từ `feature/phase-2-ui-ux` @ `de6d376`)
- **Trạng thái `main` / Production / Database:** **KHÔNG chỉnh sửa `main` (`18a5563`), Phase 1 (`74a3b74`), Phase 2 (`de6d376`); KHÔNG push, KHÔNG merge, KHÔNG deploy, KHÔNG áp migration lên Supabase thật.**
- **Bảo toàn bắt buộc:** `VIETNAM_MAX_BOUNDS`, lớp phủ chủ quyền **Quần đảo Hoàng Sa (Việt Nam)** & **Quần đảo Trường Sa (Việt Nam)**, danh mục **34 tỉnh/thành sau sáp nhập (`Nghị quyết 202/2025/QH15`)**, `PAYMENT_PROVIDER=none`, và giữ đúng **5 liên kết chính** trên thanh desktop header.

---

## 1. Tổng hợp 6 tính năng sáng tạo đã hoàn thiện

| # | Tính năng | Tệp chính | Chi tiết kỹ thuật & nguyên tắc trung thực |
| --- | --- | --- | --- |
| **1** | **Đăng bán bằng giọng nói tiếng Việt** | `src/modules/voice/parser.ts`, `src/components/voice-listing-assistant.tsx`, `src/components/listing-form.tsx` | Hỗ trợ Web Speech API (`vi-VN`) + **fallback nhập tay** + 2 câu mẫu bấm nhanh. Tự bóc tách loại phụ phẩm, số lượng, đơn giá (kể cả `triệu/tấn`, `nghìn/kg`, `2.000 đồng một ký`), tự **quy đổi `5 tấn` → `5.000 kg` khi giá tính theo `kg`**, ánh xạ tỉnh cũ → **34 tỉnh/thành hiện hành**, độ ẩm, MOQ, đóng gói, mùa vụ. **Luôn dừng ở bước xem lại bản nháp — không bao giờ tự đăng.** |
| **2** | **Ghép nối cung–cầu thông minh** | `src/modules/sourcing/matcher.ts`, `src/modules/sourcing/actions.ts`, `src/app/sourcing/` | Tìm tin đang mở bán thật trong DB theo danh mục, từ khóa, khối lượng (kg), độ ẩm tối đa, giá mục tiêu, mùa vụ và điểm giao. Chấm điểm minh bạch `0–100` kèm danh sách lý do & cảnh báo cụ thể. Chỉ ước tính cước khi cả hai đầu có tọa độ thực/hợp lệ. |
| **3** | **Gom hàng nhiều nông hộ** | `src/modules/sourcing/matcher.ts`, `supabase/migrations/20261229000200_phase3_innovation.sql`, `src/app/sourcing/sourcing-client.tsx` | Đề xuất phân bổ qua nhiều nông hộ theo 3 chiến lược (`Tối ưu tổng chi phí`, `Giá nguyên liệu thấp nhất`, `Ít điểm lấy hàng nhất`), chặn phân bổ trùng bằng `Set` phía TS & `unique(plan_id, listing_id)` + `DUPLICATE_ALLOCATION` phía DB, kiểm tra MOQ/tồn kho, tính phần thiếu (`shortfall_kg`). Cho phép **Thêm cả phương án vào giỏ hàng** hoặc **Lưu kế hoạch gom** qua RPC nguyên tử `save_consolidation_plan`. |
| **4** | **So sánh tổng chi phí thu mua (TCO)** | `src/modules/sourcing/matcher.ts`, `src/app/sourcing/sourcing-client.tsx` | So sánh tối đa 3 phương án khác nhau (1 nguồn trọn gói vs gom nhiều hộ) theo từng cấu phần: Tiền hàng (giá sỉ), Tiết kiệm bậc thang, Vận chuyển (đường chim bay nếu đủ tọa độ), Bốc xếp & phí điểm dừng, Tổng TCO, và Chi phí bình quân `đ/kg`. |
| **5** | **Logistics tải trọng + thể tích + nhiều điểm lấy** | `src/modules/logistics/estimator.ts`, `src/modules/logistics/actions.ts`, `src/app/logistics/logistics-client.tsx` | Nâng cấp bộ ước tính xét đồng thời **tải trọng (`kg`)** và **thể tích (`m³`)** theo khối lượng riêng tham khảo (rơm rạ `130 kg/m³`, trấu `150 kg/m³`, bã cà phê `480 kg/m³`, …), hỗ trợ **nhiều điểm thu gom** (nearest-neighbor + phụ phí điểm dừng), tự đề xuất loại xe tối ưu kèm nhãn `Giới hạn theo thể tích` / `tải trọng`, và **đối chiếu trực tiếp với báo giá vận tải thực tế** nếu người dùng nhập vào. |
| **6** | **Bản đồ mùa vụ** | `src/modules/seasons/catalog.ts`, `src/modules/seasons/actions.ts`, `src/app/seasons/` | Lọc nguồn cung theo tháng (`1–12`), danh mục, **34 tỉnh/thành**, và **trạng thái dữ liệu** (`Tự khai báo` / `Dự kiến mùa vụ` / `Đã xác nhận`). Tách bạch **Khối lượng hiện có (tin đang bán)** với **Khối lượng dự kiến mùa vụ** — không bao giờ cộng lẫn hàng dự báo vào tồn kho bán. Cho phép nông dân/HTX khai báo mùa vụ dự kiến (tự làm tròn `0,1°`, chỉ admin được đánh dấu `confirmed`). |

---

## 2. Migration mới (CHƯA áp lên Supabase Staging/Production)

- **File:** `supabase/migrations/20261229000200_phase3_innovation.sql`
- **Tính chất:** Additive (giữ nguyên toàn bộ 18 migration trước đó).
- **Nội dung chính:**
  - Mở rộng `public.shipments` (`quote_type`, `actual_quote_vnd`, `pickup_stops_count`, `cargo_volume_m3`) và nâng cấp `upsert_shipment` (tương thích ngược caller 8 tham số).
  - Tạo bảng `public.consolidation_plans` & `public.consolidation_plan_items` (RLS chặt chẽ theo `buyer_id`/`is_admin()`) + RPC `save_consolidation_plan`.
  - Tạo bảng `public.seasonal_supply_forecasts` (public read `0,1°`, không PII) + RPC `create_seasonal_forecast` (chặn nông dân tự đặt `confirmed`).

> **Cảnh báo:** Cần áp lần lượt `20261229000100_phase1_stability.sql` rồi `20261229000200_phase3_innovation.sql` trên Supabase Staging trước khi merge/deploy Production.

---

## 3. Kết quả kiểm thử & build thực tế

| Kiểm tra | Kết quả |
| --- | --- |
| `npm run lint` | **PASS** — `0` errors, `0` warnings |
| `npm run typecheck` | **PASS** — `0` errors |
| `npm test -- --maxWorkers=1` (lượt đầu) | `179 passed \| 1 failed (180)` — test fixture `BIG` rẻ hơn cả 5 nông hộ nên thuật toán gom thành 1 phương án tối ưu duy nhất |
| `npx vitest run tests/unit/phase3-innovation.test.ts` (sau khi sửa giá `BIG` thành `2.200 đ/kg` để thực sự so sánh đa phương án) | **PASS** — `7/7 passed` (**tổng `31/31` file, `180/180` tests xanh**) |
| `tests/sql/phase3-innovation.test.ts` (PGlite) | **PASS** — `3/3` (`save_consolidation_plan` chống trùng/MOQ/tồn/RLS, `create_seasonal_forecast` bounds/rounding/RBAC, `upsert_shipment` 8 & 12 arg) |
| `npm run build` (loopback env, `PAYMENT_PROVIDER=none`) | **PASS** — `53/53` routes built (thêm `/sourcing` & `/seasons`) |
| `node tests/local-http.cjs` | **PASS** — `8/8` checks |
| Playwright Chromium (`1440×900`, `768×1024`, `390×844`) | **PASS** — **`15/15`** (`/`, `/browse`, `/sourcing`, `/seasons`, `/logistics`: `HTTP 200`, có `<h1>`, `overflow=0`, `0` `pageerror`, giữ nguyên **Hoàng Sa / Trường Sa** trên `/seasons` & `/logistics`) + `2/2` kiểm tra tương tác (`multi-stop-add`, `seasonal-filter`) |

---

## 4. Giới hạn còn tồn tại

- Chưa áp migration `20261229000200_phase3_innovation.sql` lên Supabase Staging hoặc Production.
- Tính năng thu âm trực tiếp qua Web Speech API cần kiểm thử thêm trên micro vật lý của điện thoại/trình duyệt Chrome thực tế (fallback nhập tay và parser đã được test tự động).
- Kiểm chứng trình duyệt cục bộ dùng mock REST rỗng; các luồng lưu kế hoạch gom hàng và khai báo mùa vụ với dữ liệu thật sẽ được test tiếp ở Staging / **Phase 5**.
