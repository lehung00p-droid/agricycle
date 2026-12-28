# Kiểm tra quyền theo chức năng

Đã chạy tests/sql/rls, rfq-messaging, organizations-b2b, enterprise-advisors, carbon-esg và các ca settlement trên PGlite. Đối chiếu từng câu kiểm thử trong TESTS.txt. Chưa chứng nhận an toàn production. Auth, storage và role được giả lập bằng tests/sql/supabase-stub.sql. Không thử tấn công, không kiểm tra khóa thật.

| Ai | Phạm vi phải xác nhận lại trên staging |
|---|---|
| Khách | Chỉ xem dữ liệu công khai và phần QR được phép |
| Người mua A và B | Mỗi bên xem đơn của mình. Kiểm tra đổi phiên trên cùng máy vì tên kho giỏ localStorage là agricycle-cart |
| Người bán | Chỉ thao tác mặt hàng thuộc mình trong đơn nhiều người bán |
| Thành viên hai HTX | Quyền nhập CSV, mời, xem tài chính theo tổ chức, thử lại sau thu hồi |
| Nhân viên quản trị | Xem nhật ký, kiểm duyệt đúng vai trò. Không thử hoàn tiền thật |

Trước pilot rà cấu hình riêng tư của tệp, thời hạn phiên, quota Upstash, email và phản hồi lỗi dưới môi trường tách biệt.
