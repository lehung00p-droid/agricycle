import {i18n} from "@/lib/i18n/server";

import Link from "next/link";
import { LegalPage } from "@/components/legal-page";
import { PENDING, SITE } from "@/lib/site";

export async function generateMetadata(){
  const {t:tr}=await i18n();
return {
  title: tr("Điều khoản sử dụng"),
  description: tr("Điều khoản sử dụng sàn giao dịch phụ phẩm nông nghiệp AgriCycle."),
};}

export default async function TermsPage() {
  const {t:tr}=await i18n();

  return (
    <LegalPage
      title={tr("Điều khoản sử dụng")}
      intro={tr("Phiên bản 2026.1-draft (cập nhật 2027-01-01). Khi đăng ký hoặc sử dụng AgriCycle, bạn đồng ý với các điều khoản dưới đây. Nội dung đang ở dạng dự thảo cần pháp nhân và luật sư rà soát trước khi thương mại hóa.")}
      note={tr("Bản mẫu cho giai đoạn vận hành đầu. Cần luật sư rà soát và điều chỉnh theo pháp nhân vận hành trước khi mở rộng công khai.")}
      sections={[
        {
          id: "vai-tro",
          title: tr("Vai trò của nền tảng"),
          body: (
            <p>
              {tr("AgriCycle là sàn trung gian kết nối người bán (nông dân) và người mua phụ phẩm nông nghiệp. Hợp đồng mua bán hình thành trực tiếp giữa người mua và người bán; nền tảng không phải là bên bán hàng.")}
            </p>
          ),
        },
        {
          id: "tai-khoan",
          title: tr("Tài khoản"),
          body: (
            <ul>
              <li>{tr("Bạn cung cấp thông tin chính xác, đầy đủ và cập nhật khi thay đổi.")}</li>
              <li>{tr("Bạn giữ bí mật mật khẩu và chịu trách nhiệm về mọi hoạt động trong tài khoản.")}</li>
              <li>{tr("Mỗi người dùng nên có một tài khoản; tài khoản vi phạm có thể bị khóa.")}</li>
              <li>{tr("Người dưới 16 tuổi cần có sự đồng ý của cha mẹ hoặc người giám hộ.")}</li>
            </ul>
          ),
        },
        {
          id: "tin-dang",
          title: tr("Tin đăng của người bán"),
          body: (
            <>
              <ul>
                <li>{tr("Mô tả trung thực loại phụ phẩm, khối lượng, đơn vị, giá và khu vực; dùng ảnh thật.")}</li>
                <li>{tr("Cập nhật tồn kho; ẩn hoặc xóa tin khi hết hàng.")}</li>
              </ul>
              <p>{tr("Nghiêm cấm đăng hàng hóa trái pháp luật, hàng gây hại môi trường hoặc sức khỏe, thông tin gian dối, hoặc nội dung xâm phạm quyền của người khác. Chúng tôi có thể ẩn hoặc khóa tin vi phạm.")}</p>
            </>
          ),
        },
        {
          id: "don-hang",
          title: tr("Đặt hàng, giao nhận và hủy đơn"),
          body: (
            <ul>
              <li>{tr("Giá và tồn kho được hệ thống kiểm tra tại thời điểm đặt hàng.")}</li>
              <li>{tr("Đơn gồm các sản phẩm của một hoặc nhiều người bán; mỗi người bán xác nhận và giao phần của mình.")}</li>
              <li>{tr("Người mua có thể hủy phần đơn đang \"chờ xác nhận\". Sau khi người bán xác nhận, việc hủy do người bán hoặc quản trị viên thực hiện khi có lý do chính đáng.")}</li>
              <li>{tr("Người mua kiểm tra hàng khi nhận và xác nhận hoàn thành khi đã nhận đúng hàng.")}</li>
            </ul>
          ),
        },
        {
          id: "thanh-toan",
          title: tr("Thanh toán"),
          body: (
            <p>
              {tr("Hỗ trợ thanh toán khi nhận hàng (COD). Thanh toán online chỉ khả dụng khi được bật và đi qua cổng thanh toán bên thứ ba; nền tảng không lưu số thẻ. Phí vận chuyển (nếu có) hiển thị trước khi bạn đặt hàng.")}
            </p>
          ),
        },
        {
          id: "co2e",
          title: tr("Chỉ số CO₂e"),
          body: (
            <p>
              {tr("Số liệu CO₂e và bảng xếp hạng chỉ là ước tính tham khảo theo hệ số công bố trong trang")}{" "}
              <Link href="/phuong-phap-tinh" className="text-primary hover:underline">{tr("Phương pháp tính")}</Link>{tr(", không phải chứng nhận tín chỉ carbon hay cam kết giảm phát thải.")}
            </p>
          ),
        },
        {
          id: "danh-gia",
          title: tr("Đánh giá và báo cáo vi phạm"),
          body: (
            <p>
              {tr("Người mua chỉ đánh giá được sản phẩm đã hoàn thành. Nội dung đánh giá phải trung thực, không xúc phạm. Bạn có thể báo cáo tin đăng hoặc người dùng vi phạm; quản trị viên xem xét và xử lý, có thể ẩn nội dung hoặc khóa tài khoản.")}
            </p>
          ),
        },
        {
          id: "trach-nhiem",
          title: tr("Giới hạn trách nhiệm"),
          body: (
            <p>
              {tr("Nền tảng cố gắng vận hành ổn định nhưng không bảo đảm không gián đoạn. Trong phạm vi pháp luật cho phép, nền tảng không chịu trách nhiệm về chất lượng, nguồn gốc hàng hóa do người bán cung cấp, hay thiệt hại phát sinh từ giao dịch giữa người dùng. Chúng tôi hỗ trợ cung cấp thông tin để các bên giải quyết tranh chấp.")}
            </p>
          ),
        },
        {
          id: "du-lieu",
          title: tr("Dữ liệu cá nhân"),
          body: (
            <p>
              {tr("Việc xử lý dữ liệu cá nhân thực hiện theo")} <Link href="/privacy" className="text-primary hover:underline">{tr("Chính sách bảo mật")}</Link>.
            </p>
          ),
        },
        {
          id: "luat",
          title: tr("Thay đổi điều khoản và luật áp dụng"),
          body: (
            <p>
              {tr("Điều khoản có thể được cập nhật; bản mới đăng tại trang này kèm ngày cập nhật. Việc tiếp tục sử dụng sau khi cập nhật nghĩa là bạn chấp nhận bản mới. Điều khoản chịu sự điều chỉnh của pháp luật Việt Nam; tranh chấp ưu tiên thương lượng, nếu không được sẽ giải quyết tại tòa án có thẩm quyền.")}
            </p>
          ),
        },
        {
          id: "lien-he",
          title: tr("Liên hệ"),
          body: (
            <ul>
              <li>{tr("Đơn vị:")} {SITE.operator || PENDING}</li>
              <li>{tr("Email:")} {SITE.email || PENDING}</li>
              <li>{tr("Điện thoại:")} {SITE.phone || PENDING}</li>
              <li>{tr("Địa chỉ:")} {SITE.address || PENDING}</li>
            </ul>
          ),
        },
      ]}
    />
  );
}
