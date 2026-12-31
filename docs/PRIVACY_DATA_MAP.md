# Bản đồ dữ liệu cá nhân & Rà soát pháp lý — AgriCycle (Phase 1)

> Ngày rà soát nguồn pháp lý: **2027-01-01** · Phiên bản chính sách dự thảo: **`2026.1-draft`**.  
> **Cảnh báo:** Tài liệu kỹ thuật phục vụ rà soát nội bộ, **không** khẳng định tuân thủ pháp lý tuyệt đối và **không** thay thế ý kiến luật sư.

---

## 1. Căn cứ pháp lý đã tra cứu (nguồn chính thức)
| Văn bản | Ngày ban hành | Ngày hiệu lực | Nội dung trọng tâm áp dụng |
|---|---|---|---|
| **Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15** (Quốc hội) | `26/06/2025` | `01/01/2026` | Nguyên tắc xử lý, quyền chủ thể dữ liệu, nghĩa vụ bên kiểm soát/xử lý (`vanban.chinhphu.vn`) |
| **Nghị định số 356/2025/NĐ-CP** (Chính phủ) | `31/12/2025` | `01/01/2026` | Quy trình quyền chủ thể dữ liệu (mốc tham khảo phản hồi `02` ngày làm việc, thực thi `15` ngày), phân loại dữ liệu cơ bản/nhạy cảm (vị trí địa lý, giao dịch, AI), tiêu chuẩn nhân sự DPO, chuyển dữ liệu ra nước ngoài (`vanban.chinhphu.vn`) |

## 2. Bản đồ dữ liệu & bên nhận thực tế (đối chiếu code `src/`)
| Nhóm dữ liệu | Phân loại dự kiến | Nơi lưu / Bên xử lý thực tế | Mục đích | Thời hạn lưu | Chuyển ra nước ngoài? |
|---|---|---|---|---|---|
| Tài khoản (họ tên, SĐT, email, mật khẩu băm, `consent_version`) | Cơ bản | Supabase Auth & `public.users` / `policy_consents` | Đăng nhập, xác minh, lưu vết đồng ý | Khi còn hoạt động; ẩn danh khi xóa | Có thể (hạ tầng cloud Supabase) |
| Mật khẩu kiểm tra rò rỉ | Bảo mật | **HaveIBeenPwned API** (`prefix5` SHA-1 k-anonymity) | Chặn mật khẩu bị lộ | Không lưu | Chỉ gửi 5 ký tự hex đầu |
| Địa chỉ & giao dịch COD, RFQ, chat | Cơ bản / Giao dịch | Supabase DB (`orders`, `addresses`, `messages`) | Thực hiện đơn & đối soát | Theo thời hạn đối soát/kế toán | Có thể |
| Tọa độ lấy hàng (`pickup_locations`) | **Nhạy cảm (vị trí)** | Supabase DB (riêng tư, tách khỏi bản đồ công khai) | Hỗ trợ giao nhận thực tế | Khi tin còn hoạt động; xóa khi bỏ tọa độ | Có thể |
| Ảnh nền bản đồ | Dữ liệu kỹ thuật (IP/tile) | **Esri ArcGIS Online** (`server.arcgisonline.com`) | Hiển thị bản đồ Đường phố/Vệ tinh/Địa hình | Theo chính sách Esri | Có |
| Tìm kiếm địa chỉ / GPS reverse | Vị trí truy vấn | **Nominatim OpenStreetMap** (`/api/geo/*`) | Chuẩn hóa tên xã/phường/tỉnh | Không lưu bền vững tại server app | Có |
| Mô tả/ảnh gửi ở `/ai` | Nội dung do user chủ động gửi | **Google Gemini AI** (adapter dự phòng OpenAI) + `ai_runs` (tóm tắt) | Phân loại, nháp tin, hỏi đáp | `ai_runs` lưu metadata kỹ thuật | Có |
| IP / User ID rate-limit | Kỹ thuật | **Upstash Redis / Vercel KV** | Chống spam / DDoS ứng dụng | Tự hết hạn ngắn (`~60s`) | Có |
| Cookie phiên & giao diện | Kỹ thuật | Trình duyệt + **Vercel** | Duy trì đăng nhập, `vi`/`en`, theme | Theo phiên | Có thể |
| Email thông báo / đặt lại mật khẩu | Liên hệ | Custom SMTP / **Resend** (chỉ khi bật) | Gửi thông báo giao dịch/recovery | Theo log nhà cung cấp | Có |

## 3. Danh mục vấn đề pháp lý CẦN pháp nhân / luật sư duyệt
- [ ] Điền thông tin **pháp nhân vận hành chính thức** (không điền giả trong code).
- [ ] Bổ sung **nhân sự bảo vệ dữ liệu cá nhân (DPO)** theo tiêu chuẩn Nghị định `356/2025/NĐ-CP`.
- [ ] Lập hồ sơ **DPIA** và hồ sơ **chuyển dữ liệu ra nước ngoài** cho Supabase, Vercel, Gemini, Upstash, Esri, Nominatim, HIBP.
- [ ] Rà soát điều khoản **người dưới 16 tuổi**, cơ chế xác minh đồng ý của cha mẹ/người giám hộ.
- [ ] Rà soát quy trình **xóa danh tính tại `auth.users` & dọn ảnh Storage** song song với `anonymize_my_account()`.
- [ ] Duyệt điều khoản **COD, khiếu nại, hoàn trả hàng và trách nhiệm trung gian sàn**.
