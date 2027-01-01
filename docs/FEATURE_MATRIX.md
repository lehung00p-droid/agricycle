# Ma trận chức năng & kiểm kê Route AgriCycle (Phase 0 Baseline)

> Cập nhật: **2027-01-01** · Baseline commit: **`7ee437a`** (`feature/p0-baseline-audit`).  
> Mức bằng chứng: **Live (chỉ đọc)** = đã xác minh HTTP/DB trên `https://agricycle-vn.vercel.app/` · **Code+Test** = đọc mã và chạy test tự động cục bộ · **Staging** = xác minh trước đó ở Staging `dfuvvoyslrpzmekncumo` · **Chưa XN** = chưa kiểm chứng đầu cuối thực tế.

---

## 1. Kiểm kê toàn bộ 53 trang (`page.tsx`) & 12 Route Handlers (`route.ts`)

### 1.1. Trang công khai (Public / Không yêu cầu đăng nhập)
| Route | Mục đích | File |
|---|---|---|
| `/` | Trang chủ, số liệu thực, lối tắt theo vai trò | `src/app/page.tsx` |
| `/browse` | Chợ phụ phẩm (danh sách, lọc nâng cao, `?view=map`) | `src/app/browse/page.tsx` |
| `/browse/[id]` | Chi tiết tin, giá sỉ, MOQ, Trust Score, RFQ, yêu thích | `src/app/browse/[id]/page.tsx` |
| `/demands` | Bảng nhu cầu thu mua B2B (đồng bộ public active với `/ai`, xem `BUG-002`) | `src/app/demands/page.tsx` |
| `/sourcing` | Ghép cung–cầu, gom nhiều nông hộ, so sánh TCO | `src/app/sourcing/page.tsx` |
| `/seasons` | Bản đồ mùa vụ & nguồn cung dự kiến 34 tỉnh/thành | `src/app/seasons/page.tsx` |
| `/prices` | Bảng giá tham chiếu phụ phẩm (trung vị, min/max) | `src/app/prices/page.tsx` |
| `/economics` | Máy tính hiệu quả kinh tế / ROI thu mua | `src/app/economics/page.tsx` |
| `/logistics` | Điểm tập kết, bản đồ & ước tính cước (kg/m³) | `src/app/logistics/page.tsx` |
| `/ai` | Trí tuệ nông nghiệp AI (thống kê DB mở; gọi AI cần login) | `src/app/ai/page.tsx` |
| `/carbon` | Phân tích Carbon & xuất báo cáo ESG (export cần login) | `src/app/carbon/page.tsx` |
| `/passport/[batchCode]` | Hộ chiếu nguyên liệu số công khai (quét QR) | `src/app/passport/[batchCode]/page.tsx` |
| `/organizations` | Danh bạ tổ chức / HTX | `src/app/organizations/page.tsx` |
| `/organizations/[slug]` | Hồ sơ tổ chức công khai / quản trị nếu là thành viên | `src/app/organizations/[slug]/page.tsx` |
| `/leaderboard` | Bảng xếp hạng tác động CO₂e ước tính | `src/app/leaderboard/page.tsx` |
| `/phuong-phap-tinh` | Phương pháp & hệ số quy đổi CO₂e | `src/app/phuong-phap-tinh/page.tsx` |
| `/knowledge`, `/knowledge/[slug]` | Trung tâm tri thức kinh tế tuần hoàn (2 trang) | `src/app/knowledge/**/page.tsx` |
| `/developers` | Tài liệu Open API v1 (zero-PII) | `src/app/developers/page.tsx` |
| `/cart` | Giỏ hàng cục bộ (theo user, tính nháp giá sỉ) | `src/app/cart/page.tsx` |
| `/privacy`, `/terms` | Chính sách bảo mật & Điều khoản sử dụng (`2026.1-draft`: Luật 91/2025, NĐ 356/2025, `BUG-006` chờ luật sư duyệt cuối) | `src/app/privacy/page.tsx`, `src/app/terms/page.tsx` |
| `/login`, `/register`, `/forgot-password`, `/reset-password` | Xác thực & đặt lại mật khẩu (đăng ký/đăng nhập đã hoạt động lại; kiểm tra SMTP cho `/forgot-password`, xem `BUG-001`) | `src/app/**/page.tsx` |
| `/auth/verify`, `/auth/locked` | Trạng thái chờ xác minh email / tài khoản bị khóa | `src/app/auth/**/page.tsx` |
| `/payment/mock` | Trang mô phỏng thanh toán (chỉ dev/non-prod) | `src/app/payment/mock/page.tsx` |

### 1.2. Trang yêu cầu đăng nhập (Auth / Role-gated theo `src/lib/route-access.ts`)
| Route | Vai trò cho phép | File |
|---|---|---|
| `/dashboard` | Mọi user đã đăng nhập | `src/app/dashboard/page.tsx` |
| `/checkout` | Mọi user đã đăng nhập | `src/app/checkout/page.tsx` |
| `/profile`, `/profile/orders`, `/profile/orders/[id]` | Mọi user đã đăng nhập | `src/app/profile/**/page.tsx` |
| `/notifications` | Mọi user đã đăng nhập | `src/app/notifications/page.tsx` |
| `/organizations/new` | Mọi user đã đăng nhập | `src/app/organizations/new/page.tsx` |
| `/rfq`, `/rfq/[id]` | Mọi user đã đăng nhập | `src/app/rfq/**/page.tsx` |
| `/messages`, `/messages/[id]` | Mọi user đã đăng nhập | `src/app/messages/**/page.tsx` |
| `/farmer/create`, `/farmer/listings`, `/farmer/listings/[id]/edit`, `/farmer/orders`, `/farmer/batches` | `farmer`, `admin` | `src/app/farmer/**/page.tsx` |
| `/admin`, `/admin/users`, `/admin/listings`, `/admin/categories`, `/admin/reports`, `/admin/reconciliation`, `/admin/organizations`, `/admin/system` | `admin` | `src/app/admin/**/page.tsx` |

### 1.3. Route Handlers (`route.ts`) — 12 endpoints
| Endpoint | Truy cập | Mục đích |
|---|---|---|
| `GET /healthz` | Public | Kiểm tra kết nối DB (`{"ok":true,"db":"up"}`) |
| `GET /auth/callback` | Public | Callback xác minh email / OAuth / recovery |
| `POST /auth/signout` | Auth | Đăng xuất phiên Supabase |
| `GET /api/geo/search` | Public (rate-limit 40/p) | Tìm địa chỉ qua Nominatim + catalog 34 tỉnh |
| `GET /api/geo/reverse` | Public (rate-limit 30/p) | Reverse geocoding GPS trong biên Việt Nam |
| `POST /api/logistics/route` | Public (rate-limit 30/p) | Adapter tuyến đường bộ (OSRM/ORS) kèm fallback Haversine & cảnh báo tọa độ làm tròn |
| `GET /api/b2b/export` | Auth (org member/admin) | Xuất CSV báo cáo B2B theo tenant (chống formula injection) |
| `GET /api/carbon/export` | Auth | Xuất ESG CSV / XLS / JSON (chống formula injection) |
| `POST /api/payments/webhook/[provider]` | Signed webhook | Webhook thanh toán (đang hoãn `PAYMENT_PROVIDER=none`) |
| `GET /api/v1/categories` | Public (rate-limit 60/p) | Danh mục phụ phẩm zero-PII |
| `GET /api/v1/impact` | Public (rate-limit 60/p) | Tổng tác động CO₂e nền tảng |
| `GET /api/v1/listings` | Public (rate-limit 60/p) | Tin đăng công khai zero-PII |
| `GET /api/v1/openapi.json` | Public | Đặc tả OpenAPI v1 |
| `GET /api/v1/passport/[batchCode]` | Public (rate-limit 60/p) | Thông tin công khai hộ chiếu QR |

---

## 2. Ma trận Vai trò × Luồng nghiệp vụ

| ID | Vai trò / Luồng | Trạng thái | Bằng chứng (file / route) | Dữ liệu Prod / Staging | Ưu tiên | Phase xử lý |
|---|---|---|---|---|---|---|
| F-01 | Khách — Xem chợ, lọc, bản đồ | Một phần | `/browse`, `src/components/map/leaflet-map.tsx` | Prod: 12 tin (còn vùng cũ `tây nguyên`, `Long An`...) | P1 | Phase 1, 3 |
| F-02 | Khách — Xem bảng nhu cầu `/demands` | **Đã đóng (`GO` Phase 1)** | `src/app/demands/page.tsx`, `20270101000100_phase1_data_security_legal.sql` | Đã áp Staging & Prod; test PGlite `anon` khớp `/ai` PASS | **P0** | Hoàn tất Phase 1 |
| F-03 | Khách — Xem `/ai` thống kê giá | **Đã đồng bộ (`GO` Phase 1)** | `src/app/ai/ai-workspace.tsx`, `get_market_price_reference` | Prod: `open_demands_scope = 'public_active'`, `open_demands_count = 1` | P1 | Hoàn tất Phase 1 |
| F-04 | Khách — Đăng ký tài khoản mới | Có (đã tách lỗi rõ ràng) | `src/app/register/actions.ts`, `src/lib/auth-errors.ts` | `14` users trên Prod; unit test `classifyRegisterAuthError` PASS | P1 | Hoàn tất Phase 1 |
| F-05 | Khách — Đăng nhập & quên mật khẩu | Một phần | `src/app/login/login-form.tsx`, `/forgot-password` | Login OK (`200`); còn kiểm tra Custom SMTP cho `/forgot-password` (`BUG-001`) | P1 | Chủ dự án kiểm tra SMTP |
| F-06 | Khách — Xem chính sách `/privacy` & quyền dữ liệu | **Đã áp DB Prod (`GO` Phase 1)** | `src/app/privacy/page.tsx`, `src/app/profile/profile-forms.tsx`, `privacy_requests` | Luật 91/2025 + NĐ 356/2025 + Esri/Gemini/Upstash/HIBP; `policy_consents` + `privacy_requests` trên Prod | P1 | Chờ luật sư duyệt cuối |
| F-07 | Khách — Xem `/passport/[batchCode]` | Có | `src/app/passport/[batchCode]/page.tsx`, `get_material_passport` | Prod: `0` lô; Staging: `6` lô (có lô mẫu) | P1 | Phase 6 |
| F-08 | Nông dân — Đăng/sửa tin & giọng nói | Có (thiếu field) | `src/components/listing-form.tsx`, `src/modules/voice/parser.ts` | Prod: 12/12 tin thiếu `moisture_pct` & tọa độ | P1 | Phase 3, 5, 7 |
| F-09 | Nông dân — Quản lý đơn & cập nhật vận đơn | Có | `/farmer/orders`, `src/modules/logistics/actions.ts` | Prod: `0` shipment; Staging: `1` shipment | P1 | Phase 2, 4 |
| F-10 | Nông dân — Tạo lô QR, tách/gộp bảo toàn & thu hồi QR | **Đã hoàn tất (`GO` Phase 6)** | `/farmer/batches`, `split_material_batch`, `merge_material_batches`, `revoke_material_batch_qr` | Bảo toàn khối lượng, chặn `MASS_CONSERVATION_VIOLATION` & `BATCH_REVOKED`, zero PII | P1 | Hoàn tất Phase 6 |
| F-11 | Nông dân — Khai báo mùa vụ dự kiến | Một phần | `/seasons`, `seasonal_supply_forecasts` | Prod: `0` dòng; Staging: `0` dòng | P2 | Phase 4, 5 |
| F-12 | HTX / Tổ chức — Tạo org, RBAC, CSV import & export | **Đã hoàn tất (`GO` Phase 3)** | `/organizations/**`, `src/modules/organizations/csv.ts`, `src/app/api/b2b/export/route.ts` | Đã áp Staging & Prod; test PGlite + unit CSV formula neutralization PASS | P1 | Hoàn tất Phase 3 |
| F-13 | HTX / Doanh nghiệp — Xác minh pháp nhân | **Đã hoàn tất (`GO` Phase 3)** | `org_verification_submissions`, `/organizations/[slug]`, `/admin/organizations` | Hồ sơ riêng tư owner/admin, badge công khai có hạn, audit log | P1 | Hoàn tất Phase 3 |
| F-14 | Người mua — Giỏ hàng, Checkout COD, Idempotency | Có (Code+Test) | `/cart`, `/checkout`, `src/app/checkout/actions.ts` | Prod: `9` orders; Test giá `7ee437a` PASS | P0 | Phase 2 |
| F-15 | Người mua — Đổi trả, phiếu cân, khiếu nại | **Đã hoàn tất (`GO` Phase 2)** | `/profile/orders/[id]`, `/farmer/orders`, `/admin/reconciliation?tab=cod|disputes`, `delivery_receipts`, `cod_settlements`, `order_disputes` | Đã áp Staging & Prod; test PGlite `QA-02-04/05/06` PASS | P1 | Hoàn tất Phase 2 |
| F-16 | Người mua — Yêu cầu báo giá RFQ & Chat | Có (Code+Test) | `/rfq/**`, `/messages/**`, `20261226000200_rfq_messaging.sql` | Test PGlite PASS; chưa xác minh E2E full trên Prod | P1 | Phase 2, 3 |
| F-17 | Doanh nghiệp B2B — Hợp đồng, kế hoạch định kỳ, ngân sách | **Đã hoàn tất (`GO` Phase 3)** | `procurement_plans`, `supply_contracts`, `contract_deliveries`, `src/app/organizations/[slug]/b2b-panel.tsx` | Đã áp Staging & Prod; duyệt vượt ngân sách, khóa sau duyệt, không tự sinh đơn | P2 | Hoàn tất Phase 3 |
| F-18 | Doanh nghiệp B2B — Ghép cung–cầu, gom nhiều hộ, TCO | Có (Code+Test) | `/sourcing`, `src/modules/sourcing/matcher.ts` | Chưa gắn điều phối tuyến đường bộ thật | P1 | Phase 3, 4 |
| F-19 | Doanh nghiệp B2B — Báo cáo Carbon ESG, bằng chứng & xuất file | **Đã hoàn tất (`GO` Phase 6 & 7)** | `/carbon`, `/api/carbon/export`, `carbon_evidence_records`, `buildEsgAuditBundle` | Prod: `382,5 kg` gộp, `0/4` vận đơn (`net = null`); mobile `390px` đã đóng tràn ngang (`BUG-014`) | P1 | Hoàn tất Phase 7 |
| F-20 | Vận tải (`transporter`/`driver`) — Hồ sơ, xe, điều phối chuyến & POD | **Đã hoàn tất (`GO` Phase 4)** | `carriers`, `carrier_members`, `carrier_vehicles`, `logistics_trips`, `trip_pod_proofs`, `/logistics` | Đã áp Staging & Prod; cách ly RLS chuyến, chặn quá tải/quá thể tích, POD chống trùng | P1 | Hoàn tất Phase 4 |
| F-21 | Logistics — Điểm tập kết & định tuyến đường bộ | **Đã hoàn tất (`GO` Phase 4)** | `/logistics`, `POST /api/logistics/route`, `src/modules/logistics/routing.ts`, `hub_inventory_ledger` | Adapter OSRM/ORS có fallback Haversine rõ nhãn (chờ API key nếu bật đường bộ thật) | P1 | Hoàn tất Phase 4 |
| F-22 | AI — Phân loại ảnh, nháp tin, trợ lý chuỗi cung ứng | **Đã hoàn tất (`GO` Phase 5)** | `/ai`, `src/modules/ai/image-guard.ts`, `src/modules/ai/guardrails.ts`, `ai_eval_runs` | Magic bytes, bóc EXIF JPEG, 429 mapping, chặn prompt injection/cross-tenant/auto-pay | P1 | Hoàn tất Phase 5 |
| F-23 | Dữ liệu thị trường — Bảng giá & dự báo có backtest | **Đã hoàn tất (`GO` Phase 5)** | `/prices`, `/seasons`, `src/modules/prices/stats.ts`, `src/modules/seasons/forecast.ts`, `market_alert_preferences` | Tách `ask/tx/contract`, IQR outlier, chronological backtest MAE, opt-out cảnh báo | P2 | Hoàn tất Phase 5 |
| F-24 | UI/UX — PWA offline & Accessibility audit | **Đã hoàn tất (`GO` Phase 7)** | `public/sw.js`, `src/components/pwa-offline-banner.tsx`, `src/app/globals.css`, `src/app/robots.ts` | Static-only SW, offline banner, reduced motion, SEO private `noindex` | P2 | Hoàn tất Phase 7 |
| F-25 | Quản trị — Hàng đợi, đối soát, user, flags, audit | Có (Code+Test) | `/admin/**`, `admin_queue`, `admin_audit_logs` | Chưa có MFA bắt buộc cho admin | P1 | Phase 1, 8 |
| F-26 | Quản trị — Khôi phục backup, giám sát lỗi, phát hành | **Đã hoàn tất (`GO` Phase 8)** | `docs/OPERATIONS.md`, `docs/ROLLBACK_PLAN.md`, `docs/INCIDENT_RUNBOOK.md`, `/healthz` (`x-request-id`), `redactSensitiveFields` | Đã diễn tập restore 27 migration PGlite (`73/73` RLS); giữ chỗ `NEXT_PUBLIC_SENTRY_DSN` | P1 | Hoàn tất Phase 8 |
| F-27 | Thương mại hóa — Pilot, phí dịch vụ, gói SaaS, entitlement, API key, ticket SLA, KPI | **Đã hoàn tất (`GO` Phase 9)** | `20270109000100_phase9_commercial_plans_tickets.sql`, `src/modules/commercial/engine.ts`, `docs/PILOT_PLAN.md`, `COMMERCIAL_MODEL.md`, `KPI_DICTIONARY.md`, `PARTNER_ONBOARDING.md`, `SCALE_ROADMAP.md` | Khóa `live_charging_enabled=false`, `live_billing_enabled=false`; chờ ký đối tác pilot thực địa | P2 | Hoàn tất Phase 9 |
| F-28 | Thanh toán online PayOS | Hoãn (chưa XN) | `src/lib/payments/payos.ts`, `/api/payments/webhook/[provider]` | `PAYMENT_PROVIDER=none` (COD-only) | P2 | Phase 2 / sau duyệt |

> **Ghi chú chủ quyền:** `src/components/map/leaflet-map.tsx` bảo toàn `VIETNAM_MAX_BOUNDS` (`[8.0, 102.0]` → `[23.5, 117.0]`) và lớp phủ **Quần đảo Hoàng Sa (Việt Nam)** & **Quần đảo Trường Sa (Việt Nam)** ở mọi chế độ nền bản đồ.
