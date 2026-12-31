import Link from "next/link";
import { i18n } from "@/lib/i18n/server";
import { LegalPage } from "@/components/legal-page";
import { CURRENT_POLICY_VERSION } from "@/lib/validation";
import { PENDING, SITE } from "@/lib/site";

export async function generateMetadata() {
  const { t: tr } = await i18n();
  return {
    title: tr("Chính sách bảo mật"),
    description: tr("Cách AgriCycle thu thập, sử dụng và bảo vệ dữ liệu cá nhân theo Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15 và Nghị định 356/2025/NĐ-CP."),
  };
}

export default async function PrivacyPage() {
  const { t: tr } = await i18n();

  return (
    <LegalPage
      title={tr("Chính sách bảo mật và xử lý dữ liệu cá nhân")}
      intro={`${tr("Phiên bản")} ${CURRENT_POLICY_VERSION} (${tr("cập nhật rà soát")} 2027-01-01). ${tr("Chính sách này mô tả cách AgriCycle thu thập và xử lý dữ liệu cá nhân, tham chiếu Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 (ban hành 26/06/2025, hiệu lực 01/01/2026) và Nghị định số 356/2025/NĐ-CP (ban hành 31/12/2025, hiệu lực 01/01/2026) theo nguồn vanban.chinhphu.vn.")}`}
      note={tr("Bản dự thảo phục vụ giai đoạn thử nghiệm. Tài liệu chưa thay thế ý kiến tư vấn pháp lý chính thức; đơn vị vận hành cần hoàn thiện pháp nhân, hồ sơ đánh giá tác động xử lý dữ liệu và chuyển dữ liệu ra nước ngoài với luật sư trước khi thương mại hóa.")}
      sections={[
        {
          id: "don-vi",
          title: tr("Đơn vị xử lý dữ liệu"),
          body: (
            <p>
              {tr("Đơn vị vận hành AgriCycle:")} <strong>{SITE.operator || PENDING}</strong>.{" "}
              {tr("Thông tin liên hệ ở mục 10. Chúng tôi không tự điền thông tin pháp nhân khi chưa được xác minh chính thức.")}
            </p>
          ),
        },
        {
          id: "du-lieu",
          title: tr("Phân loại dữ liệu thu thập"),
          body: (
            <>
              <p>{tr("Theo phân loại dữ liệu cá nhân cơ bản và nhạy cảm (Nghị định 356/2025/NĐ-CP), nền tảng thu thập:")}</p>
              <ul>
                <li><strong>{tr("Dữ liệu tài khoản (cơ bản):")}</strong> {tr("họ tên, số điện thoại, email, mật khẩu (được băm tại Supabase Auth, không lưu dạng rõ), vai trò, phiên bản chấp thuận chính sách, ảnh đại diện nếu tải lên.")}</li>
                <li><strong>{tr("Dữ liệu giao nhận & giao dịch:")}</strong> {tr("tên/SĐT người nhận, địa chỉ giao hàng, tin đăng, ảnh sản phẩm, đơn hàng COD, RFQ, tin nhắn trao đổi, đánh giá, báo cáo vi phạm, chỉ số CO₂e ước tính.")}</li>
                <li><strong>{tr("Dữ liệu vị trí (chú ý phân loại nhạy cảm):")}</strong> {tr("GPS chỉ đọc trên trình duyệt khi bạn bấm nút định vị. Tọa độ điểm lấy hàng chi tiết lưu tách biệt trong bảng riêng tư pickup_locations; bản đồ công khai chỉ hiển thị tọa độ vùng đã làm tròn khi người bán chủ động bật chia sẻ.")}</li>
                <li><strong>{tr("Dữ liệu gửi cho AI:")}</strong> {tr("chỉ nội dung mô tả/câu hỏi và ảnh bạn chủ động tải lên tại trang Trợ lý AI; không tự gửi số điện thoại hay địa chỉ riêng tư vào prompt.")}</li>
                <li><strong>{tr("Dữ liệu kỹ thuật:")}</strong> {tr("địa chỉ IP (giới hạn tần suất truy cập), cookie phiên đăng nhập, nhật ký lỗi đã loại bỏ bí mật/PII.")}</li>
              </ul>
            </>
          ),
        },
        {
          id: "muc-dich",
          title: tr("Mục đích và thời hạn lưu trữ"),
          body: (
            <>
              <ul>
                <li>{tr("Tài khoản & xác thực: lưu trong thời gian tài khoản còn hoạt động; ẩn danh khi có yêu cầu xóa hợp lệ.")}</li>
                <li>{tr("Đơn hàng, chứng từ giao nhận & sổ carbon: lưu tối thiểu theo thời hạn đối soát, kế toán và giải quyết tranh chấp theo pháp luật.")}</li>
                <li>{tr("Nhật ký giới hạn tần suất (Upstash Redis/KV): tự hết hạn ngắn theo cửa sổ giới hạn (thường 60 giây).")}</li>
                <li>{tr("Nhật ký lượt gọi AI (ai_runs) và nhật ký quản trị: lưu tóm tắt kỹ thuật, không lưu toàn bộ ảnh hoặc mật khẩu.")}</li>
                <li>{tr("Yêu cầu quyền dữ liệu (privacy_requests): lưu để chứng minh việc tiếp nhận và xử lý yêu cầu.")}</li>
              </ul>
            </>
          ),
        },
        {
          id: "chia-se",
          title: tr("Các bên cung cấp dịch vụ & xử lý dữ liệu thực tế"),
          body: (
            <>
              <ul>
                <li><strong>Supabase:</strong> {tr("cơ sở dữ liệu PostgreSQL, xác thực (Auth), lưu ảnh (Storage) và Realtime.")}</li>
                <li><strong>Vercel:</strong> {tr("máy chủ triển khai ứng dụng Next.js, Edge Middleware và nhật ký vận hành.")}</li>
                <li><strong>Google Gemini AI (adapter dự phòng OpenAI):</strong> {tr("chỉ xử lý nội dung/ảnh bạn chủ động gửi ở trang /ai; kết quả luôn gắn nhãn chưa kiểm chứng.")}</li>
                <li><strong>Upstash Redis / Vercel KV:</strong> {tr("lưu bộ đếm giới hạn tần suất truy cập chống lạm dụng (khóa băm theo IP hoặc user ID).")}</li>
                <li><strong>Esri ArcGIS Online:</strong> {tr("cung cấp ảnh nền bản đồ Đường phố, Vệ tinh và Địa hình (trình duyệt của bạn kết nối tới server.arcgisonline.com).")}</li>
                <li><strong>Nominatim OpenStreetMap:</strong> {tr("tìm kiếm địa chỉ và chuyển tọa độ sang tên xã/phường/tỉnh qua API máy chủ /api/geo/*.")}</li>
                <li><strong>HaveIBeenPwned (Pwned Passwords):</strong> {tr("kiểm tra mật khẩu rò rỉ theo giao thức k-anonymity — chỉ gửi 5 ký tự đầu của mã băm SHA-1, không gửi mật khẩu hay mã băm đầy đủ.")}</li>
                <li><strong>Email (SMTP / Resend khi bật):</strong> {tr("chỉ gửi thông báo giao dịch hoặc đặt lại mật khẩu khi cấu hình dịch vụ email.")}</li>
                <li><strong>Thanh toán:</strong> {tr("mặc định chỉ hỗ trợ COD; cổng thanh toán online (PayOS/VNPay) hiện đang tắt và không thu thập số thẻ trên AgriCycle.")}</li>
                <li><strong>Người mua/người bán của cùng đơn hàng:</strong> {tr("nhận thông tin giao nhận cần thiết để hoàn tất đơn.")}</li>
              </ul>
              <p>{tr("Một số nhà cung cấp hạ tầng nêu trên có máy chủ đặt ngoài lãnh thổ Việt Nam; việc thương mại hóa cần hoàn tất hồ sơ đánh giá tác động chuyển dữ liệu ra nước ngoài theo Luật 91/2025/QH15 và Nghị định 356/2025/NĐ-CP.")}</p>
            </>
          ),
        },
        {
          id: "quyen",
          title: tr("Quyền của chủ thể dữ liệu & quy trình xử lý"),
          body: (
            <>
              <p>{tr("Bạn có quyền được biết, đồng ý/rút lại sự đồng ý, truy cập, chỉnh sửa, yêu cầu cung cấp/xuất dữ liệu, hạn chế hoặc phản đối xử lý, yêu cầu xóa dữ liệu và khiếu nại theo pháp luật.")}</p>
              <p>
                {tr("Bạn có thể gửi yêu cầu trực tiếp tại trang")}{" "}
                <Link href="/profile" className="text-primary hover:underline">{tr("Tài khoản của tôi")}</Link>{" "}
                {tr("(mục Quyền dữ liệu cá nhân). Hệ thống ghi nhận mốc tham khảo theo Nghị định 356/2025/NĐ-CP: phản hồi tiếp nhận trong vòng 02 ngày làm việc và mục tiêu hoàn tất trong vòng 15 ngày. Nút \"Xóa tài khoản\" sẽ kiểm tra các đơn/hồ sơ đối soát còn mở trước khi ẩn danh hóa.")}
              </p>
            </>
          ),
        },
        {
          id: "bao-mat",
          title: tr("Biện pháp bảo vệ dữ liệu"),
          body: (
            <ul>
              <li>{tr("HTTPS, CSP chặt, HSTS trên Production, mật khẩu băm + kiểm tra mật khẩu rò rỉ k-anonymity.")}</li>
              <li>{tr("Row Level Security (RLS) trên toàn bộ 46+ bảng dữ liệu public; tách quyền thành viên theo tổ chức.")}</li>
              <li>{tr("Giới hạn tần suất truy cập phân tán (Upstash Redis), nhật ký không ghi mật khẩu hay secret.")}</li>
            </ul>
          ),
        },
        {
          id: "cookie",
          title: tr("Cookie và người dưới 16 tuổi"),
          body: (
            <>
              <p>{tr("AgriCycle chỉ sử dụng cookie cần thiết để duy trì phiên đăng nhập và cài đặt giao diện/ngôn ngữ. Không dùng cookie quảng cáo của bên thứ ba.")}</p>
              <p>{tr("Người dưới 16 tuổi phải có sự đồng ý của cha mẹ hoặc người giám hộ hợp pháp trước khi đăng ký và cung cấp dữ liệu cá nhân.")}</p>
            </>
          ),
        },
        {
          id: "phap-ly-cho-duyet",
          title: tr("Hạng mục cần pháp nhân & luật sư duyệt trước khi thương mại hóa"),
          body: (
            <ul>
              <li>{tr("Xác nhận pháp nhân vận hành, người phụ trách bảo vệ dữ liệu cá nhân (tiêu chuẩn theo Nghị định 356/2025/NĐ-CP).")}</li>
              <li>{tr("Hồ sơ đánh giá tác động xử lý dữ liệu cá nhân (DPIA) và chuyển dữ liệu ra nước ngoài (Supabase, Vercel, Gemini, Upstash, Esri, HIBP).")}</li>
              <li>{tr("Chính sách xóa danh tính ở Supabase Auth và dọn tệp Storage khi xóa tài khoản (hiện mới ẩn danh bảng nghiệp vụ).")}</li>
            </ul>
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
              {tr("Mỗi lần cập nhật chính sách sẽ tăng mã phiên bản và lưu vết chấp thuận. Xem thêm")}{" "}
              <Link href="/terms" className="text-primary hover:underline">{tr("Điều khoản sử dụng")}</Link>.
            </p>
          ),
        },
      ]}
    />
  );
}
