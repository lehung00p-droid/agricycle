import type { Metadata } from "next";

export const metadata: Metadata = { title: "Chính sách bảo mật" };

export default function PrivacyPage() {
  return (
    <article className="mx-auto max-w-2xl space-y-3 text-sm leading-relaxed">
      <h1 className="text-2xl font-bold">Chính sách bảo mật</h1>
      <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-900">
        Bản mẫu dựa trên yêu cầu của Nghị định 13/2023/NĐ-CP về bảo vệ dữ liệu cá nhân. Cần luật sư rà soát trước khi công khai.
      </p>
      <h2 className="font-semibold">1. Dữ liệu chúng tôi thu thập</h2>
      <p>Họ tên, số điện thoại, email, địa chỉ giao hàng, lịch sử đơn hàng, ảnh tin đăng và dữ liệu kỹ thuật cần thiết để vận hành (nhật ký lỗi, địa chỉ IP phục vụ giới hạn tần suất).</p>
      <h2 className="font-semibold">2. Mục đích xử lý</h2>
      <p>Tạo tài khoản, xử lý đơn hàng và giao nhận, thông báo trạng thái, chống gian lận, tính và hiển thị chỉ số CO₂e, cải thiện dịch vụ.</p>
      <h2 className="font-semibold">3. Chia sẻ dữ liệu</h2>
      <p>Tên, số điện thoại và địa chỉ giao hàng được chia sẻ với người bán của đơn hàng để giao nhận. Bảng xếp hạng chỉ hiển thị tên hiển thị; bạn có thể chọn ẩn danh trong trang Tài khoản. Chúng tôi không bán dữ liệu cá nhân.</p>
      <h2 className="font-semibold">4. Quyền của bạn</h2>
      <p>Bạn có quyền truy cập, chỉnh sửa, rút lại sự đồng ý và yêu cầu xóa dữ liệu. Chức năng &quot;Xóa tài khoản&quot; trong trang Tài khoản sẽ ẩn danh hóa thông tin cá nhân; dữ liệu giao dịch được giữ ở dạng ẩn danh theo nghĩa vụ lưu trữ.</p>
      <h2 className="font-semibold">5. Lưu trữ và bảo mật</h2>
      <p>Dữ liệu lưu trên hạ tầng đám mây có kiểm soát truy cập theo hàng (RLS). Mật khẩu được băm, không lưu dạng rõ.</p>
      <h2 className="font-semibold">6. Liên hệ</h2>
      <p>Thông tin liên hệ của đơn vị vận hành sẽ được cập nhật tại đây trước khi ra mắt.</p>
    </article>
  );
}
