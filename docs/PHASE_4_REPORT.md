# AgriCycle — Phase 4 Business Value, Carbon ESG & QR Report (`feature/phase-4-business-esg`)

- **Ngày thực hiện:** 2026-12-29
- **Nhánh làm việc:** `feature/phase-4-business-esg` (tách từ `feature/phase-3-innovation` @ `351d860`)
- **Trạng thái `main` / Production / Database:** **KHÔNG chỉnh sửa `main` (`18a5563`), Phase 1 (`74a3b74`), Phase 2 (`de6d376`), Phase 3 (`351d860`); KHÔNG push, KHÔNG merge, KHÔNG deploy, KHÔNG áp migration lên Supabase thật.**
- **Bảo toàn bắt buộc:** `VIETNAM_MAX_BOUNDS`, lớp phủ chủ quyền **Quần đảo Hoàng Sa (Việt Nam)** & **Quần đảo Trường Sa (Việt Nam)**, danh mục **34 tỉnh/thành sau sáp nhập (`Nghị quyết 202/2025/QH15`)**, `PAYMENT_PROVIDER=none`, và thanh desktop header đúng **5 liên kết chính**.

---

## 1. Tổng hợp 5 hạng mục giá trị kinh doanh & môi trường

| # | Hạng mục | Tệp chính | Chi tiết triển khai & nguyên tắc minh bạch |
| --- | --- | --- | --- |
| **1** | **Bảng giá phụ phẩm (`/prices`)** | `supabase/migrations/20261229000300_phase4_business_esg.sql`, `src/modules/prices/types.ts`, `src/app/prices/` | RPC `get_market_price_board` tổng hợp **giá chào bán** (tin đang mở) và **giá giao dịch thành công** (`order_items` completed), quy đổi `đ/kg` qua `unit_weight_kg`, tính `Min / Trung vị / Max`, thống kê theo vùng & biểu đồ xu hướng theo tháng. **Chặt chẽ:** dưới `2` mẫu → trả `null` và hiện **`Chưa đủ mẫu (< 2)`**, tuyệt đối không tự tạo giá thị trường. Hiển thị rõ nguồn dữ liệu & ngày cập nhật. |
| **2** | **Phân tích hiệu quả kinh tế & ROI (`/economics`)** | `src/modules/economics/calculator.ts`, `src/app/economics/` | 2 góc nhìn trực quan: (a) **Nông dân / HTX**: Doanh thu, chi phí thu gom/vận chuyển/đóng gói, lợi nhuận ròng, biên lợi nhuận, `đ/kg`, và lợi ích gồm chi phí xử lý tránh được; (b) **Doanh nghiệp thu mua**: Cơ cấu chi phí (nguyên liệu / Logistics / sơ chế), tổng & bình quân `đ/kg`, mức tiết kiệm so với **đơn giá tham chiếu do người dùng tự nhập** (để trống → `Chưa nhập giá tham chiếu`). |
| **3** | **Carbon ESG nâng cao (`/carbon`, `/phuong-phap-tinh`)** | `supabase/migrations/20261229000300_phase4_business_esg.sql`, `src/app/carbon/page.tsx`, `src/app/phuong-phap-tinh/page.tsx` | Thống nhất thuật ngữ **`CO₂e giảm phát thải ước tính`**. Bổ sung unique index `carbon_ledger_unique_entry_idx` chống ghi nhận trùng lặp, sổ điều chỉnh chỉ-thêm `carbon_adjustments` (`ADJUSTMENT_IMMUTABLE`, chỉ admin ghi nhận qua `record_carbon_adjustment`), phát thải vận chuyển ước tính từ cự ly vận đơn (`0,12 kg CO₂e/tấn-km`), khối lượng đủ điều kiện, số hạng mục có bằng chứng giao nhận và **CO₂e ròng**. |
| **4** | **Báo cáo chuyên nghiệp 4 định dạng** | `src/modules/carbon/report.ts`, `src/app/api/carbon/export/route.ts`, `src/app/carbon/page.tsx` | Hỗ trợ đầy đủ **PDF (In / Lưu PDF)**, **Excel `.xls` (4 sheet SpreadsheetML thuần TS: `Tong_quan`, `Theo_danh_muc`, `Chuoi_12_thang`, `Phuong_phap_va_dieu_chinh`)**, **CSV**, và **JSON**. Tất cả định dạng đều chống formula-injection (`=`, `+`, `-`, `@`, `\t`, `\r`) và đính kèm kỳ báo cáo, nguồn hệ số, giả định và giới hạn (`verified_carbon_credit: false`). |
| **5** | **QR Material Passport nâng cao (`/passport/[batchCode]`)** | `supabase/migrations/20261229000300_phase4_business_esg.sql`, `src/app/passport/[batchCode]/page.tsx` | Bổ sung **Cân bằng khối lượng lô nguyên liệu** (`input_kg`, `dispatched_kg`, `delivered_kg`, `remaining_kg`, cảnh báo khi vượt lô gốc `balance_ok=false`), hiển thị phân loại chất lượng (`quality_grade`), và thẻ **Thông tin vận chuyển & giao nhận** chỉ mở cho bên có quyền (`privileged=true`, lượt quét công khai trả `shipments: []`). |

---

## 2. Migration mới (CHƯA áp lên Supabase Staging/Production)

- **File:** `supabase/migrations/20261229000300_phase4_business_esg.sql`
- **Tính chất:** Additive (19 migration trước giữ nguyên).
- **Nội dung chính:** Unique index chống trùng `carbon_ledger`, mở rộng check constraint `format` của `esg_report_exports` (`csv | json | xls | pdf`), bảng `carbon_adjustments` + trigger `prevent_carbon_adjustment_mutation` + RPC `record_carbon_adjustment`, nâng cấp `get_carbon_analytics` & `get_material_passport` (tương thích ngược 100%), tạo RPC `get_market_price_board`.

> **Cảnh báo:** Khi triển khai Staging, cần áp tuần tự: `20261229000100_phase1_stability.sql` → `20261229000200_phase3_innovation.sql` → `20261229000300_phase4_business_esg.sql`.

---

## 3. Kết quả kiểm thử & build thực tế

| Kiểm tra | Kết quả |
| --- | --- |
| `npm run lint` | **PASS** — `0` errors, `0` warnings |
| `npm run typecheck` | **PASS** — `0` errors |
| `npm test -- --maxWorkers=1` | **PASS** — **`33/33` test files, `187/187` tests** (bao gồm `tests/unit/phase4-business-esg.test.ts` `4/4` & `tests/sql/phase4-business-esg.test.ts` `3/3`) |
| `npm run build` (loopback env, `PAYMENT_PROVIDER=none`) | **PASS** — `55/55` routes (thêm `/prices` & `/economics`) |
| `node tests/local-http.cjs` | **PASS** — `8/8` checks |
| Playwright Chromium (`1440×900`, `768×1024`, `390×844`) | **PASS** — **`15/15`** (`/`, `/prices`, `/economics`, `/carbon`, `/phuong-phap-tinh`: `HTTP 200`, `overflow=0`, `0` `pageerror`) + `2/2` kiểm tra tương tác (`economics-farmer` = `6.800.000 đ`, `economics-buyer` tiết kiệm `3.700.000 đ`) |

---

## 4. Giới hạn còn tồn tại

- Chưa áp migration `20261229000300_phase4_business_esg.sql` lên Supabase Staging hoặc Production.
- Xuất Excel sử dụng định dạng **SpreadsheetML `.xls`** chuẩn mở trực tiếp bằng Microsoft Excel / LibreOffice / Google Sheets (không dùng gói `.xlsx` ngoài nhằm tránh rủi ro dependency & lỗ hổng).
- Các số liệu Carbon ESG vẫn là **CO₂e giảm phát thải ước tính tham khảo**, chưa có kiểm định bên thứ ba độc lập (ISO 14064 / Verra / Gold Standard).
