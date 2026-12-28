# AgriCycle — Hỏi đáp khó với Ban Giám khảo (Judge Q&A)

Tài liệu chuẩn bị **12 câu hỏi hóc búa** thường gặp tại các cuộc thi sáng tạo khởi nghiệp công nghệ, kèm câu trả lời ngắn gọn (30 giây), bằng chứng kỹ thuật thực tế trong repo và **giới hạn trung thực** (tuyệt đối không phóng đại).

---

## A. Sản phẩm & Thị trường

### 1. AgriCycle khác gì Shopee, Facebook Marketplace hay thương lái truyền thống?
- **Trả lời 30 giây:** Sàn TMĐT thường tối ưu cho giao dịch **1 người bán → 1 người mua → gói hàng nhỏ**. Ngược lại, phụ phẩm nông nghiệp là bài toán **B2B gom nguồn phân tán**: mỗi nông hộ chỉ có vài tấn nhưng nhà máy cần vài chục tấn đúng độ ẩm, đúng mùa và xe tải phù hợp thể tích. AgriCycle giải quyết đúng chuỗi đó: ghép nối & gom hàng đa hộ, tính cước theo tải trọng–thể tích, truy xuất QR và báo cáo Carbon ESG ước tính.
- **Bằng chứng trong dự án:** `/sourcing`, `/logistics`, `/seasons`, `/demands`, `/rfq`, `/prices`, `/economics`, `/passport/[batchCode]`, `/carbon`.
- **Giới hạn trung thực:** Hiện chưa thay thế hoàn toàn vai trò kiểm tra chất lượng vật lý tại bãi/ruộng — bước đầu AgriCycle chuẩn hóa thông tin và quy trình kết nối.

### 2. Nông dân lớn tuổi hoặc ít rành công nghệ có sử dụng được không?
- **Trả lời 30 giây:** Chúng tôi thiết kế mobile-first với vùng chạm lớn (`≥44px`), chia form đăng bán thành 3 bước ngắn gọn, tách riêng danh mục **34 tỉnh/thành sau sáp nhập** để dễ chọn địa bàn, và đặc biệt là **đăng bán bằng giọng nói tiếng Việt**: chỉ cần đọc một câu tự nhiên là hệ thống điền nháp, nông dân xem lại rồi bấm đăng.
- **Bằng chứng trong dự án:** `src/modules/voice/parser.ts`, `src/components/voice-listing-assistant.tsx`, `src/components/listing-form.tsx` (3 bước + tùy chọn B2B thu gọn).
- **Giới hạn trung thực:** Web Speech API phụ thuộc quyền micro và chất lượng trình duyệt/tiếng ồn thực địa; hệ thống luôn có fallback nhập tay và cần thử nghiệm thực tế với nhóm nông dân địa phương.

### 3. Đã có bao nhiêu người dùng thật và giao dịch thật?
- **Trả lời 30 giây:** Ở giai đoạn dự thi này, AgriCycle đã hoàn thiện và triển khai bản web trực tuyến (`agricycle-vn.vercel.app`) ở chế độ thử nghiệm COD-only, kèm các dữ liệu kiểm thử tách biệt để chứng minh quy trình đầu cuối. Chúng tôi **không** đưa số liệu người dùng hay GMV giả; mục tiêu ngay sau cuộc thi là pilot thực địa với 1–2 HTX để đo chỉ số chuyển đổi và chi phí thu gom thật.
- **Bằng chứng trong dự án:** `docs/OPERATIONS.md`, `supabase/seed_demo.sql` / `seed_demo_cleanup.sql`.
- **Giới hạn trung thực:** Chưa có doanh thu thương mại hay số lượng giao dịch quy mô lớn được kiểm toán.

### 4. Mô hình kinh doanh kiếm tiền từ đâu? Có thu phí nông dân không?
- **Trả lời 30 giây:** Chúng tôi **miễn phí đăng bán cho nông hộ** để xây dựng độ phủ nguồn cung. Doanh thu thương mại dự kiến đến từ phía có nhu cầu và ngân sách rõ ràng: (1) gói thuê bao **B2B/HTX** (quản lý đội nhóm RBAC, RFQ, nhập CSV hàng loạt), (2) phí **kết nối logistics / điều phối gom đa hộ**, và (3) gói **báo cáo ESG & truy xuất nguồn gốc QR** cho doanh nghiệp chế biến/xuất khẩu.
- **Bằng chứng trong dự án:** Kiến trúc tổ chức đa vai trò (`/organizations`), báo cáo 4 định dạng (`/carbon`), API mở (`/developers`).
- **Giới hạn trung thực:** Biểu phí cụ thể chưa kiểm chứng khả năng chi trả thực tế (willingness-to-pay) — sẽ xác thực trong đợt pilot.

---

## B. Công nghệ & Trí tuệ Nhân tạo (AI)

### 5. AI trong AgriCycle là thật hay chỉ là câu trả lời gán cứng (hardcode)? Độ chính xác bao nhiêu?
- **Trả lời 30 giây:** Hoàn toàn là tích hợp **Gemini AI thật** phía server thông qua kiến trúc adapter (`gemini` / `openai` / `unconfigured`) để dễ thay model sau này. Mọi phản hồi đều gắn `verified: false` cùng nhãn **`"Kết quả AI — cần đối chiếu thực tế"`**. Chúng tôi **không** tự nhận độ chính xác % khi chưa có bộ ảnh gán nhãn lớn và cấm AI suy diễn độ ẩm kiểm định từ một bức ảnh đơn lẻ.
- **Bằng chứng trong dự án:** `src/modules/ai/provider.ts`, `src/modules/ai/schemas.ts`, `src/lib/image-compress.ts` (nén ảnh phía client), `src/app/ai/ai-workspace.tsx`.
- **Giới hạn trung thực:** Chưa thực hiện benchmark độ chính xác trên tập dữ liệu thực địa lớn; chi phí API có giới hạn tốc độ qua rate-limit.

### 6. Tại sao dùng chuỗi băm SHA-256 trong PostgreSQL thay vì Blockchain?
- **Trả lời 30 giây:** Trong nông nghiệp tuần hoàn ở Việt Nam, mục tiêu cốt lõi là **chống sửa ngầm lịch sử lô hàng** và **giữ chi phí gần bằng 0**. Chuỗi băm `prev_hash → event_hash` append-only trên PostgreSQL đáp ứng trực tiếp việc phát hiện chỉnh sửa trái phép (`chain_valid: boolean`), tra cứu tức thời và không phát sinh phí gas hay rào cản vận hành node như blockchain.
- **Bằng chứng trong dự án:** `supabase/migrations/20261226000300_logistics_passport.sql`, `20261229000300_phase4_business_esg.sql` (cân bằng khối lượng), `src/app/passport/[batchCode]/page.tsx`.
- **Giới hạn trung thực:** Chuỗi băm nội bộ bảo vệ tính toàn vẹn trước sửa đổi trái phép thông thường, không thay thế chứng nhận độc lập nếu một bên thứ ba yêu cầu lưu trữ phân tán xuyên tổ chức.

### 7. Bản đồ có dùng tọa độ giả không? Làm sao bảo vệ quyền riêng tư của nông hộ?
- **Trả lời 30 giây:** Tuyệt đối **không** sinh tọa độ giả từ hash ID hay đẩy các tỉnh miền Bắc/Trung về một vùng mặc định. Vị trí lấy hàng riêng tư (`pickup_locations`) được bảo vệ bởi RLS; dữ liệu công khai và dự báo mùa vụ chỉ hiển thị tọa độ làm tròn `0,1°` theo khu vực. Đồng thời bản đồ luôn giữ nguyên `VIETNAM_MAX_BOUNDS` và lớp phủ chủ quyền **Quần đảo Hoàng Sa (Việt Nam)** & **Quần đảo Trường Sa (Việt Nam)**.
- **Bằng chứng trong dự án:** `src/lib/geo.ts`, `LeafletMap` / `<VietnamIslandsOverlay />`, `tests/unit/geo.test.ts`.
- **Giới hạn trung thực:** Ước tính cước hiện dùng khoảng cách đường chim bay (`haversine`) và ghi rõ nhãn ước tính — chưa nối API định tuyến đường bộ trả phí theo thời gian thực.

### 8. Hệ thống đảm bảo bảo mật và cô lập dữ liệu giữa nhiều hợp tác xã như thế nào?
- **Trả lời 30 giây:** Mọi kiểm tra quyền diễn ra trực tiếp ở tầng **PostgreSQL Row-Level Security (RLS)** theo thành viên và vai trò tổ chức (`is_org_member`, `has_org_role`, `my_role()`), không chỉ ẩn nút trên giao diện. Ngoài ra có khóa chống đặt đơn trùng (`order_idempotency_keys`), giới hạn tốc độ bằng Upstash Redis, kiểm tra mật khẩu rò rỉ HIBP k-anonymity miễn phí, và `npm audit` đạt **0 lỗ hổng**.
- **Bằng chứng trong dự án:** 20 migration trong `supabase/migrations/`, `src/lib/rate-limit.ts`, `src/lib/password-breach.ts`, `tests/sql/organizations-b2b.test.ts`.
- **Giới hạn trung thực:** 3 migration mới (Phase 1, 3, 4) chưa được áp lên Supabase Staging/Production thật và `tests/sql/pg16-races.cjs` cần chạy trên môi trường có PostgreSQL 16 Server.

---

## C. Vận hành & Tài chính

### 9. Tại sao hiện tại chỉ hỗ trợ COD mà chưa tích hợp thanh toán online?
- **Trả lời 30 giây:** Đây là quyết định **quản trị rủi ro chủ động** (`PAYMENT_PROVIDER=none`). Trước khi xử lý tiền thật qua cổng thanh toán, chúng tôi đã thiết kế và sửa xong toàn bộ lỗi đối soát nghiêm trọng (bao gồm kịch bản hủy một phần `150.000 đ → 50.000 đ` phải rơi vào trạng thái giữ đối soát, chặn giao hàng và phê duyệt kép khi hoàn tiền). Khi có pháp nhân/Sandbox được cấp phép, hệ thống sẽ mở lại PayOS trên Staging theo checklist đã có sẵn.
- **Bằng chứng trong dự án:** `docs/OPERATIONS.md`, `docs/PRODUCTION_CHECKLIST.md`, migration `20261225000300_reconciliation.sql`.
- **Giới hạn trung thực:** Chưa chạy kiểm thử giao dịch thực với PayOS Sandbox hoặc ngân hàng thật.

### 10. Khi gom hàng từ 5 nông hộ (20 tấn), làm sao tránh vỡ kèo hoặc bán trùng tồn kho?
- **Trả lời 30 giây:** Thuật toán gom hàng kiểm tra tồn kho và MOQ theo thời gian thực và chặn phân bổ trùng bằng cả code TS lẫn ràng buộc DB `unique(plan_id, listing_id)`. Khi chuyển thành đơn hàng thật (`place_order`), hệ thống dùng transaction khóa dòng và `order_idempotency_keys` để không bao giờ trừ tồn kho 2 lần. Nếu tổng nguồn chưa đủ, hệ thống báo rõ **`shortfall_kg`** thay vì hứa suông.
- **Bằng chứng trong dự án:** `src/modules/sourcing/matcher.ts`, `supabase/migrations/20261229000100_phase1_stability.sql`, `20261229000200_phase3_innovation.sql`.
- **Giới hạn trung thực:** Rủi ro vận hành ngoài đời thực (hộ nông dân đổi ý sau khi chốt đơn COD, chất lượng thực tế lệch khai báo) cần thêm cơ chế cọc/hợp đồng khung với HTX ở giai đoạn pilot.

---

## D. Bền vững & ESG

### 11. Số liệu CO₂e của AgriCycle có bán được thành tín chỉ carbon không?
- **Trả lời 30 giây:** **Không — chúng tôi nói rõ điều này ngay trên giao diện và file xuất.** AgriCycle dùng cụm từ **`CO₂e giảm phát thải ước tính`** tính từ hệ số danh mục tham khảo trừ phát thải vận chuyển ước tính (`0,12 kg CO₂e/tấn-km`), phục vụ quản trị nội bộ và minh bạch hóa báo cáo ESG. Muốn phát hành tín chỉ carbon phải có quy trình MRV và tổ chức kiểm định độc lập (ISO 14064 / Verra / Gold Standard).
- **Bằng chứng trong dự án:** `src/modules/carbon/report.ts`, `src/app/carbon/page.tsx`, `src/app/phuong-phap-tinh/page.tsx`, `verified_carbon_credit: false`.
- **Giới hạn trung thực:** Hệ số phát thải hiện mang tính tham khảo danh mục; chưa tích hợp hệ số đo trực tiếp theo từng lô hay kiểm định bên thứ ba.

### 12. Rủi ro lớn nhất sau cuộc thi là gì và kế hoạch giảm thiểu ra sao?
- **Trả lời 30 giây:** Rủi ro lớn nhất không nằm ở phần mềm mà ở **chuẩn hóa thực địa**: độ ẩm/chất lượng phụ phẩm giữa các hộ không đồng đều và khả năng huy động xe tải địa phương đúng mùa vụ cao điểm. Giải pháp của chúng tôi là bắt đầu **rất hẹp nhưng sâu** — chọn 1 loại phụ phẩm chủ lực (ví dụ rơm khô hoặc vỏ cà phê) tại 1–2 HTX, đo lường thật chi phí gom–chở–hao hụt trước khi mở rộng sang vùng và danh mục tiếp theo.
- **Bằng chứng trong dự án:** Kiến trúc mở rộng linh hoạt theo danh mục & `unit_weight_kg` / mật độ thể tích `kg/m³` trong `src/modules/logistics/estimator.ts`.
- **Giới hạn trung thực:** Chưa có biên bản hợp tác (MOU) chính thức với HTX hay đơn vị vận tải thương mại.
