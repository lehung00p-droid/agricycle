# Bằng chứng kiểm thử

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


Thử bổ sung nằm trong evidence. Đặt phase0-replay.test.ts trong tests/sql của bản sao biệt lập, chạy nguyên file với Vitest. Kỳ vọng của file này xác nhận hành vi hiện tại có thể tạo 2 đơn. Sau khi sửa cần thay bằng tiêu chí A01. probe.cjs chạy từ gốc bản sao đã cài dependencies.