# Ma trận chức năng | 18a5563

“Có test” chỉ xác nhận phần đã chạy. “Chưa thấy” là khoảng trống so với lộ trình đề xuất, không tự động là yêu cầu cuộc thi. Mở ROUTES.csv để tìm tệp trang và ACTIONS.md để lần theo điểm gọi.

| Vai trò và việc | Bằng chứng trong kho | Tình trạng và việc tiếp theo |
|---|---|---|
| Khách xem trang chủ và chợ | src/app/page.tsx, browse/page.tsx, lib/queries.ts, tests/unit/carbon-format-cart | Trang mở local, có lọc giá, vùng, xác minh, độ ẩm, tìm kiếm và bản đồ. Sửa nhãn MOQ A05. Chưa thử dữ liệu hàng thật |
| Khách xem đánh giá | browse/[id]/page.tsx gọi getRatingSummary theo farmerId và listingId, getReviews theo listingId | Điểm người bán 5 sao và tin chưa có nhận xét có thể cùng đúng. Ghi rõ phạm vi, không coi là lỗi |
| Đăng ký, quên hoặc đặt lại mật khẩu | register, login, forgot-password, reset-password, auth/callback, auth/verify, src/lib/auth.ts | Có mã và kiểm thử validation. Cần thử email xác nhận, khôi phục phiên và khóa tài khoản trên Auth riêng |
| Người bán tạo, sửa tin, ảnh và bản đồ | farmer/create, farmer/listings/[id]/edit, farmer/actions.ts → create_listing, edit_listing | Có nghiệp vụ. Thiếu đường nhập đồng bộ B2B A07. Chưa kiểm tra Storage thật |
| Người mua giỏ, địa chỉ, đặt COD | cart, checkout, profile/orders, SQL place_order, tests/sql/orders | Có đặt hàng, trừ kho, snapshot và hủy. Cần A01, A02, A04, kiểm tra mất phản hồi và nhiều tài khoản |
| Người bán xử lý đơn | farmer/orders, lib/order-status.ts, SQL integrity | Có chờ, xác nhận, đang giao, hoàn tất, hủy. Chưa thấy luồng đầy đủ nhận từng phần, tải phiếu cân và hai bên chốt lại tiền |
| Thanh toán và đối soát | lib/payments, api/payments/webhook, admin/reconciliation, unit/payos và sql/settlement | Có logic online và kiểm thử offline. COD là lựa chọn triển khai theo nhóm. Không suy ra PayOS đang thu thật. Cọc và nhiều đợt chưa được chứng minh |
| Tin nhắn, thông báo | messages/[id]/chat-thread.tsx, modules/messaging, notification-bell, tests/sql/rfq-messaging | Đã có chat, đăng ký Realtime và kiểm thử quyền người tham gia. Schema tin gồm text và quote_card. Chưa thấy thoại và tệp trong luồng này |
| Nhu cầu và RFQ | demands, rfq/[id], modules/rfq/actions, tests/sql/rfq-messaging | Có tạo nhu cầu, trả giá, phản hồi và chuyển RFQ thành đơn. Bảng rỗng không chứng minh chức năng lỗi. Chưa thấy tối ưu chia một yêu cầu cho nhiều nguồn |
| HTX và doanh nghiệp | organizations/[slug], modules/organizations, tests/sql/organizations-b2b | Có lời mời, vai trò, xác minh, CSV và nhà cung cấp yêu thích. Sửa A03, A04, A07, A08 |
| Điểm gom và ước tính vận tải | logistics, modules/logistics/estimator, tests/unit/logistics-estimator | Có bảng phí tham khảo, số chuyến theo tải, phân biệt đường thẳng và km cung cấp. Chưa xét thể tích, lịch xe, ghép nhiều hộ và chia phí theo cân |
| Tài xế | modules/logistics/actions.ts, SQL logistics_passport | Có cấu trúc vận đơn. Chưa thấy dashboard tài xế, nhận chuyến, đấu giá cước hay GPS trực tiếp trong danh sách route |
| AI | ai/ai-workspace.tsx, modules/ai/provider.ts, actions.ts, tests/unit/ai-provider | Có ảnh, dự thảo tin, hỏi đáp và provider Gemini/OpenAI. Sửa A06. Chưa xác định độ chính xác thực địa, chưa thấy nhập giọng nói |
| Giá tham khảo | get_market_price_reference trong migration ai_intelligence | Nguồn chính là giá rao đang hoạt động chuẩn hóa theo kg, có thêm nhu cầu mua. Trung vị cần từ hai tin. Chưa phải giá chốt thực tế hay dự báo mùa vụ |
| Lô và QR | farmer/batches, passport/[batchCode], modules/passport, tests/sql/logistics-passport | Có tạo lô và thêm sự kiện. Cần quét QR trên điện thoại, kiểm chứng phạm vi công khai, cân bằng khối lượng khi tách gộp. Không hứa xác minh vật lý |
| Carbon, ESG và xếp hạng | carbon, phuong-phap-tinh, leaderboard, api/carbon/export, tests/sql/carbon-esg | Có sổ, xử lý đảo và báo cáo CSV/JSON. Chưa thấy xuất PDF/XLSX tại route này. Cần nguồn hệ số, chứng từ sử dụng và phạm vi phát thải trước khi tuyên bố tác động ròng |
| Quản trị | admin/users, categories, listings, reports, organizations, reconciliation, system | Có hàng đợi duyệt, báo cáo, đối soát và cấu hình. Cần diễn tập phân quyền vận hành. Chưa thấy quy trình tranh chấp đa bên có hạn xử lý, phiếu cân và hoàn một phần hoàn chỉnh |
| API và nội dung | developers, api/v1, knowledge, terms, privacy, healthz | Có OpenAPI, categories, listings, impact và passport. Không suy ra đã tích hợp ERP, gói trả phí hoặc có cam kết vận hành |
| Trải nghiệm | src/lib/i18n, app/cart/page.tsx, Chrome local | Không thấy tràn ngang trong mẫu thử. Giỏ trống dùng đoạn văn thiếu h1. Cần kiểm tra focus, thông báo lỗi, tiếng Anh, giao diện tối và màn hình có dữ liệu thật |
