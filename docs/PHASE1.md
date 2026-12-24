# AgriCycle · Phase 1 · Báo cáo kỹ thuật

[PR #1](https://github.com/lehung00p-droid/agricycle/pull/1) · [Chi tiết tệp thay đổi](https://github.com/lehung00p-droid/agricycle/pull/1/files) · [Bản gốc 030a8d9](https://github.com/lehung00p-droid/agricycle/tree/030a8d98cf63fdd27863b809c12d82f4d8f23872)

**Đề nghị giữ ở trạng thái review cho đến khi kiểm thử staging và đối soát PayOS.** Các migration chỉ chạy trên CSDL thử cô lập. Chưa triển khai ứng dụng, chưa bật cron, chưa xử lý tiền thực. Đây là tài liệu thay thế những mô tả cũ về thanh toán và phiên bản Next trong các tài liệu ban đầu.

## 1. Quyền và phạm vi

Đọc repo công khai và Actions thành công. Kết nối GitHub trả HTTP 403 khi tạo nhánh và khi mở PR. Git đã đăng nhập trên máy tạo được nhánh từ commit gốc, commit và push lên `feature/agricycle-production-hardening`. PR nháp được mở qua API GitHub với phiên Git trên máy và đọc lại thành công. Chưa kiểm chứng quyền quản trị, quyền ghi main hoặc quyền truy cập dịch vụ bên ngoài.

| Nhóm | Vị trí thay đổi | Kết quả |
|---|---|---|
| Framework | package.json, package-lock.json, src/app, src/lib/supabase/server.ts, src/lib/auth.ts, src/lib/queries.ts | Nâng dependency có chọn lọc, chuyển cookies, params và searchParams sang API bất đồng bộ |
| Giao dịch | supabase/migrations/20261225000100_order_integrity.sql, src/lib/payments/{payos,process}.ts, src/app/checkout, src/app/profile/orders | Khóa đơn, tính lại tiền, giữ hàng có hạn, biên nhận duy nhất và phân loại đối soát |
| Dữ liệu | supabase/migrations/20261225000200_data_integrity.sql, src/app/farmer, src/components/listing-form.tsx, src/lib/{types,action-result,queries}.ts, src/app/profile/profile-forms.tsx | Bảo vệ tồn kho, giao dịch lưu tin và ảnh, giới hạn theo tài khoản, ẩn thông tin giao nhận |
| Test và CI | tests/unit/payos.test.ts, tests/sql/{orders,settlement,integrity}.test.ts, harness.ts, supabase-stub.sql, concurrency.sh, .github/workflows/ci.yml | Test ngoại tuyến và PostgreSQL nhiều kết nối |

## 2. Kết quả npm

[CI gốc](https://github.com/lehung00p-droid/agricycle/actions/runs/48954624575) ngày 12/12/2026 báo 10 mục gồm 1 Critical, 4 High, 5 Moderate. Log chỉ có tổng. Cùng lockfile, audit lại với npm 10.9.9 và 11.20.0 đều trả **6 mục** gồm 1 Critical, 4 High và 1 Moderate. Chưa đủ chứng cứ gắn 4 mục Moderate còn lại với package cụ thể. Cần JSON tại thời điểm chạy cũ để chốt danh tính. npm cũng đếm các gói cha bị ảnh hưởng gián tiếp. [Cách npm tính mức ảnh hưởng](https://docs.npmjs.com/cli/audit.html/)

| Đường dẫn trong lockfile ban đầu | Mức npm | Phạm vi và xử lý |
|---|---|---|
| next@14.2.35 | Critical | Runtime. Ứng dụng dùng App Router, Server Actions và next/image. Nhóm cảnh báo gồm thực thi mã trong một số cấu hình, gián đoạn dịch vụ và cache. Chưa xác minh điều kiện ảnh hưởng cụ thể của từng advisory. Nâng 15.5.31. [Ví dụ advisory](https://github.com/advisories/GHSA-2464-fhr4-w9xw) |
| next → postcss@8.4.31 | High | Xử lý CSS và source map không tin cậy. Bản PostCSS gốc 8.5.34 không thay thế được bản lồng trong Next 14. Override riêng next.postcss sang 8.5.34. [Advisory](https://github.com/advisories/GHSA-fxqj-rqcc-2cmp) |
| eslint-config-next@14.2.35 | High | Dev, ảnh hưởng gián tiếp qua plugin. Nâng cùng Next lên 15.5.31 |
| eslint-config-next → @next/eslint-plugin-next@14.2.35 | High | Dev, phụ thuộc glob 10.3.10. Cập nhật cùng cấu hình ESLint |
| eslint-config-next → @next/eslint-plugin-next → glob@10.3.10 | High | Dev, xử lý lệnh CLI và hủy duyệt tệp. Loại đường phụ thuộc này trong lock mới. [Advisory](https://github.com/advisories/GHSA-5j98-mcp5-4vw2) |
| eslint-config-next → @next/eslint-plugin-next → glob → minimatch@9.0.9 | Moderate | Dev, chi phí xử lý mẫu và so khớp. Loại cùng nhánh glob cũ. [Advisory](https://github.com/advisories/GHSA-g3hv-75wg-m249) |

Trước thay đổi, `npm audit --omit=dev` còn 2 mục. Sau thay đổi, audit đầy đủ và production đều 0 tại thời điểm kiểm tra. Không chạy audit fix --force. Cập nhật react và react-dom 18.3.1 → 19.2.9, react-leaflet 4.2.1 → 5.0.0, @types/react 18.3.32 → 19.3.4 và @types/react-dom 18.3.7 → 19.3.0. [Hướng dẫn nâng cấp Next 15](https://nextjs.org/docs/app/guides/upgrading/version-15)

Vẫn dùng legacy-peer-deps như repo gốc. ESLint 8, next lint và một số gói gián tiếp cũ còn cảnh báo deprecated. Dự kiến chuyển sang ESLint CLI và nâng tiếp nhánh LTS trước khi hết hỗ trợ. Kết quả 0 chỉ phản ánh cơ sở advisory của npm tại thời điểm chạy.

## 3. Quy tắc giao dịch và quyết định cần duyệt

- Đơn mới trả online giữ hàng 30 phút. COD và các đơn có trước migration không tự nhận hạn mới. Tác vụ định kỳ phải được cấu hình riêng. Khi hủy, chỉ các dòng chuyển sang cancelled mới hoàn kho và đảo CO₂e theo trigger hiện có.
- Hủy một phần giữ nguyên phí đã báo, kể cả miễn phí. Hủy hết đưa phí về 0. Tổng gốc được lưu ở quoted_total khi cần điều chỉnh. Tổng hiện hành bằng tiền dòng chưa hủy cộng phí còn lại. Khi đã thu nhiều hơn tổng mới, hiển thị chênh lệch cần đối soát. Không có API tự hoàn tiền hay xác nhận thu COD.
- Mã đơn PayOS được tính từ UUID theo cùng quy ước với ứng dụng và có chỉ mục duy nhất. Mã chuyển khoản được lưu riêng. Server kiểm tra chữ ký HMAC, dữ liệu phẳng, tham chiếu, VND và số nguyên dương. RPC đặc quyền khóa đơn, so khớp số tiền đã báo và ghi biên nhận trong cùng giao dịch. [Định dạng PayOS](https://payos.vn/docs/tich-hop-webhook/kiem-tra-du-lieu-voi-signature/)
- Cùng provider và tham chiếu được xử lý một lần. Cùng tham chiếu cho đơn khác bị từ chối. Khoản khác cho đơn đã trả hoặc khoản đến muộn sau hủy/hết hạn được ghi review để kiểm tra thủ công. Thông báo sai tiền bị từ chối, không cấp quyền giao hàng. Nếu hủy một phần trước khi trả, liên kết gốc vẫn có thể thu giá ban đầu. Cần đối soát chênh lệch hoặc thay liên kết trước khi mở thương mại.
- Sửa tin yêu cầu updated_at đã đọc. DB khóa dòng, kiểm tra phiên bản và chủ sở hữu, lưu tồn và danh sách ảnh trong cùng giao dịch. Không xóa file Storage trong lúc sửa. Cần tác vụ dọn tệp sau khi kiểm tra mọi tham chiếu. Luồng tạo tin và tải file vẫn cần kiểm tra phục hồi khi lỗi.
- RLS giới hạn dữ liệu đơn, dòng hàng, báo cáo và địa chỉ khi tài khoản bị khóa. Chặn riêng do kiểm duyệt được giữ khi mở khóa tài khoản. Cần rà lại các tin đã bị chặn từ trước khi chưa có cờ phân biệt. Luồng ẩn danh theo yêu cầu từ chối khi còn đơn mở. Thao tác xóa thông tin liên hệ trên đơn mua đã đóng, giữ số liệu tài chính và ID đối soát. Auth, tệp Storage, nội dung tự do, log và bản sao lưu cần quy trình riêng. Cần duyệt chính sách lưu trữ trước khi bật.

## 4. Kiểm chứng

- Mốc gốc 82/82 ca. Sau nâng cấp 82/82. Sau nhóm thanh toán 92/92. Cuối cùng 96/96 ca trong 12 tệp. Cục bộ dùng `npm test -- --maxWorkers=1` vì chạy nhiều tiến trình PGlite cùng lúc gây thiếu bộ nhớ. CI chạy Node 22, lint, typecheck, Vitest và build với biến Supabase mẫu.
- [CI trên bản thay đổi](https://github.com/lehung00p-droid/agricycle/actions/runs/51617955507) có thêm job PostgreSQL 16 độc lập. Hai phiên mua đơn vị cuối, hai thông báo cùng tham chiếu và hai lần hủy cùng đơn đều đạt các bất biến kỳ vọng. Tái chạy từ thư mục repo trên máy có Docker và Bash bằng `bash tests/sql/concurrency.sh`. Container không công khai cổng và được dừng khi kết thúc.
- Chưa chạy Playwright, PayOS thật, email, Auth, Storage hay Realtime thật. HMAC được kiểm tra với dữ liệu tổng hợp. PostgreSQL trong CI dùng schema Auth và Storage giả lập. Cần thử lại trên staging tương ứng với Supabase hiện hành.

## 5. Điều kiện trước khi triển khai

1. Tạo bản sao staging, kiểm tra sao lưu và phục hồi. So sánh schema, GRANT và RLS thực tế. Đối chiếu đơn đã hủy một phần, đơn đã thu và các tham chiếu thanh toán cũ. Hai migration không tự tính lại toàn bộ lịch sử.
2. Kiểm tra trùng mã PayOS bằng truy vấn dưới đây. Nếu có kết quả, dừng để đối chiếu. Cột generated và unique index có thể cần khóa và ghi lại bảng lớn. Đo thời gian trên staging. Không xóa bản ghi trùng để ép migration chạy.

```sql
select left(replace(id::text, '-', ''), 12) as code_prefix, count(*)
from public.orders where payment_method = 'payos'
group by 1 having count(*) > 1;
```

3. Điều phối tạm ngưng checkout và xử lý webhook trong cửa sổ thay đổi có cơ chế phát lại. Áp dụng hai migration bổ sung theo thứ tự tên trong giao dịch, rồi dùng app cùng phiên bản. Client cũ ghi stock trực tiếp và RPC PayOS cũ sẽ bị từ chối. Nếu phải quay lui, dừng ghi và đối soát biên nhận trước khi chuyển phiên bản. Không tự động xóa bảng mới.
4. Trên staging cấu hình tác vụ mỗi phút gọi `select public.expire_unpaid_orders(50);` với quyền hệ thống. Ví dụ nếu đã có pg_cron, có thể đăng ký bằng `select cron.schedule('agricycle-expiry', '* * * * *', 'select public.expire_unpaid_orders(50)');`. Chỉ cấu hình một tác vụ, theo dõi lỗi và số đơn quá hạn. Chưa chạy lệnh này ở môi trường của chủ repo.
5. Theo dõi các khoản cần xử lý bằng hai truy vấn chỉ đọc. Đối chiếu với sao kê cổng và nhật ký hoàn tiền trước khi ghi nhận kết quả.

```sql
select order_id, provider, reference, amount, received_at
from public.payment_receipts where disposition = 'review';
select id, captured_amount, total_amount, captured_amount - total_amount as difference
from public.orders where captured_amount > total_amount;
```

6. Kiểm tra callback thật với tài khoản thử được cấp phép, đồng bộ hạn với cổng, thử lỗi tạo liên kết, xác nhận quy trình thu COD và hoàn tiền. Chạy E2E trên môi trường tách biệt. Không dùng tài khoản hoặc seed demo ở production.
