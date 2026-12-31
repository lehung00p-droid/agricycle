# Rà soát bảo mật — AgriCycle (Phase 1)

> Cập nhật: **2027-01-01** · Nhánh: `feature/p1-data-security-legal`.

---

## 1. Phạm vi kiểm toán & sửa chữa Phase 1
| Lĩnh vực | Hiện trạng & kiểm soát | Bằng chứng |
|---|---|---|
| **RLS `buyer_demands` (`BUG-002`)** | Tách `demands_select_public` (`anon, authenticated`, không gọi `is_org_member`) và `demands_select_member` (`authenticated`). Khóa `org_only` bắt buộc có `buyer_org_id` | `20270101000100_phase1_data_security_legal.sql`, `tests/sql/phase1-data-security-legal.test.ts` |
| **Cô lập chéo tenant / user** | `privacy_requests` & `policy_consents` bật RLS, user chỉ đọc bản ghi của mình; `admin_update_privacy_request` chỉ `is_admin()` và ghi `admin_audit_logs` | `tests/sql/phase1-data-security-legal.test.ts`, `tests/sql/organizations-b2b.test.ts` |
| **IDOR & RPC `SECURITY DEFINER`** | Toàn bộ RPC mới đều `revoke all ... from public, anon`, chỉ cấp `grant execute` tối thiểu và kiểm `auth.uid()`, `my_role()`, `is_admin()` | Migration `20270101000100` |
| **Xác thực & mật khẩu (`BUG-001`)** | Kiểm tra mật khẩu rò rỉ HIBP k-anonymity (`prefix5`, fail-open `2500 ms`, không log hash/PII); phân loại lỗi đăng ký an toàn qua `src/lib/auth-errors.ts` | `src/lib/password-breach.ts`, `src/lib/auth-errors.ts`, `tests/unit/phase1-data-governance.test.ts` |
| **Admin MFA** | Thêm `src/lib/admin-mfa.ts` và hiển thị trạng thái AAL / cờ `REQUIRE_ADMIN_MFA` tại `/admin/system` | `src/app/admin/system/page.tsx` |
| **Rate limit & Headers** | Upstash Redis REST (`UPSTASH_REDIS_REST_*` / fallback `KV_REST_API_*`); CSP chặt, `frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `Permissions-Policy: microphone=(self)` | `src/lib/rate-limit.ts`, `next.config.mjs` |
| **Dependencies (`BUG-009`)** | Chạy `npm audit fix --legacy-peer-deps` (không `--force`): **2 moderate → `0 vulnerabilities`** | `package-lock.json` (`+19/-19`) |
| **XSS / CSV Injection / Upload** | Validation Zod server-side, whitelist đuôi ảnh `.jpg/.jpeg/.png/.webp` theo thư mục `uid/`, CSV ESG trung hòa formula injection | `src/app/farmer/actions.ts`, `/api/carbon/export` |
| **Service role** | `SUPABASE_SERVICE_ROLE_KEY` chỉ dùng phía server, không có tiền tố `NEXT_PUBLIC_` | `.env.example`, `src/lib/supabase/admin.ts` |

## 2. Rủi ro bảo mật còn mở / chuyển Phase sau
- **Custom SMTP `/forgot-password` (`BUG-001` P1):** Cần chủ dự án xác nhận tắt `Enable Custom SMTP` hoặc nhập Gmail App Password 16 ký tự trên Production `anawrcyvbzqpmqydnylw`.
- **Ép buộc MFA ở tầng hành động quản trị (Phase 8):** Hiện `/admin/system` đã đọc & cảnh báo `REQUIRE_ADMIN_MFA`; bước kích hoạt `REQUIRE_ADMIN_MFA=true` cần chủ dự án bật TOTP cho tài khoản admin trước để không tự khóa.
- **CSP `'unsafe-inline'`:** Next.js App Router vẫn dùng `'unsafe-inline'` (đánh giá chuyển nonce tại Phase 8).
- **Xóa danh tính ở Supabase Auth & tệp Storage:** `anonymize_my_account()` ẩn danh bảng nghiệp vụ; xóa user ở `auth.users` và dọn ảnh Storage cần job quản trị có phê duyệt.
