import {i18n} from "@/lib/i18n/server";

import Link from "next/link";
import { LegalPage } from "@/components/legal-page";
import { PENDING, SITE } from "@/lib/site";

export async function generateMetadata(){
  const {t:tr}=await i18n();
return {
  title: tr("Chính sách bảo mật"),
  description: tr("Cách AgriCycle thu thập, sử dụng và bảo vệ dữ liệu cá nhân, theo Nghị định 13/2023/NĐ-CP."),
};}

export default async function PrivacyPage() {
  const {t:tr}=await i18n();

  return (
    <LegalPage
      title={tr("Chính sách bảo mật và xử lý dữ liệu cá nhân")}
      intro={tr("Chính sách này giải thích AgriCycle xử lý dữ liệu cá nhân của bạn như thế nào, theo Nghị định 13/2023/NĐ-CP về bảo vệ dữ liệu cá nhân và các quy định liên quan. Khi tích chọn đồng ý lúc đăng ký, bạn xác nhận đã đọc và đồng ý với nội dung dưới đây.")}
      note={tr("Bản mẫu cho giai đoạn vận hành đầu. Đơn vị vận hành cần cập nhật thông tin liên hệ, rà soát với luật sư và hoàn tất các thủ tục pháp lý (ví dụ hồ sơ đánh giá tác động xử lý dữ liệu, chuyển dữ liệu ra nước ngoài nếu áp dụng) trước khi mở rộng công khai.")}
      sections={[
        {
          id: "don-vi",
          title: tr("Đơn vị xử lý dữ liệu"),
          body: (
            <p>
              {tr("Đơn vị vận hành AgriCycle:")} <strong>{SITE.operator || PENDING}</strong> {tr("đóng vai trò bên kiểm soát và xử lý dữ liệu cá nhân. Thông tin liên hệ ở mục 10.")}
            </p>
          ),
        },
        {
          id: "du-lieu",
          title: tr("Dữ liệu chúng tôi thu thập"),
          body: (
            <>
              <p>{tr("Chúng tôi chỉ thu thập")} <strong>{tr("dữ liệu cá nhân cơ bản")}</strong>{tr(", không thu thập dữ liệu cá nhân nhạy cảm:")}</p>
              <ul>
                <li>{tr("Thông tin tài khoản: họ tên, số điện thoại, địa chỉ email, mật khẩu (được băm, không lưu dạng rõ), vai trò (người mua/nông dân), ảnh đại diện nếu bạn tải lên.")}</li>
                <li>{tr("Thông tin giao nhận: tên người nhận, số điện thoại, địa chỉ giao hàng, ghi chú đơn.")}</li>
                <li>{tr("Thông tin giao dịch: tin đăng, ảnh sản phẩm, đơn hàng, trạng thái đơn, đánh giá, báo cáo vi phạm, chỉ số CO₂e ước tính.")}</li>
                <li>{tr("Vị trí: chỉ khi bạn bấm \"Hiện vị trí của tôi\" và cho phép. Vị trí này chỉ dùng trên trình duyệt để vẽ bản đồ và tính khoảng cách, không được gửi hay lưu trên máy chủ AgriCycle. Ảnh nền bản đồ được tải từ OpenStreetMap France, dữ liệu OpenStreetMap (nhà cung cấp nhận địa chỉ IP và khu vực bản đồ bạn xem).")}</li>
                <li>{tr("Dữ liệu kỹ thuật: nhật ký lỗi, địa chỉ IP (dùng giới hạn tần suất truy cập chống lạm dụng), cookie phiên đăng nhập.")}</li>
              </ul>
            </>
          ),
        },
        {
          id: "muc-dich",
          title: tr("Mục đích và cách thức xử lý"),
          body: (
            <>
              <ul>
                <li>{tr("Tạo và quản lý tài khoản, xác minh email, đăng nhập.")}</li>
                <li>{tr("Xử lý đơn hàng, giao nhận, thanh toán, thông báo trạng thái đơn.")}</li>
                <li>{tr("Chống gian lận, giải quyết khiếu nại, bảo đảm an toàn hệ thống.")}</li>
                <li>{tr("Tính và hiển thị chỉ số CO₂e, bảng xếp hạng (bạn có thể chọn ẩn danh).")}</li>
                <li>{tr("Cải thiện dịch vụ và đáp ứng nghĩa vụ pháp lý.")}</li>
              </ul>
              <p>{tr("Dữ liệu được xử lý bằng phương tiện điện tử (thu thập, lưu trữ, truy xuất, hiển thị, xóa/ẩn danh) trên hệ thống của chúng tôi và nhà cung cấp hạ tầng.")}</p>
            </>
          ),
        },
        {
          id: "chia-se",
          title: tr("Chia sẻ dữ liệu với bên thứ ba"),
          body: (
            <>
              <ul>
                <li><strong>{tr("Người bán/người mua của đơn hàng:")}</strong> {tr("tên, số điện thoại, địa chỉ giao hàng được chia sẻ cho bên còn lại của đơn để giao nhận.")}</li>
                <li><strong>{tr("Nhà cung cấp hạ tầng:")}</strong> {tr("lưu trữ dữ liệu, xác thực và lưu ảnh (Supabase), máy chủ web (Vercel), gửi email thông báo (nếu bật), cổng thanh toán (chỉ khi bật thanh toán online).")}</li>
                <li><strong>{tr("Cơ quan nhà nước có thẩm quyền")}</strong> {tr("khi có yêu cầu theo quy định pháp luật.")}</li>
              </ul>
              <p>{tr("Bảng xếp hạng chỉ hiển thị tên hiển thị. Chúng tôi không bán dữ liệu cá nhân. Một số nhà cung cấp hạ tầng có máy chủ ở nước ngoài, nên dữ liệu có thể được xử lý ngoài lãnh thổ Việt Nam.")}</p>
            </>
          ),
        },
        {
          id: "quyen",
          title: tr("Quyền của bạn"),
          body: (
            <>
              <p>{tr("Theo Điều 9 Nghị định 13/2023/NĐ-CP, bạn có quyền:")}</p>
              <ul>
                <li>{tr("Được biết về hoạt động xử lý dữ liệu của mình;")}</li>
                <li>{tr("Đồng ý hoặc không đồng ý, và rút lại sự đồng ý;")}</li>
                <li>{tr("Truy cập, xem, chỉnh sửa dữ liệu hoặc yêu cầu chỉnh sửa;")}</li>
                <li>{tr("Yêu cầu cung cấp, xóa dữ liệu, hạn chế xử lý, phản đối xử lý;")}</li>
                <li>{tr("Khiếu nại, tố cáo, khởi kiện và yêu cầu bồi thường thiệt hại theo quy định pháp luật;")}</li>
                <li>{tr("Tự bảo vệ hoặc yêu cầu cơ quan có thẩm quyền bảo vệ quyền của mình.")}</li>
              </ul>
              <p>
                {tr("Bạn có thể tự chỉnh sửa thông tin và chọn ẩn danh trên bảng xếp hạng tại trang")} <Link href="/profile" className="text-primary hover:underline">{tr("Tài khoản")}</Link>{tr(", hoặc dùng chức năng \"Xóa tài khoản\" (ẩn danh hóa thông tin cá nhân). Với các yêu cầu khác, hãy liên hệ theo mục 10; chúng tôi phản hồi trong thời hạn pháp luật quy định.")}
              </p>
            </>
          ),
        },
        {
          id: "hau-qua",
          title: tr("Hậu quả có thể xảy ra"),
          body: (
            <p>
              {tr("Nếu bạn không đồng ý cung cấp hoặc rút lại sự đồng ý đối với dữ liệu cần thiết cho giao dịch (họ tên, số điện thoại, địa chỉ giao hàng), chúng tôi không thể tạo tài khoản hoặc xử lý đơn hàng. Dữ liệu bị lộ do lỗi bảo mật có thể dẫn tới rủi ro lừa đảo, làm phiền; chúng tôi áp dụng biện pháp ở mục 8 để giảm thiểu rủi ro này.")}
            </p>
          ),
        },
        {
          id: "thoi-gian",
          title: tr("Thời gian lưu trữ"),
          body: (
            <p>
              {tr("Dữ liệu được lưu trong thời gian tài khoản còn hoạt động. Khi bạn xóa tài khoản, thông tin định danh được ẩn danh hóa; dữ liệu giao dịch được giữ ở dạng không còn xác định được bạn trong thời hạn cần thiết để đáp ứng nghĩa vụ lưu trữ, kế toán và giải quyết tranh chấp theo quy định pháp luật.")}
            </p>
          ),
        },
        {
          id: "bao-mat",
          title: tr("Biện pháp bảo mật"),
          body: (
            <ul>
              <li>{tr("Kết nối HTTPS; mật khẩu được băm; phiên đăng nhập bằng cookie bảo mật.")}</li>
              <li>{tr("Phân quyền truy cập dữ liệu theo từng người dùng (row level security); thao tác nhạy cảm chỉ thực hiện qua hàm máy chủ có kiểm soát.")}</li>
              <li>{tr("Giới hạn tần suất truy cập chống lạm dụng; nhật ký lỗi không chứa mật khẩu.")}</li>
            </ul>
          ),
        },
        {
          id: "cookie",
          title: tr("Cookie và người dưới 16 tuổi"),
          body: (
            <>
              <p>{tr("Chúng tôi dùng cookie cần thiết để duy trì phiên đăng nhập và bảo mật. Chúng tôi không dùng cookie quảng cáo của bên thứ ba.")}</p>
              <p>{tr("Người dưới 16 tuổi cần có sự đồng ý của cha mẹ hoặc người giám hộ trước khi cung cấp dữ liệu cá nhân và sử dụng dịch vụ.")}</p>
            </>
          ),
        },
        {
          id: "lien-he",
          title: tr("Liên hệ về dữ liệu cá nhân"),
          body: (
            <ul>
              <li>{tr("Đơn vị:")} {SITE.operator || PENDING}</li>
              <li>{tr("Email:")} {SITE.email || PENDING}</li>
              <li>{tr("Điện thoại:")} {SITE.phone || PENDING}</li>
              <li>{tr("Địa chỉ:")} {SITE.address || PENDING}</li>
            </ul>
          ),
        },
        {
          id: "thay-doi",
          title: tr("Thay đổi chính sách"),
          body: (
            <p>
              {tr("Chúng tôi có thể cập nhật chính sách này và sẽ đăng bản mới tại trang này kèm ngày cập nhật. Thay đổi quan trọng sẽ được thông báo trên ứng dụng. Xem thêm")} <Link href="/terms" className="text-primary hover:underline">{tr("Điều khoản sử dụng")}</Link>.
            </p>
          ),
        },
      ]}
    />
  );
}
