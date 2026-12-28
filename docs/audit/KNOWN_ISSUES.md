# Những điểm cần sửa, theo thứ tự

### A01 · Ưu tiên cao nhất · Có thể tạo hai đơn COD khi gửi lại

**Tái hiện trên PGlite.** Trong kịch bản của tests/sql/organizations-b2b.test.ts, người mua gọi place_order hai lần cùng tin, số lượng 100, COD, tự lấy. Tồn ban đầu 500. Hai ID khác nhau, tồn sau hai lần là 300. Hai lệnh mua chủ ý như vậy là hợp lệ. Vấn đề là hệ thống thiếu mã nhận biết lần thử lại của cùng một ý định mua khi phản hồi đầu bị mất.

Căn cứ ở src/app/checkout/checkout-form.tsx, src/app/checkout/actions.ts và supabase/migrations/20261226000100_organizations_marketplace_b2b.sql dòng 480–581. Nút có khóa khi pending, nhưng payload không mang mã yêu cầu ổn định. Không có bằng chứng đơn thật đã bị nhân đôi.

**Sửa và nghiệm thu.** Tạo mã cho từng lần xác nhận, giữ qua retry, ràng buộc duy nhất theo người mua và mã trong cùng giao dịch DB. Gửi lại cùng mã và nội dung trả ID cũ, tồn 400. Cùng mã nhưng đổi nội dung phải yêu cầu xác nhận mới. Mua lần khác có mã mới được phép. Thử cả mất phản hồi và hai yêu cầu song song. Cần migration tương thích và test trước khi đưa lên web.

### A02 · Ưu tiên cao nhất · Giá sỉ trước và sau khi đặt có thể lệch

**Đã chạy từng thành phần, chưa chạy E2E.** Giá gốc 2.000 đ, bậc 100 đơn vị giá 1.500 đ, tự lấy. cartTotal trả 200.000 đ. Test SQL kiểm tra dòng đơn có giá 1.500 đ × 100, tức 150.000 đ. Chênh 50.000 đ. Nếu ngưỡng miễn phí nằm giữa hai số này, phí vận chuyển cũng có thể khác. Chỉ phát sinh khi lô có cấu hình giá sỉ phù hợp.

Căn cứ ở src/lib/cart-store.ts, src/app/checkout/actions.ts:30 chỉ lấy giá gốc, checkout-form.tsx:71–77 tính tổng, migration B2B dòng 556, 567, 573 và 581 dùng effective_unit_price. Trang chi tiết có hiển thị bậc giá.

**Sửa và nghiệm thu.** Dùng một hàm báo giá phía server chung với đặt hàng. Trả về đơn giá hiệu lực, từng dòng, phí và tổng. Kiểm tra lại khi thay đổi số lượng hoặc cách nhận. Nếu giá hoặc phí thay đổi ở bước chốt, yêu cầu xác nhận lại. Thử 49, 50, 99, 100 đơn vị cùng hai phương thức giao. Không tin giá do trình duyệt gửi.

### A03 · P1 · CSV có thể công khai nhầm tin

**Đã tái hiện ở trình đọc.** Với tiêu đề title,price,stock,status và dòng Rice Straw,2000,120000,HIDDEN, hàm parseAndValidateListingCsv trả active, không báo lỗi. Hàm src/modules/organizations/csv.ts chỉ nhận chính xác hidden, các giá trị khác trở thành active. actions.ts:125 chuyển validRows cho bulk_create_listings, SQL B2B dòng 635 cũng mặc định active. Chưa đăng tin thật.

Chuẩn hóa chữ hoa thường, từ chối trạng thái không hợp lệ, phân biệt thiếu cột với giá trị sai. Hiển thị số tin sẽ công khai trước khi nhập. Kiểm thử hidden, HIDDEN, lỗi chính tả và cột trống. Khi demo chỉ dùng hidden viết thường và kiểm tra bản xem trước.

### A04 · P1 · MOQ có thể vượt giới hạn đặt

**Tái hiện ở parser và đối chiếu ràng buộc.** Tin thử có tồn 120.000 và min_order_qty=100001 qua được parser. src/modules/organizations/schemas.ts cho tới 1.000.000, còn src/lib/validation.ts và place_order giới hạn 100.000 mỗi tin. Một tin như vậy không thể đặt qua checkout thông thường. Giỏ cũng có thể giảm xuống dưới MOQ vì CartCheck không mang MOQ. DB có chặn khi đặt.

Đồng bộ giới hạn cho nhập CSV, chỉnh sửa, RFQ và đặt đơn. Nếu giữ trần 100.000 thì từ chối 100.001 ngay khi nhập. Phân biệt giới hạn theo đơn vị bán với khối lượng kg. Hiển thị số lượng thiếu tại giỏ.

### A05 · P1 · Bộ lọc MOQ dùng sai đại lượng

**Đối chiếu mã.** src/app/browse/page.tsx ghi “Số lượng tối thiểu (MOQ)”, src/lib/queries.ts lại dùng gte("stock", p.minQty). Ví dụ tin còn 100 bó nhưng yêu cầu mua ít nhất 50 bó vẫn lọt khi người mua tìm 10 bó. Nếu mục tiêu chỉ là tìm tồn, đổi nhãn thành “Còn ít nhất”. Nếu mục tiêu là mua được 10 bó thì lọc cả stock ≥ 10 và min_order_qty ≤ 10, tách đơn vị.

### A06 · P1 · Ảnh AI có thể bị từ chối trước khi tới Gemini

**Đối chiếu giới hạn mã, chưa gọi Gemini.** src/app/ai/ai-workspace.tsx cho chọn 4 MiB, gọi readAsDataURL và chuyển base64 trong Server Action. src/modules/ai/schemas.ts chấp nhận khoảng 5,6 triệu ký tự. next.config.mjs chưa đặt bodySizeLimit. Bản Next cài từ lockfile dùng mặc định 1 MiB tại next/dist/server/app-render/action-handler.js:529–531. Riêng ảnh 1 MiB sau base64 đã vượt giới hạn. Nếu lệnh lỗi trước khi trả về, cần bảo đảm UI thoát trạng thái bận.

Nén hoặc đổi kích thước trước khi gửi, kiểm tra tổng số byte, xử lý ngoại lệ và giải phóng trạng thái bận trong finally. Cân nhắc lưu riêng tư rồi gửi tham chiếu. Thử ảnh 300 KB, 1 MiB, 4 MiB và provider mất kết nối. Khi demo chuẩn bị ảnh thật dưới 500 KB đã thử trước và sẵn mô tả văn bản.

### A07 · P1 · Dữ liệu B2B chưa đi xuyên suốt từ form đến tin bán

src/app/farmer/actions.ts gửi các trường cơ bản khi tạo tin. Không thấy MOQ, độ ẩm, đóng gói và giá bậc trong payload này. CSV hỗ trợ một số trường, nhưng trong thử nghiệm cột bulk_tiers bị bỏ qua không cảnh báo dù SQL hỗ trợ. Bổ sung trình sửa bậc giá và hiển thị cột CSV không nhận diện. Kiểm tra tạo → mở lại → sửa → chợ → chốt giá.

### A08 · P2 · Có hàm nhưng chưa thấy điểm gọi giao diện

Quét tham chiếu trong src không tìm thấy nơi gọi upsertShipment ngoài src/modules/logistics/actions.ts:56 và updateOrganization ngoài src/modules/organizations/actions.ts:40. Có truy vấn đọc vận đơn. Cần thử với tài khoản đúng vai trò trước khi kết luận hoàn toàn thiếu chức năng. Nếu chưa có, thêm thao tác tạo, cập nhật và hiển thị kết quả. Chưa nên hứa theo dõi xe trực tiếp.

### A09 · P2 · Kiểm thử B2B phụ thuộc thứ tự

Chạy riêng ca “imports valid rows” bằng bộ lọc tên trên bản thử bổ sung gặp FORBIDDEN. Chạy đủ bốn ca trong tệp thì đạt, bao gồm các khẳng định về tồn và ID. Tách dữ liệu mời thành viên, gán quyền và tổ chức vào phần chuẩn bị độc lập để một ca có thể chạy riêng. Đây là quan sát về cách kiểm thử, không phải kết luận người dùng thật bị từ chối.
