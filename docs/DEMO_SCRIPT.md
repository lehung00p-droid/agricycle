# AgriCycle — Kịch bản trình diễn (Demo Script) 9 bước

- **Phiên bản:** Phase 5 (`feature/phase-5-competition-ready`)
- **Thời lượng mục tiêu:** 6–7 phút (khoảng 35–50 giây/bước)
- **Nguyên tắc an toàn:** Chỉ sử dụng tài khoản & dữ liệu thử nghiệm cô lập từ `supabase/seed_demo.sql`, **tuyệt đối không** dùng tài khoản hay đơn hàng thật.

---

## 1. Chuẩn bị trước khi trình diễn

### 1.1. Môi trường & dữ liệu thử nghiệm cô lập
1. Triển khai bản đã duyệt lên **Supabase Staging** (`dfuvvoyslrpzmekncumo`) sau khi áp đủ 3 migration cộng thêm (`20261229000100`, `20261229000200`, `20261229000300`).
2. Chạy `supabase/seed_demo.sql` trong SQL Editor để tạo dữ liệu mẫu idempotent (prefix UUID `de000000-...` đến `de400000-...`):
   - **Tài khoản nông dân demo:** `farmer1@demo.agricycle.test` (Nguyễn Văn Lúa), `farmer2@demo.agricycle.test`, `farmer3@demo.agricycle.test`
   - **Tài khoản doanh nghiệp / người mua demo:** `buyer1@demo.agricycle.test` (Phạm Minh Mua), `buyer2@demo.agricycle.test`
   - **Mật khẩu demo (chỉ dùng trên Staging/cục bộ):** `Demo@12345`
   - Gồm 10 tin đăng phụ phẩm, 5 đơn ở đủ trạng thái (`pending`, `confirmed`, `shipping`, `completed`), sổ carbon và 3 đánh giá thật qua trigger DB.
3. Sau khi kết thúc cuộc thi / quay video, chạy **`supabase/seed_demo_cleanup.sql`** để xóa sạch toàn bộ bản ghi `de...`, không đụng tới dữ liệu thật.
4. Chuẩn bị sẵn **2 trình duyệt (hoặc 1 thường + 1 ẩn danh)**:
   - Cửa sổ A: đăng nhập `farmer1@demo.agricycle.test`
   - Cửa sổ B: đăng nhập `buyer1@demo.agricycle.test`
5. Chuẩn bị sẵn 1 ảnh phụ phẩm nông nghiệp rõ nét (ví dụ rơm khô hoặc vỏ cà phê, kích thước 300 KB – 2 MB) trên máy/điện thoại để demo mục AI.
6. Kiểm tra chế độ **`PAYMENT_PROVIDER=none`** (chỉ COD — an toàn cho trình diễn, không phát sinh giao dịch ngân hàng).

> **Lưu ý về dữ liệu mẫu:** `supabase/seed_demo.sql` là script cũ có một số tên tỉnh trước sáp nhập để tương thích lịch sử. Trên giao diện lọc và form đăng mới, hệ thống chuẩn hóa về **34 tỉnh/thành theo Nghị quyết 202/2025/QH15**.

---

## 2. Kịch bản Demo 9 bước (~6 phút 30 giây)

### Bước 1 — Nông dân đăng bán phụ phẩm bằng giọng nói (45 giây)
- **Cửa sổ A (Farmer):** mở `/farmer/create`.
- **Thao tác:**
  1. Bấm micro trên **Trợ lý đăng bán bằng giọng nói** (hoặc chọn câu mẫu / nhập tay nếu môi trường ồn) với nội dung:
     > *"Tôi có 5 tấn rơm khô tại Khánh Hòa, muốn bán 2.000 đồng một ký."*
  2. Chỉ cho ban giám khảo thấy hệ thống tự tách: danh mục (`Rơm rạ`), tự quy đổi `5 tấn → 5.000 kg` khớp đơn giá `2.000 đ/kg`, ánh xạ địa phương `Khánh Hòa`.
  3. Điền/chỉnh thêm thông tin B2B ở Bước 3/3: **MOQ**, **độ ẩm tự khai**, **hình thức đóng gói**, **mùa thu hoạch**, và **giá sỉ bậc thang** (ví dụ từ `100 kg` giá `1.500 đ/kg`).
  4. **Nhấn mạnh:** Hệ thống **luôn dừng ở bước xem lại bản nháp — không bao giờ tự động đăng bán** khi nông dân chưa xác nhận.
- **Lời dẫn gợi ý:** *"Nông dân lớn tuổi chỉ cần nói một câu tiếng Việt tự nhiên, AgriCycle tự điền biểu mẫu và giữ bước xác nhận cuối cùng để tránh đăng sai."*

### Bước 2 — AI hỗ trợ nhận diện & soạn nội dung (40 giây)
- **Cửa sổ A:** mở `/ai`.
- **Thao tác:**
  1. Tải ảnh phụ phẩm (300 KB – 4 MB). Chỉ ra thông tin **ảnh được nén tự động ngay trên trình duyệt** trước khi gửi lên Server Action (`<= 2,4 MB` data URL).
  2. Bấm phân tích ảnh hoặc soạn mô tả tin đăng từ chip gợi ý.
  3. Chỉ rõ nhãn minh bạch **`"Kết quả AI — cần đối chiếu thực tế"`** (`verified: false`).
  4. **Nhấn mạnh:** AI **không tự suy diễn độ ẩm đo lường đã kiểm định** từ một tấm ảnh đơn lẻ.
- **Lời dẫn gợi ý:** *"Chúng tôi kết nối Gemini thật qua adapter có thể thay thế model, nhưng đặt sự trung thực lên hàng đầu: AI hỗ trợ gợi ý, không giả làm kết quả kiểm định."*

### Bước 3 — Doanh nghiệp tìm nguồn nguyên liệu, bảng giá & mùa vụ (45 giây)
- **Cửa sổ B (Buyer):** lần lượt mở `/browse` → `/prices` → `/seasons`.
- **Thao tác:**
  1. Trên `/browse`: dùng bộ lọc B2B nâng cao (số lượng cần mua `desiredQty` tách biệt tồn kho và MOQ, chỉ nhà cung cấp đã xác minh, lọc theo **34 tỉnh/thành**).
  2. Chuyển `/prices`: giải thích sự phân biệt **giá chào bán** vs **giá giao dịch thành công**, chỉ số **Min / Trung vị / Max** theo vùng. Chỉ rõ quy tắc chống bịa dữ liệu: **nhóm có `< 2` mẫu hiện `Chưa đủ mẫu (< 2)`**.
  3. Chuyển `/seasons`: lọc theo tháng thu hoạch và loại dữ liệu (`Tự khai báo` / `Dự kiến mùa vụ` / `Đã xác nhận`). Cho thấy lớp phủ chủ quyền **`Quần đảo Hoàng Sa (Việt Nam)`** và **`Quần đảo Trường Sa (Việt Nam)`** trên bản đồ.
- **Lời dẫn gợi ý:** *"Doanh nghiệp không chỉ nhìn một danh sách tin đăng rời rạc mà thấy nguồn cung theo mùa, mặt bằng giá thật và quy chuẩn chủ quyền Việt Nam trên bản đồ."*

### Bước 4 — Ghép nối cung–cầu thông minh & gom hàng đa nông hộ (50 giây)
- **Cửa sổ B:** mở `/sourcing`.
- **Thao tác:**
  1. Nhập bài toán thu mua thực tế: ví dụ cần **`20.000 kg` (20 tấn) rơm khô**, đặt độ ẩm tối đa, giá mục tiêu và khu vực nhận.
  2. Bấm chạy ghép nối: chỉ ra **điểm phù hợp 0–100 kèm giải thích từng yếu tố** (giá, tồn kho, MOQ, độ ẩm, khoảng cách).
  3. Trình bày **3 phương án gom hàng nhiều nông hộ** (`Tối ưu tổng chi phí`, `Giá nguyên liệu thấp nhất`, `Ít điểm lấy hàng nhất`), **bảng so sánh tổng chi phí thu mua (TCO)**, và phần còn thiếu (`shortfall_kg`) nếu thị trường chưa đủ 20 tấn.
  4. Bấm **Lưu kế hoạch gom hàng** (nếu đã đăng nhập Staging) hoặc **Thêm phương án vào giỏ hàng** để chứng minh chống phân bổ trùng (`unique(plan_id, listing_id)`).
- **Lời dẫn gợi ý:** *"Một hộ chỉ có 3–5 tấn nhưng nhà máy cần 20 tấn. AgriCycle tự gom nhiều hộ nhỏ và so sánh tổng chi phí thực tế chứ không chỉ nhìn giá rẻ nhất."*

### Bước 5 — Ước tính chi phí vận chuyển theo tải trọng & thể tích (45 giây)
- **Cửa sổ B:** mở `/logistics`.
- **Thao tác:**
  1. Nhập hoặc thêm nhiều điểm thu gom (tọa độ hợp lệ trong Việt Nam), khối lượng và loại phụ phẩm (ví dụ rơm rạ nhẹ nhưng cồng kềnh `130 kg/m³`).
  2. Cho thấy bộ tính xét cả **tải trọng (`kg`)** lẫn **thể tích (`m³`)**, tự đề xuất loại xe, số chuyến và phụ phí đa điểm dừng.
  3. Nhập thử một **báo giá vận tải thực tế** để so sánh cạnh **chi phí ước tính đường chim bay**.
  4. Chỉ rõ bản đồ điểm tập kết (`collection_hubs`) với **Hoàng Sa / Trường Sa**.
- **Lời dẫn gợi ý:** *"Chở rơm đầy thùng xe trước khi đạt tải trọng. Nếu chỉ tính theo kg như app thương mại thường thì giá cước sẽ sai rất xa."*

### Bước 6 — Đặt hàng COD có khóa chống trùng đơn (45 giây)
- **Cửa sổ B:** mở `/cart` → `/checkout`.
- **Thao tác:**
  1. Cho thấy giỏ hàng hiển thị đúng **giá sỉ bậc thang** và chặn thanh toán nếu chưa đạt MOQ (ví dụ `2.000 đ × 100 kg` với bậc `100 → 1.500 đ` = **`150.000 đ`**).
  2. Ở `/checkout`, chỉ thanh tiến trình 2 bước, tổng tiền đồng bộ trực tiếp từ DB (`quoteCheckout`), phương thức **COD** (`PAYMENT_PROVIDER=none`).
  3. Bấm đặt hàng và giải thích cơ chế **Idempotency Key (`order_idempotency_keys`)**: nếu mất mạng và bấm lại, DB trả về đúng đơn cũ, **không trừ tồn kho hai lần**.
- **Lời dẫn gợi ý:** *"Ở nông thôn mạng di động chập chờn rất dễ bấm nút đặt hàng hai lần. Chúng tôi khóa chống trùng ngay trong transaction PostgreSQL."*

### Bước 7 — Xác nhận giao hàng & quản lý vận đơn (35 giây)
- **Cửa sổ A (Farmer):** mở `/farmer/orders` → xác nhận đơn → mở biểu mẫu thu gọn **Cập nhật vận đơn (`upsertShipment`)**.
- **Cửa sổ B (Buyer):** mở `/profile/orders/[id]` để thấy trạng thái, mã vận đơn và mốc sự kiện cập nhật đồng bộ.
- **Lời dẫn gợi ý:** *"Mọi trạng thái đơn và hoàn kho tuân thủ ràng buộc ở tầng cơ sở dữ liệu — tách rõ khi nào tự hoàn kho và khi nào cần xác nhận nhập lại."*

### Bước 8 — Quét QR truy xuất nguồn gốc & cân bằng khối lượng (45 giây)
- **Cửa sổ A (Farmer):** mở `/farmer/batches` → mở mã lô (`AGC-...`) → bấm xem/quét **Hộ chiếu nguyên liệu số (`/passport/[batchCode]`)**.
- **Thao tác:**
  1. Mở `/passport/[batchCode]` ở **tab ẩn danh** để chứng minh phân quyền: người công khai vẫn xem được xuất xứ vùng, mục đích tái sử dụng, **trạng thái toàn vẹn chuỗi băm SHA-256 (`chain_valid`)** và **cân bằng khối lượng (`input_kg` / `dispatched_kg` / `delivered_kg` / `remaining_kg`)**, nhưng **không lộ địa chỉ nhà riêng, SĐT hay chi tiết vận đơn riêng tư**.
  2. Mở lại ở cửa sổ đã đăng nhập đúng quyền để thấy thông tin vận chuyển đầy đủ.
- **Lời dẫn gợi ý:** *"Chúng tôi dùng chuỗi băm SHA-256 append-only ngay trên PostgreSQL — chống sửa ngầm lịch sử lô hàng mà không tốn chi phí blockchain."*

### Bước 9 — Xem báo cáo Carbon ESG & phân tích kinh tế (50 giây)
- **Cửa sổ B:** mở `/carbon` → `/economics`.
- **Thao tác:**
  1. Trên `/carbon`: chỉ rõ thuật ngữ **`CO₂e giảm phát thải ước tính`**, nguồn hệ số, số lượng có bằng chứng giao nhận, phát thải vận chuyển ước tính (`0,12 kg CO₂e/tấn-km`), **CO₂e ròng**, và 4 nút xuất báo cáo chuyên nghiệp (**In/PDF**, **Excel `.xls` 4 sheet**, **CSV**, **JSON** — đều chống formula injection).
  2. Chuyển `/economics`: trình bày nhanh **tab Nông dân / HTX** (lợi nhuận ròng, gồm chi phí xử lý tránh được) và **tab Doanh nghiệp** (tự nhập giá tham chiếu để tính mức tiết kiệm — không bịa chuẩn thị trường).
- **Lời dẫn gợi ý:** *"Kết thúc vòng đời mỗi lô phụ phẩm, doanh nghiệp có ngay báo cáo ESG minh bạch để làm hồ sơ nội bộ, và nông dân nhìn rõ đồng lãi thực tế."*

---

## 3. Kế hoạch dự phòng khi Demo (Contingency Plan)

| Sự cố có thể gặp | Phương án xử lý ngay |
| --- | --- |
| **Micro phòng thi ồn / trình duyệt không hỗ trợ Web Speech API** | Chuyển ngay sang **ô nhập tay** hoặc **2 câu mẫu bấm nhanh** ngay trong `VoiceListingAssistant`. |
| **Mạng yếu / Gemini API phản hồi chậm** | Giải thích rõ cơ chế timeout & khôi phục trạng thái giao diện (`try/catch/finally`), chuyển sang tab tiếp theo hoặc dùng ảnh chụp màn hình đã lưu sẵn từ phiên Staging trước đó. |
| **Chưa có dữ liệu Staging mới nhất** | Demo trên bản cục bộ đã nạp dữ liệu kiểm thử hoặc dùng **5 đơn + 10 tin của `seed_demo.sql`** (không dùng tài khoản cá nhân). |
| **Bản đồ tải tile ngoài chậm** | Vẫn hiển thị rõ cấu trúc vùng địa lý, dữ liệu bảng bên dưới, giới hạn `VIETNAM_MAX_BOUNDS` và hai nhãn chủ quyền Hoàng Sa / Trường Sa. |
| **Ban giám khảo hỏi về thanh toán online** | Trả lời thẳng: chủ động giữ `PAYMENT_PROVIDER=none` (COD-only) cho giai đoạn an toàn đầu tiên; toàn bộ khung đối soát, webhook inbox và `payment_intents` đã có sẵn trong code chờ kiểm thử PayOS Sandbox. |
