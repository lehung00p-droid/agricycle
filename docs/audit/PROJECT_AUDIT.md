# AgriCycle Việt Nam | Báo cáo Phase 0

**Quyết định đề xuất — Giữ dự án, ưu tiên ổn định bản demo COD. Chưa đủ bằng chứng để kết luận sẵn sàng giao dịch thật.** Nhóm đã có mã nghiệp vụ và kiểm thử cho RFQ, nhắn tin, lô QR, carbon và quản lý tổ chức. Không cần xây lại. Hai rủi ro quan trọng nhất nằm ở bước đặt đơn và hiển thị giá.

## 1. Bản nào đã kiểm tra?

- Nguồn là AgriCycle-Source-Code.zip. Đối chiếu 286 tệp trong ZIP với [commit 18a5563](https://github.com/lehung00p-droid/agricycle/tree/18a55636d5f557438472ba7704eb93919af594b8) sau chuẩn hóa CRLF/LF, không thấy khác biệt. Khi kiểm tra, GitHub main và staging cùng trỏ tới commit này. Chưa xác minh commit đang triển khai trên Vercel.
- Kiểm kê tự động phạm vi toàn cây, đọc sâu các luồng trọng tâm và chạy bộ kiểm thử trên bản sao GitHub. Chỉ mục tìm được 61 điểm vào trang hoặc route, 52 hàm xuất trong các tệp actions.ts, 17 migration và 41 tên bảng public trong khai báo CREATE TABLE. Số lượng không phản ánh số chức năng đã hoàn thành.
- Windows, Node 24.24.0, npm 10.9.4 dùng cục bộ, Next 15.5.31, React 19.2.9, TypeScript, Tailwind 4. Cài theo lockfile với npm ci --ignore-scripts --no-audit --no-fund. Lần thử lấy npm qua pnpm gặp EPERM, đã dùng bản npm từ registry. Không dùng khóa thật. PAYMENT_PROVIDER=none theo mô tả và cấu hình chạy thử.
- Không sửa tệp ứng dụng, ghi dữ liệu thật, gửi email, kích hoạt thanh toán, áp migration vào Supabase hay triển khai. Bản thử bổ sung nằm riêng. Chưa đọc thủ công từng dòng và chưa thao tác mọi vai trò.

## 2. Bằng chứng kiểm thử

| Kiểm tra | Kết quả | Ý nghĩa |
|---|---|---|
| npm run test -- --maxWorkers=2 | 161/161 đạt, 27 tệp, 63,25 giây | Bộ test có sẵn |
| Vitest chạy riêng tests/unit và tests/sql với threads | 72/72 và 89/89 đạt | Cùng bộ trên, không cộng đôi |
| npm run typecheck, npm run lint, npm run build | Mỗi lệnh trả mã 0 | Lint sạch. Có cảnh báo công cụ next lint sắp ngừng và bộ nhớ đệm webpack xử lý chuỗi lớn |
| Kiểm tra bổ sung RPC tạo đơn | Hai ID khác nhau, tồn từ 500 xuống 300 | Xác nhận hành vi khi gửi hai lần. Chưa chứng minh giao diện tự gửi hai lần |
| Giỏ và CSV | Chạy trực tiếp các hàm mã nguồn với dữ liệu tự tạo | Xem mục 3 |
| Chrome cục bộ | 10 trang trả HTTP 200, không phát hiện tràn ngang toàn trang ở 8 chiều rộng | Không xác nhận mọi thành phần hiển thị hoặc dữ liệu tải thành công |
| E2E tài khoản, PostgreSQL đồng thời, dịch vụ thật | Chưa chạy | PGlite giả lập phần Supabase, không thay thế xác thực, Realtime, mạng và cơ sở dữ liệu thật |

**Vì sao 161 test đạt vẫn tìm được lỗi?** Bộ SQL kiểm tra giá lưu trong đơn, còn màn hình xác nhận tính riêng. Chưa có ca xuyên suốt so sánh hai con số với cùng một giỏ có bậc giá. Tương tự, thử gửi lại cùng ý định đặt hàng khác với thử hai đơn hợp lệ cạnh tranh lượng tồn cuối.

## 3. Những điểm cần sửa, theo thứ tự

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

## 4. Lịch diễn thử đề xuất

1. Dùng tài khoản và dữ liệu minh họa ở môi trường biệt lập. Chọn một tin giá đơn, MOQ 1, còn đủ hàng, tự lấy, COD. Ghi giá và số lượng trước khi đặt. Không gửi lại nếu phản hồi chậm, kiểm tra lịch sử đơn trước.
2. Người bán xác nhận, chuyển giao và hoàn thành. Kiểm tra đúng số đơn, lượng còn lại và trạng thái tiền. Trình diễn yêu cầu báo giá trên lô riêng để tránh nhầm hai luồng.
3. Dùng ảnh nhỏ và câu hỏi đã thử cho AI. Nêu rõ giá dựa trên tin đang rao. Trình diễn QR của lô thử được phép công khai và giải thích CO₂e là ước tính.
4. Nếu chưa chạy qua được bước nào, bỏ bước ấy khỏi demo trực tiếp hoặc dùng video đã ghi và nói rõ. Không dùng số liệu thử làm doanh số hay số người dùng thật.

## 5. Quyết định và tài liệu kèm theo

**Đạt kiểm tra tự động ở local. Chưa đạt điều kiện xác nhận vận hành thực tế.** Ưu tiên A01–A06 trước khi thử giao dịch rộng. Kiểm tra lại trên Supabase riêng có đủ 17 migration và tài khoản tổng hợp. Không cần chuyển khóa production cho người kiểm tra. Chưa có căn cứ để coi chức năng chưa kiểm chứng là lỗi.

Bộ phụ lục gồm FEATURE_MATRIX.md, ROUTES.csv, ACTIONS.md, DATABASE_AUDIT.md, DATABASE_ERD.md, TESTS.txt và hồ sơ bàn giao. Các số dòng áp dụng cho commit trên. Hai script kiểm tra thêm chỉ dùng trong bản sao dự án và không phải bản vá.
