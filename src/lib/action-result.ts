export type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

/** Chuyển lỗi RPC/DB thành thông điệp tiếng Việt an toàn (không lộ nội bộ). */
export function friendlyDbError(message: string | undefined): string {
  const m = message ?? "";
  const map: [RegExp, string][] = [
    [/STALE_LISTING/, "Tin hoặc tồn kho đã thay đổi. Hãy tải lại trang trước khi sửa."],
    [/OUT_OF_STOCK/, "Một sản phẩm không đủ tồn kho. Vui lòng giảm số lượng hoặc xóa khỏi giỏ."],
    [/LISTING_UNAVAILABLE/, "Một sản phẩm không còn được bán. Vui lòng xóa khỏi giỏ hàng."],
    [/OWN_LISTING/, "Bạn không thể mua hàng của chính mình."],
    [/ACCOUNT_LOCKED/, "Tài khoản của bạn đang bị khóa."],
    [/AUTH_REQUIRED/, "Vui lòng đăng nhập để tiếp tục."],
    [/INVALID_PHONE/, "Số điện thoại không hợp lệ."],
    [/INVALID_ADDRESS/, "Địa chỉ giao hàng không hợp lệ."],
    [/INVALID_NAME/, "Họ tên không hợp lệ."],
    [/INVALID_QUANTITY/, "Số lượng không hợp lệ."],
    [/EMPTY_CART/, "Giỏ hàng trống."],
    [/RECONCILIATION_REQUIRED|OPEN_RECONCILIATION/, "Đang đối soát thanh toán. Vui lòng chờ xử lý trước khi tiếp tục."],
    [/MIN_ORDER_QTY/, "Số lượng đặt chưa đạt mức tối thiểu (MOQ)."],
    [/IDEMPOTENCY_CONFLICT/, "Mã yêu cầu đã dùng cho một đơn hàng khác nội dung. Vui lòng xác nhận đặt hàng lại."],
    [/INVALID_IDEMPOTENCY_KEY/, "Mã chống trùng đơn hàng không hợp lệ."],
    [/INVALID_LISTING_STATUS/, "Trạng thái tin đăng không hợp lệ (chỉ nhận active hoặc hidden)."],
    [/LAST_OWNER/, "Không thể xóa hoặc hạ quyền chủ sở hữu cuối cùng của tổ chức."],
    [/INVALID_INVITE/, "Lời mời không hợp lệ hoặc đã hết hạn."],
    [/INVALID_BULK_TIERS/, "Cấu hình giá sỉ bậc thang không hợp lệ."],
    [/INVALID_BULK_BATCH/, "Tệp CSV cần từ 1 đến 50 dòng hợp lệ."],
    [/INVALID_STATE/, "Trạng thái hiện tại không cho phép thao tác này."],
    [/RETURN_ALREADY_CONFIRMED/, "Lô hàng trả này đã được xác nhận nhập lại kho trước đó."],
    [/INVALID_RETURN_QTY/, "Số lượng nhập lại kho không hợp lệ (vượt quá phần chưa nhận)."],
    [/INVALID_AMOUNT/, "Số tiền không hợp lệ (phải là số nguyên không âm)."],
    [/INVALID_DESCRIPTION/, "Nội dung mô tả cần từ 10 đến 2.000 ký tự."],
    [/PLAN_LOCKED/, "Kế hoạch đã được duyệt hoặc khóa nên không thể chỉnh sửa."],
    [/BUDGET_APPROVAL_REQUIRED/, "Ngân sách vượt ngưỡng cần chủ sở hữu hoặc quản trị viên tổ chức duyệt."],
    [/RFQ_EXPIRED/, "Yêu cầu báo giá đã hết hạn."],
    [/RFQ_CLOSED|ALREADY_CONVERTED/, "Yêu cầu báo giá đã đóng hoặc đã chuyển thành đơn hàng."],
    [/SELF_ACCEPT_FORBIDDEN/, "Không thể tự chấp nhận báo giá do chính bạn đề xuất."],
    [/CUSTODY_IMMUTABLE|AUDIT_LOG_IMMUTABLE/, "Lịch sử kiểm toán không thể chỉnh sửa hoặc xóa."],
    [/PAYMENT_REQUIRED/, "Đơn thanh toán online cần được thanh toán trước khi xác nhận."],
    [/FORBIDDEN_TRANSITION|INVALID_TRANSITION/, "Không thể chuyển sang trạng thái này."],
    [/NOT_CANCELLABLE/, "Đơn đã được xử lý nên không thể hủy."],
    [/NOT_FOUND/, "Không tìm thấy dữ liệu hoặc bạn không có quyền."],
    [/NOT_COMPLETED/, "Chỉ đánh giá được sau khi đơn hoàn thành."],
    [/ALREADY_REVIEWED/, "Bạn đã đánh giá sản phẩm này."],
    [/HAS_OPEN_ORDERS/, "Bạn còn đơn hàng đang xử lý. Hãy hoàn tất hoặc hủy trước khi xóa tài khoản."],
    [/FORBIDDEN/, "Bạn không có quyền thực hiện thao tác này."],
    [/row-level security|permission denied/i, "Bạn không có quyền thực hiện thao tác này."],
  ];
  for (const [re, text] of map) if (re.test(m)) return text;
  return "Đã có lỗi xảy ra. Vui lòng thử lại.";
}
