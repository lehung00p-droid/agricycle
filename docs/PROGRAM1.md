# AgriCycle · Program 1B, 1C và phần mã nguồn của 1F

**Quyết định bàn giao** • Đủ bằng chứng để PO xem xét mở bước thử nghiệm cô lập 1D–1E. Giữ NO-GO cho phát hành, merge và mở thanh toán thực. Không có thay đổi hạ tầng hay cấu hình từ nhánh này.

Ngày kiểm tra 25/12/2026. Nhánh cục bộ `feature/program-1c-integrity` tách từ `735b9cbffe4fe0b4fafe644db6a2ad9565dbbb25` của PR #1. Hai migration mới chỉ được chạy trên PGlite và PostgreSQL 16.16 cục bộ, dùng stub cho Auth và Storage. Không sửa bảy migration cũ. Không thay đổi package.json hoặc lockfile của ứng dụng.

## 1. Bằng chứng tại máy kiểm thử [T1]

| Kiểm tra | Kết quả |
|---|---|
| d015150 trước khi sửa | Ca hủy 100.000 ₫ từ đơn 150.000 ₫ trả `applied` khi kỳ vọng `review`. Đã lưu log đỏ. |
| 4d07c90 | Mô hình đối soát, phiên và chốt giao. Fixture mới kích hoạt link trước khi gửi webhook, kiểm tra cả điều kiện mở lại. |
| e4e17df | Vị trí riêng tư và vùng chia sẻ. 9 test liên quan địa lý và toàn vẹn dữ liệu qua ở lượt kiểm tra riêng. |
| ffac10a | Lỗi đọc, log và 404. Kiểm tra HTTP thật trên bản Next chạy loopback với dịch vụ dữ liệu giả lập. |
| bb6846d | Hủy link sau commit, kiểm tra mất ACK, rollback, tranh chấp và trả kho. |
| Vitest | 116/116 qua, 13 tệp. Bao gồm SQL chạy trên PGlite, unit test và các adapter ngoại tuyến. |
| PostgreSQL 16.16 | 10 nhóm tranh chấp qua với ba kết nối, kiểm tra pg_blocking_pids hoặc kết quả SKIP LOCKED. |
| Build và HTTP | npm run build exit 0. 36/36 trang được tạo ở bước build, 8 kiểm tra HTTP và log qua trên loopback. Log build có sự kiện lỗi truy vấn trong giai đoạn prerender với cấu hình offline và cảnh báo localStorage của Node 26. |
| Lint, TypeScript, audit | Lint và typecheck exit 0. npm audit trả 0 tại thời điểm chạy. next lint còn cảnh báo deprecation. |

Các kết quả kiểm thử dùng dữ liệu tổng hợp. Chưa xác minh tiền thật, thông điệp của merchant thực, hoạt động worker, trình duyệt đăng nhập hay schema Supabase từ xa.

## 2. Tiền, đơn hàng và kho

### Vòng đời thu tiền

- `20261225000300_reconciliation.sql` tách `obligation_version` khỏi trạng thái giao hàng. Đơn có N phiên, mỗi phiên tối đa một mã link, tối đa một phiên active. Giữ mã đầu theo 48 bit cũ. Mã thay thế bắt đầu tại 2^48 để tránh đụng mã gốc. Chỉ dùng một merchant và một môi trường cho mỗi DB. Cần đối tác xác nhận phạm vi orderCode trước khi mở.
- Tính tiền theo dòng còn hiệu lực. Hủy một phần giữ phí cũ, kể cả miễn phí. Hủy hết đưa phí về 0. Thay đổi nghĩa vụ vô hiệu hóa link trong DB ngay khi commit. Link chưa gửi được đóng. Link đang tạo hoặc đang mở chuyển cancel_pending. Không tự kéo dài hạn.
- Sau khi commit, Server Action cố gắng tra cứu rồi hủy từ xa. Khi người mua yêu cầu link mới, kiểm tra phiên đăng nhập, quyền sở hữu và trạng thái đơn. `claim_payment_intent` chỉ cấp một quyền tạo, từ chối nếu cần hủy link cũ. `finish_payment_intent` kiểm tra lại phiên, tiền, hạn và giữ đối soát trước khi trả URL. Không có HTTP trong transaction SQL.
- Không tự tạo lại khi mất phản hồi. Với creating bị treo, đối chiếu theo mã ở PayOS, kiểm tra đúng số tiền, link, hạn và trạng thái. Nếu có giao dịch, đối chiếu trước. Nếu không chắc kết quả, tiếp tục khóa và đưa sang xử lý thủ công. Không tự đặt lại ready. Sau khi hết hạn, đơn chưa thu được giải phóng theo hàm sweep sẵn có. Phiên cancel_pending còn sót cần worker hoặc xử lý thủ công sau khi được phép. Chưa kích hoạt lịch.
- Adapter gửi expiredAt Unix giây, chỉ ký các trường yêu cầu của giao thức tạo link. Kiểm tra chữ ký phản hồi và webhook, dữ liệu VND, mã, số nguyên, tham chiếu và ID link. Mở tiếp nhận webhook có checksum ngay cả khi ngừng cấp link. Cần kiểm tra dữ liệu thực của đối tác, nhất là chuẩn hóa trường lồng nhau, URL checkout, sự kiện thử và mã ACK. Xem [API payOS](https://payos.vn/docs/api/) và [xác thực chữ ký](https://payos.vn/docs/tich-hop-webhook/kiem-tra-du-lieu-voi-signature/).

### Ghi nhận và chặn giao

- `record_verified_payment` chỉ nhận từ server. Khóa đơn rồi đọc phiên, tuần tự hóa theo provider và reference. Cùng thông báo đã ghi thành công trả duplicate. Xung đột lưu riêng, không ghi đè biên nhận. Mã không xác định được lưu unmatched trong inbox, không gán nhầm khóa ngoại. Không lưu payload ngân hàng nguyên văn.
- Với đơn xác định, khoản đúng link, đúng phiên, đúng tiền, chưa có thu hay tranh chấp và còn hạn mới được applied. Khoản khác chuyển review, lưu tiền thực thu, mở hoặc cập nhật một hồ sơ, khóa luồng giao. Nếu DB không ghi được thì không ACK thành công. Xung đột trả 409, sự kiện đã lưu để tra soát trả 200. Chưa đối chiếu chính sách retry thực tế của merchant.
- `assert_fulfillment` dùng tại RPC đổi trạng thái và trigger. Với đơn online, confirmed, shipping và completed đều kiểm tra thu ròng bằng số phải thu dương, phiên phân bổ hiện tại, đã trả, không có hồ sơ mở hoặc cờ giữ. Người mua, người bán và quản trị đều chịu cùng chốt. Không sửa ngược sự kiện giao hàng đã xảy ra.
- Ví dụ thu 150.000 ₫ cho nghĩa vụ 50.000 ₫ tạo chênh 100.000 ₫. Trước khi mở lại cần xác minh chứng từ bên ngoài. Một quản trị viên ghi mã chứng từ bằng `request_allocation`, quản trị viên khác duyệt bằng `approve_allocation`. DB chỉ ghi số hoàn đã được xác minh và quyết định phân bổ. Không gọi API hoàn, không chuyển tiền. Chứng từ là tham chiếu nghiệp vụ do con người xác nhận, chưa có hệ thống tự xác minh nội dung chứng từ. Duyệt lặp không nhân đôi. Thay đổi nghĩa vụ hoặc phát sinh tiền mới làm mất hiệu lực đề xuất cũ.
- Thu thiếu, dữ liệu lịch sử không rõ, mã xung đột và sự kiện chưa gắn đơn phải tra soát riêng. Nhánh này không có giao diện quản trị hồ sơ hoặc cơ chế bỏ qua chốt. Đơn paid lịch sử hoặc có dấu vết thu trên schema cũ sẽ bị giữ có chủ đích. Cần ước lượng số lượng và duyệt cách xử lý lịch sử trước migration. Chưa có đường tự mở lại cho nhóm legacy và reference_conflict.
- Khi hết hạn, sweep vẫn có thể hủy các dòng pending của đơn unpaid đang giữ đối soát. Hồ sơ tiền và nghĩa vụ hoàn vẫn còn. Không tự mở lại đơn. Cần người vận hành kiểm tra các trường hợp này khi lên lịch.
- Từ pending hoặc confirmed, hủy chỉ trả kho một lần. Từ shipping hoặc completed, ghi yêu cầu nhập trả. Chỉ quản trị viên dùng `confirm_stock_return` sau khi nhận hàng. Tồn kho chỉ tăng một lần. Hủy sau hoàn thành vẫn đảo bút toán carbon. COD không áp chốt trả trước. Chưa xác minh dòng tiền COD thực.
- Trigger đặt hàng từ chối mock và vnpay mặc định, chỉ cho phép khi settings tương ứng payment.allow_mock hoặc payment.allow_vnpay là boolean true. Không bật hai khóa này trên môi trường thật. VNPay chưa có adapter. Từ chối ẩn danh cả người mua và người bán nếu còn hồ sơ mở.

### Ma trận kiểm chứng

| Nhóm | Bằng chứng | Giới hạn |
|---|---|---|
| Hủy trước thu | settlement.test.ts kiểm tra 150k và 50k trên link cũ, chỉ cấp phiên sau khi hủy thành công, một lần áp dụng đúng | Chưa có link ngân hàng thực |
| Hủy sau thu | Chặn khi đã xác nhận, đang giao, kiểm tra quyết định lỗi thời và duyệt lặp | Chưa xác minh chứng từ bên thứ ba |
| Lệch, trễ, không rõ | Thu thiếu, thu thêm, mã lạ, link sai, hủy hết, hết hạn, tiền lịch sử thiếu | Số vụ thật chưa biết |
| Giả mạo và lặp | payos.test.ts dùng HMAC ngoại tuyến, thay dữ liệu, sai tiền tệ và chữ ký, lỗi ghi, timeout, hủy lại sau mất phản hồi | Cần kiểm chứng merchant và chính sách gửi lại |
| Đồng thời | pg16-races.cjs thử hai thứ tự hủy và webhook, ba thứ tự hết hạn và webhook, hai thứ tự giao và hủy, duyệt lặp, gửi lặp và tranh mua | DB thật cục bộ, Supabase được mô phỏng |
| Quyền và phục hồi | orders, integrity, settlement kiểm tra RPC bị chặn, tài khoản khóa, truy cập chéo, rollback trước commit, gửi lại sau commit, COD, đơn cũ và hoàn kho | Chưa diễn tập sự cố worker, Auth/Realtime, backup hoặc staging |

## 3. Vị trí và khả năng quan sát

- `20261225000400_listing_location.sql` giữ tọa độ lịch sử trên listings nhưng loại lat/lng khỏi quyền đọc của anon và authenticated. Các truy vấn cũ dùng select * cần được rà soát trước nâng cấp. Cặp mới lưu trong pickup_locations có RLS chủ tin. Thay đổi vùng trên form xóa điểm cũ khi lưu. Xóa mềm tin xóa điểm và vùng công khai. Không khôi phục vị trí bằng hash.
- Tọa độ hợp lệ theo khung bản đồ chỉ có nghĩa là nằm trong miền số cho phép. Nguồn seller chưa được kiểm chứng. Chỉ khi chọn chia sẻ mới công bố vùng làm tròn 0,1°. Độ chính xác này vẫn có rủi ro suy luận tại vùng thưa dân. Không dùng cho phí, tuyến hoặc số liệu carbon. Không tính khoảng cách từ điểm minh họa.
- LeafletMap giữ nguyên so với 735b9cb, gồm VIETNAM_MAX_BOUNDS, lớp phủ Quần đảo Hoàng Sa (Việt Nam) và Quần đảo Trường Sa (Việt Nam). Có kiểm tra mã nguồn hồi quy. Chưa có ảnh kiểm thử tile trực tuyến hay phiên GPS thực.
- Logger giới hạn loại lỗi và mã kỹ thuật, không xuất message, URL, stack hay object lỗi. Trang chủ và phương pháp tính phân biệt dữ liệu rỗng với lỗi. Middleware trả 404 trước streaming cho ID sai định dạng. Trường hợp UUID hợp lệ nhưng không có bản ghi vẫn đi theo notFound của App Router, chưa bảo đảm HTTP 404 cho trường hợp đó.

## 4. Chạy lại trên máy độc lập

Dùng checkout không chứa cấu hình dịch vụ thật. Các giá trị loopback chỉ dùng cho tiến trình kiểm thử. Cài đặt ứng dụng giữ nguyên cấu hình npm hiện tại.

```powershell
$env:NEXT_TELEMETRY_DISABLED = '1'
$env:NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:49127'
$env:NEXT_PUBLIC_SITE_URL = 'http://127.0.0.1:49128'
$env:NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'offline-build-placeholder'
npm ci --legacy-peer-deps
npm run lint
npm run typecheck
npm test
npm audit
npm run build
node tests/local-http.cjs
```

PostgreSQL cần bộ binary 16.x có initdb, pg_ctl, extension pgcrypto, unaccent, pg_trgm cùng thư viện pg. Lượt kiểm tra dùng Windows x64, bộ công cụ đặt ngoài repo. Chạy từ gốc repo.

```powershell
npm install --prefix ../pg16 --ignore-scripts --no-audit --no-fund @embedded-postgres/windows-x64@16.16.0-beta.19 pg@8.23.1
$env:NODE_PATH = (Resolve-Path ../pg16/node_modules).Path
node tests/sql/pg16-races.cjs (Resolve-Path ../pg16/node_modules/@embedded-postgres/windows-x64/native/bin).Path
```

Runner tạo cluster riêng trong thư mục tạm, mật khẩu ngẫu nhiên, chỉ nghe 127.0.0.1, dừng sau thử. Không nhận DSN của môi trường. Không tự xóa dữ liệu cluster sau chạy. Job Docker cũ có điều chỉnh fixture, chưa chạy bằng Docker tại máy này. Kiểm thử native chạy riêng, chưa nối vào GitHub Actions.

## 5. Điểm dừng trước 1D–1E

1. PO duyệt riêng môi trường staging cô lập, dữ liệu đã che và phạm vi tích hợp. Kiểm tra số đơn legacy, mapping mã và chứng từ, các grant phát sinh ngoài repo, thời gian khóa ALTER TABLE, phiên bản client và khả năng khôi phục. Phải có bản sao lưu và diễn tập phục hồi.
2. Xác nhận trường ký PayOS, URL, giới hạn mã thay thế, phân tách merchant, chính sách thử lại, hủy link, tra cứu link chưa rõ kết quả và kiểm soát chứng từ. Không tự bật thanh toán thật.
3. Chỉ khi được duyệt mới thử job hết hạn, retry cancel_pending, cảnh báo creating quá hạn, unmatched, conflict, tuổi hồ sơ, tồn kho chờ nhập và đối chiếu sổ ngày. Xác minh chính sách TTL khi còn hồ sơ tiền.
4. Kiểm tra Supabase RLS, Storage, OAuth, Playwright đa vai trò, khả năng truy cập và giao diện thực. Không thay đổi Vercel hay Supabase, không chạy cron, không merge PR #1 và không chuyển sang Program 2 trong phạm vi hiện tại.
