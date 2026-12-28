# AgriCycle — Đề cương Bài thuyết trình Dự thi (12 Slide)

- **Chủ đề:** *AgriCycle — Hệ điều hành Nông nghiệp Tuần hoàn cho Việt Nam*
- **Thời lượng trình bày gợi ý:** 5–7 phút thuyết trình + 3–5 phút hỏi đáp (kết hợp `docs/DEMO_SCRIPT.md`)
- **Nguyên tắc trình bày:** Trung thực, dựa trên bằng chứng thực tế trong mã nguồn và kiểm thử. **Không** bịa số liệu người dùng, doanh thu hay chứng chỉ carbon.

---

## Slide 1 — Trang bìa (15 giây)
- **Tiêu đề:** AGRICYCLE — *Đưa phụ phẩm nông nghiệp trở lại chuỗi giá trị*
- **Phụ đề:** Nền tảng B2B, Ghép nối thông minh, Logistics thực tế & Truy xuất Carbon ESG cho Nông nghiệp Tuần hoàn Việt Nam
- **Hình ảnh đề xuất:** Ảnh hero trang chủ AgriCycle (`Light mode`) + logo + URL `agricycle-vn.vercel.app`.
- **Lời dẫn:** *"Mỗi năm, hàng triệu tấn rơm rạ, trấu, vỏ cà phê, vỏ trái cây bị bỏ phí hoặc đốt bỏ. AgriCycle không chỉ là nơi rao bán phụ phẩm — chúng tôi xây dựng hệ điều hành giúp biến chúng thành nguyên liệu có thể thu gom, định giá, vận chuyển và truy xuất minh bạch."*

## Slide 2 — Nỗi đau thị trường (30 giây)
- **3 điểm nghẽn thực tế:**
  1. **Nông hộ nhỏ lẻ:** Khối lượng mỗi hộ nhỏ (1–5 tấn), khó tiếp cận nhà máy, dễ bán rẻ hoặc tốn công đốt/xử lý.
  2. **Doanh nghiệp / Nhà máy:** Cần 20–50 tấn nguyên liệu đồng đều theo mùa, nhưng tốn nhiều công gọi từng thương lái, thiếu dữ liệu độ ẩm/MOQ/cước xe.
  3. **Môi trường & Báo cáo ESG:** Thiếu bằng chứng nguồn gốc lô hàng và số liệu ước tính phát thải rõ phương pháp để báo cáo nội bộ.
- **Hình ảnh:** Sơ đồ 2 đầu đứt gãy: *Nông hộ (nguồn phân tán)* ↔ *Đốt bỏ / trung gian mù thông tin* ↔ *Nhà máy (thiếu nguồn ổn định)*.

## Slide 3 — Giải pháp: Khác biệt cốt lõi so với sàn thương mại thường (30 giây)
- **Bảng so sánh trực quan:**

| Khía cạnh | Sàn TMĐT thường (vd: Shopee) | AgriCycle |
| --- | --- | --- |
| Quy mô đơn vị | Bán lẻ từng món | B2B: MOQ, độ ẩm tự khai, đóng gói, giá sỉ bậc thang |
| Thu gom | 1 người bán / 1 đơn | **Gom hàng đa nông hộ** + so sánh tổng chi phí TCO |
| Vận chuyển | Giao hàng gói nhỏ | **Tính theo cả tải trọng (`kg`) lẫn thể tích (`m³`)** + đa điểm lấy |
| Đăng bán | Nhập form nhiều trường | **Giọng nói tiếng Việt** + AI hỗ trợ soạn nội dung |
| Minh bạch | Đánh giá sao đơn thuần | **Hộ chiếu QR (SHA-256)** + **cân bằng khối lượng** + **Carbon ESG** |

## Slide 4 — Kiến trúc hệ sinh thái 4 trụ cột (30 giây)
- **Hình ảnh:** Sơ đồ 4 khối liên thông trên 1 nền dữ liệu PostgreSQL + RLS:
  1. **Thương mại B2B & Tổ chức/HTX** (`/browse`, `/organizations`, `/demands`, `/rfq`, `/messages`)
  2. **Trí tuệ Nguồn cung & Logistics** (`/sourcing`, `/seasons`, `/logistics`)
  3. **AI & Trải nghiệm Nông dân** (`/farmer/create` giọng nói, `/ai`, 34 tỉnh/thành)
  4. **Truy xuất QR & Kinh doanh / ESG** (`/passport/[batchCode]`, `/prices`, `/economics`, `/carbon`)

## Slide 5 — Đổi mới #1: Đăng bán bằng giọng nói & AI trung thực (35 giây)
- **Điểm nhấn:**
  - Nông dân nói: *"Tôi có 5 tấn rơm khô tại Khánh Hòa, muốn bán 2.000 đồng một ký."*
  - Hệ thống tự bóc tách trường dữ liệu, tự quy đổi **`5 tấn → 5.000 kg`**, ánh xạ chuẩn **34 tỉnh/thành sau sáp nhập (`Nghị quyết 202/2025/QH15`)**, và **luôn dừng để người dùng kiểm tra lại**.
  - Trợ lý ảnh `/ai`: nén ảnh ngay trên trình duyệt, kết nối **Gemini thật** qua adapter thay thế được, **gắn nhãn `Kết quả AI — cần đối chiếu thực tế`** và **không tự suy diễn độ ẩm kiểm định từ ảnh**.
- **Hình ảnh:** Ảnh chụp `VoiceListingAssistant` + `/ai` có nhãn minh bạch.

## Slide 6 — Đổi mới #2: Ghép nối cung–cầu & Gom hàng đa nông hộ (40 giây)
- **Bài toán minh họa:** Doanh nghiệp cần `20 tấn` rơm khô, nhưng không hộ nào có đủ 20 tấn (Hộ A: 3 tấn, B: 5 tấn, C: 4 tấn, D: 3 tấn, E: 5 tấn).
- **Giải pháp (`/sourcing`):**
  - Chấm điểm phù hợp **`0–100`** kèm giải thích chi tiết từng yếu tố.
  - Đề xuất 3 chiến lược gom hàng (Tối ưu tổng chi phí / Giá thấp nhất / Ít điểm dừng nhất).
  - So sánh **Tổng chi phí thu mua (TCO)**: tiền hàng + tiết kiệm sỉ + vận chuyển + bốc xếp + phí điểm dừng → `đ/kg` thực trả.
  - **Chặn phân bổ trùng** cả phía TS (`Set`) lẫn DB (`unique(plan_id, listing_id)`), báo rõ phần thiếu (`shortfall_kg`).

## Slide 7 — Đổi mới #3: Logistics thực tế & Bản đồ mùa vụ (35 giây)
- **Điểm nhấn (`/logistics` & `/seasons`):**
  - Phụ phẩm nông nghiệp nhẹ nhưng cồng kềnh (vd: rơm `130 kg/m³`, trấu `150 kg/m³`) → bộ tính xét **cả tải trọng lẫn thể tích**, gợi ý loại xe và số chuyến.
  - Hỗ trợ **nhiều điểm thu gom** và đối chiếu **ước tính đường chim bay** với **báo giá thực tế**.
  - Bản đồ mùa vụ tách bạch **hàng đang mở bán** vs **dự kiến mùa vụ** (tự khai báo / dự kiến / đã xác nhận).
  - **Bảo toàn chủ quyền & quyền riêng tư:** `VIETNAM_MAX_BOUNDS`, **`Quần đảo Hoàng Sa (Việt Nam)`**, **`Quần đảo Trường Sa (Việt Nam)`**, không sinh tọa độ giả từ hash ID, làm tròn tọa độ công khai `0,1°`.

## Slide 8 — Giá trị kinh doanh: Bảng giá thật & ROI hai phía (35 giây)
- **Bảng giá phụ phẩm (`/prices`):**
  - Phân tách **giá chào bán** và **giá giao dịch thành công**, thống kê `Min / Trung vị / Max` theo vùng và thời gian.
  - Nguyên tắc kỷ luật dữ liệu: **`< 2` mẫu → báo `Chưa đủ mẫu`**, không vẽ giá giả.
- **Công cụ hiệu quả kinh tế (`/economics`):**
  - Góc nhìn **Nông dân/HTX**: doanh thu, chi phí thu gom/vận chuyển/đóng gói, lợi nhuận ròng, lợi ích gồm chi phí xử lý tránh được.
  - Góc nhìn **Doanh nghiệp**: cơ cấu tổng chi phí, so sánh với **giá tham chiếu do chính doanh nghiệp nhập**.

## Slide 9 — Bền vững có kiểm chứng: Hộ chiếu QR & Carbon ESG (40 giây)
- **Hộ chiếu nguyên liệu số (`/passport/[batchCode]`):**
  - Chuỗi sự kiện **append-only có chuỗi băm SHA-256 (`prev_hash → event_hash`)** ngay trên PostgreSQL — chống sửa ngầm, chi phí gần 0 (không cần blockchain tốn kém).
  - **Cân bằng khối lượng:** `input_kg` / `dispatched_kg` / `delivered_kg` / `remaining_kg`.
  - Phân tầng quyền riêng tư khi quét QR công khai (ẩn SĐT/địa chỉ riêng tư và chi tiết vận đơn).
- **Carbon ESG (`/carbon`):**
  - Thuật ngữ chuẩn: **`CO₂e giảm phát thải ước tính`** (không tự nhận tín chỉ carbon).
  - Khóa chống ghi trùng (`carbon_ledger_unique_entry_idx`), sổ điều chỉnh bất biến (`carbon_adjustments`), trừ phát thải vận chuyển ước tính (`0,12 kg CO₂e/tấn-km`).
  - Xuất báo cáo **4 định dạng chuyên nghiệp**: PDF (in), Excel `.xls` (4 sheet thuần TS), CSV, JSON (chống formula injection).

## Slide 10 — Nền tảng kỹ thuật & Mức độ sẵn sàng (35 giây)
- **Ngăn xếp công nghệ:** Next.js 15, React 19, TypeScript, Tailwind CSS 4, Supabase PostgreSQL (RLS đa vai trò & đa tổ chức), Upstash Redis rate-limit, Gemini AI adapter, Playwright & Vitest/PGlite.
- **Kỷ luật kỹ thuật:**
  - Chống đặt đơn trùng bằng **Idempotency Key** (`order_idempotency_keys`) trong transaction DB.
  - Đồng bộ giá sỉ, MOQ, phí ship xuyên suốt Frontend → Checkout → DB.
  - Chủ động giữ **`PAYMENT_PROVIDER=none` (COD-only)** trong giai đoạn an toàn; khung đối soát & dual-control refund đã sẵn sàng chờ PayOS Sandbox.
  - `npm audit`: **0 lỗ hổng bảo mật** · Kiểm tra mật khẩu rò rỉ HIBP k-anonymity miễn phí.
  - **Số liệu kiểm thử:** Trình bày đúng con số thực tế từ `docs/FINAL_QA_REPORT.md` (lint, typecheck, Vitest/PGlite, build, local-http, Playwright 63 lượt).

## Slide 11 — Mô hình thương mại hóa & Tăng trưởng (35 giây)
- **Nguyên tắc:** **Miễn phí cho nông hộ đăng bán** để tích lũy mật độ nguồn cung.
- **3 nguồn doanh thu dự kiến (khi bước vào giai đoạn thương mại):**
  1. **Gói thuê bao B2B / HTX (SaaS):** Quản lý đội nhóm, nhập CSV hàng loạt, RFQ nâng cao, xuất báo cáo ESG theo tổ chức.
  2. **Phí kết nối dịch vụ & Logistics:** Kết nối đội xe địa phương, điểm tập kết và bảo đảm lịch gom đa hộ.
  3. **Gói dữ liệu & Báo cáo bền vững doanh nghiệp:** Theo dõi nguồn cung theo mùa, truy xuất lô hàng QR và báo cáo tổng hợp CO₂e ước tính phục vụ chuỗi cung ứng xanh.
- **Chiến lược Go-to-Market:** Pilot thực địa tại 1–2 HTX (ví dụ khu vực Nam Trung Bộ / ĐBSCL) → chuẩn hóa quy trình đo độ ẩm tại điểm tập kết → nhân rộng theo cụm nguyên liệu.

## Slide 12 — Lộ trình 12 tháng & Cam kết minh bạch (25 giây)
- **Quý 1 (Hiện tại → Sau cuộc thi):** Áp migration Phase 1/3/4 lên Staging → kiểm thử PG16 concurrency + ảnh/micro thật → triển khai Production COD-only → pilot 1–2 HTX.
- **Quý 2–3:** Kiểm thử PayOS Sandbox + đối soát tự động (khi có pháp nhân & tài khoản doanh nghiệp), tích hợp đối tác vận tải thực tế.
- **Quý 4:** Hợp tác đơn vị kiểm định độc lập để xây dựng lộ trình MRV carbon chuẩn hóa và mở rộng API đối tác (`/api/v1`).
- **Thông điệp chốt:** *"AgriCycle chọn đi chậm mà chắc trên dữ liệu thật — biến phụ phẩm thành tài sản bền vững cho nông dân và doanh nghiệp Việt Nam."*
