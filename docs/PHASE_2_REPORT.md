# AgriCycle — Phase 2 UI/UX Upgrade Report (`feature/phase-2-ui-ux`)

- **Ngày thực hiện:** 2026-12-29
- **Nhánh làm việc:** `feature/phase-2-ui-ux` (tách từ `feature/phase-1-stability` @ `74a3b74`)
- **Trạng thái `main` / Production / Database:** **KHÔNG chỉnh sửa `main` (`18a5563`), KHÔNG sửa migration cũ/mới, KHÔNG push, KHÔNG merge, KHÔNG deploy.**
- **Nguyên tắc dữ liệu:** Không tạo thống kê giả, không tự bịa giá thị trường hay chỉ số CO₂e. Mọi số liệu đều đến từ truy vấn DB hoặc phép tính trực tiếp trên dữ liệu tin đăng/cấu hình.
- **Bảo toàn bắt buộc:** `VIETNAM_MAX_BOUNDS`, lớp phủ chủ quyền **Quần đảo Hoàng Sa (Việt Nam)** & **Quần đảo Trường Sa (Việt Nam)**, danh mục **34 tỉnh/thành sau sáp nhập (`Nghị quyết 202/2025/QH15`)**, `PAYMENT_PROVIDER=none`, và toàn bộ bản vá Phase 1 (`A01`–`A09` + cô lập giỏ hàng).

---

## 1. Tổng hợp nâng cấp UI/UX (14 hạng mục)

| # | Hạng mục | Tệp chính | Nội dung nâng cấp |
| --- | --- | --- | --- |
| 1 | Trang chủ — Giá trị kinh tế tuần hoàn | `src/app/page.tsx`, `src/app/globals.css` | Bổ sung mục **3 bước biến phụ phẩm thành tài nguyên** (`.circular-flow`) và empty state cho bảng xếp hạng tháng khi chưa có giao dịch. |
| 2 | Tìm kiếm nhanh phụ phẩm | `src/app/page.tsx`, `src/app/globals.css` | Thêm thanh tìm kiếm nhanh `.hero-search` ngay trong hero + 5 chip gợi ý (`Rơm khô`, `Vỏ trấu`, `Bã cà phê`, `Vỏ dừa`, `Phân chuồng`) dẫn thẳng tới `/browse?q=...`. |
| 3 | Thẻ sản phẩm (`ListingCardView`) | `src/components/listing-card.tsx` | Làm nổi bật nhãn **Đã xác minh**, **Sắp hết**, **Hết hàng**, huy hiệu **Giá sỉ từ**, tồn kho, MOQ, độ ẩm tự khai và khu vực; đồng bộ tỷ lệ skeleton `aspect-[3/2]`. |
| 4 | Trang chi tiết tin đăng | `src/app/browse/[id]/page.tsx` | Thêm breadcrumb (`Chợ phụ phẩm / Danh mục / Tên tin`) và lưới 4 ô thông số chính (`.b2b-spec-grid`: Giá niêm yết, Tồn kho, MOQ, Độ ẩm tự khai). |
| 5 | Bảng giá sỉ nổi bật | `src/app/browse/[id]/page.tsx`, `src/components/listing-card.tsx`, `src/app/cart/page.tsx` | Hiển thị bảng giá sỉ theo bậc (`.bulk-tier-grid`) kèm `%` tiết kiệm tính từ giá gốc; nhắc mua thêm trong giỏ hàng khi có bậc giá tiếp theo. |
| 6 | Bộ lọc chợ phụ phẩm gọn & rõ | `src/app/browse/page.tsx` | Tách hàng lọc chính (`q`, `category`, `region`, `sort`, `Lọc`) và ngăn **Bộ lọc B2B nâng cao** (`<details open={hasAdvancedFilters}>`), kèm thanh chip bộ lọc đang áp dụng (`X` bỏ từng mục / `Xóa tất cả`). |
| 7 | Dashboard theo vai trò | `src/app/dashboard/page.tsx` | Thêm lưới **Lối tắt** riêng cho `farmer`, `buyer`, `admin`; hiển thị danh sách **Đơn gần đây** bấm được cho người mua kèm `StatusBadge` và `tabular-nums`. |
| 8 | Đơn giản hóa form đăng bán | `src/components/listing-form.tsx` | Chia thành **3 bước đánh số** (`Bước 1/3` Thông tin & Giá bán kèm gợi ý Trợ lý AI, `Bước 2/3` Khu vực & Điểm lấy hàng 34 tỉnh/thành, `Bước 3/3` Mô tả & Tùy chọn bán sỉ B2B thu gọn, tự mở khi sửa tin có thông số B2B). |
| 9 | Giỏ hàng & Checkout | `src/app/cart/page.tsx`, `src/app/checkout/checkout-form.tsx` | Thanh tiến trình 2 bước (`1. Giỏ hàng → 2. Xác nhận đặt hàng`), ảnh thumbnail, tiết kiệm sỉ, khóa nút Thanh toán khi lỗi MOQ, thanh tiến độ **miễn phí vận chuyển**, thẻ lựa chọn radio dễ bấm (`≥48px`), tăng chiều cao ô số lượng trên mobile. |
| 10 | Bản đồ & Logistics | `src/app/logistics/page.tsx`, `src/app/logistics/logistics-client.tsx` | Thêm 3 thẻ chỉ số thực (`Điểm tập kết`, `Khu vực có nguồn cung`, `Tin đang mở bán`, báo lỗi rõ khi query lỗi thay vì hiện `0`), làm nổi bật tổng cước & chi phí tham khảo/kg kèm ghi chú `đường chim bay — không phải báo giá chính thức`. |
| 11 | AI Workspace | `src/app/ai/ai-workspace.tsx` | Thẻ tóm tắt 3 công cụ AI, chip gợi ý câu hỏi mẫu (chỉ điền sẵn textarea, không giả lập AI), ảnh preview thumbnail cạnh kích thước nén, nút **Sao chép nháp** kèm phản hồi trạng thái. |
| 12 | Báo cáo Carbon ESG & In/PDF | `src/app/carbon/page.tsx`, `src/app/carbon/print-button.tsx`, `src/app/globals.css` | Nút **In / Lưu PDF** (`@media print` ẩn header/dock/footer), icon trên 4 KPI card, cột **Tỷ trọng (`%`)** kèm thanh tiến độ tính từ dữ liệu thật theo danh mục. |
| 13 | Loading skeleton & song ngữ | `src/app/{dashboard,logistics,ai,carbon,organizations}/loading.tsx`, `src/lib/i18n/catalog.ts` | Thêm 5 route `loading.tsx` riêng; bổ sung đầy đủ **79 khóa dịch VI → EN** (`0` duplicate, `0` missing). |
| 14 | Light/Dark & Responsive | `src/app/globals.css` | Dùng biến màu ngữ nghĩa toàn cục (`var(--card)`, `var(--primary)`, `var(--good-bg)`, `var(--warn-bg)`, `var(--bad-bg)`) cho đồng bộ Light/Dark và mọi breakpoint `390px` / `768px` / `1440px`. |

---

## 2. Kết quả kiểm thử & build tự động

| Kiểm tra | Kết quả |
| --- | --- |
| `npm run lint` | **PASS** — `0` errors, `0` warnings |
| `npm run typecheck` | **PASS** — `0` errors |
| `npm test -- --maxWorkers=1` | **PASS** — `29/29` test files, **`170/170` tests** |
| `npm run build` (loopback env, `PAYMENT_PROVIDER=none`) | **PASS** — `51/51` routes built |
| `node tests/local-http.cjs` | **PASS** — `8/8` checks |
| Thay đổi `supabase/migrations/` | **Không có** (`0` migration mới/sửa trong Phase 2) |

---

## 3. Kiểm chứng trình duyệt thực tế (Playwright Headless Chromium)

Chạy trực tiếp trên bản `next start` (loopback env + mock REST trả mảng rỗng, không dùng dữ liệu giả):

- **Ma trận 30/30 lượt kiểm tra PASS (`0` lỗi, `0` `pageerror`):**
  - **Viewports:** Desktop `1440×900`, Tablet `768×1024`, Mobile `390×844`
  - **Routes:** `/`, `/browse`, `/browse?view=map`, `/cart`, `/logistics`, `/ai`, `/carbon`, `/phuong-phap-tinh`, `/login`, `/register`
  - **Tiêu chí:** `HTTP 200`, có `<h1>` hiển thị (kể cả `/cart`), **`overflow = 0`** ở cả 30 lượt.
  - **Chủ quyền bản đồ:** `/browse?view=map` và `/logistics` đều hiển thị đầy đủ **`Quần đảo Hoàng Sa (Việt Nam)`** và **`Quần đảo Trường Sa (Việt Nam)`** trên cả Desktop, Tablet và Mobile.
- **Kiểm tra tương tác trực tiếp:**
  - Tìm kiếm nhanh trên `/` (`Rơm khô`) → điều hướng đúng `/browse?q=R%C6%A1m+kh%C3%B4` (**PASS**)
  - Chip câu hỏi mẫu trên `/ai` → điền sẵn `#ai-desc` (**PASS**)
  - Chuyển Light ↔ Dark mode → bật `.dark` trên `<html>` (**PASS**)
  - Chuyển ngôn ngữ `VI ↔ EN` → tiêu đề `/` đổi sang `"A second life for by-products."` (**PASS**)

---

## 4. Giới hạn còn tồn tại (chưa xác minh ở môi trường thật)

- Kiểm chứng trình duyệt cục bộ dùng mock REST rỗng (chưa đăng nhập trên Supabase Staging), nên giao diện danh sách có ảnh thật, chi tiết `/browse/[id]` có bậc giá thật, `/dashboard` theo vai trò, `/farmer/create`, và `/checkout` có hàng cần kiểm tra thêm khi có dữ liệu Staging ở **Phase 5** hoặc sau khi áp migration Phase 1.
- Chưa test API Gemini live với ảnh sau nén trong trình duyệt thực.
- Chưa merge vào `main` và chưa deploy Vercel.
