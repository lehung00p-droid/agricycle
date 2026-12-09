import type { Metadata } from "next";

export const metadata: Metadata = { title: "Điều khoản sử dụng" };

export default function TermsPage() {
  return (
    <article className="mx-auto max-w-2xl space-y-3 text-sm leading-relaxed">
      <h1 className="text-2xl font-bold">Điều khoản sử dụng</h1>
      <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-900">
        Bản mẫu để vận hành thử. Cần luật sư rà soát và điều chỉnh theo pháp nhân vận hành trước khi công khai.
      </p>
      <h2 className="font-semibold">1. Vai trò của nền tảng</h2>
      <p>AgriCycle là sàn kết nối người bán (nông dân) và người mua phụ phẩm nông nghiệp. Hợp đồng mua bán hình thành trực tiếp giữa người mua và người bán.</p>
      <h2 className="font-semibold">2. Tài khoản</h2>
      <p>Bạn cung cấp thông tin chính xác, giữ bí mật mật khẩu và chịu trách nhiệm hoạt động trong tài khoản. Tài khoản vi phạm có thể bị khóa.</p>
      <h2 className="font-semibold">3. Tin đăng và giao dịch</h2>
      <p>Người bán đăng thông tin trung thực về loại, khối lượng, giá, khu vực. Cấm đăng hàng hóa trái pháp luật hoặc gây hại môi trường. Đơn hàng được xử lý theo trạng thái hiển thị trong ứng dụng.</p>
      <h2 className="font-semibold">4. Thanh toán</h2>
      <p>Hỗ trợ thanh toán khi nhận hàng (COD) và thanh toán online qua cổng được bật. Nền tảng không lưu số thẻ.</p>
      <h2 className="font-semibold">5. Chỉ số CO₂e</h2>
      <p>Số liệu CO₂e chỉ là ước tính tham khảo, không phải chứng nhận tín chỉ carbon. Xem trang Phương pháp tính.</p>
      <h2 className="font-semibold">6. Giới hạn trách nhiệm</h2>
      <p>Nền tảng cố gắng vận hành ổn định nhưng không bảo đảm không gián đoạn và không chịu trách nhiệm về chất lượng hàng hóa do người bán cung cấp, trong phạm vi pháp luật cho phép.</p>
    </article>
  );
}
