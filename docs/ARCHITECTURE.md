# Kiến trúc hệ thống AgriCycle (Baseline Phase 0)

> Cập nhật: **2027-01-01** · Nhánh kiểm kê: `feature/p0-baseline-audit` (tách từ `main` @ `7ee437a`).  
> Tài liệu này thay thế bản mô tả cũ (13 bảng) bằng trạng thái xác minh trực tiếp từ mã nguồn, 20 migration SQL và kiểm tra chỉ đọc trên Staging/Production.

---

## 1. Đường cơ sở phiên bản & hạ tầng

| Thành phần | Phiên bản / Cấu hình xác minh | Ghi chú |
|---|---|---|
| Framework | Next.js `15.5.31` (App Router, RSC, Server Actions `bodySizeLimit: 3mb`) | Cảnh báo `next lint` deprecated ở Next 16 |
| UI Runtime | React `19.2.9`, React DOM `19.2.9`, TypeScript `^5` | Strict mode `tsc --noEmit` PASS |
| Styling & UI | Tailwind CSS `^4.3.5`, `@base-ui/react ^1.9.0`, `lucide-react ^1.88.0`, `cva`, `tw-animate-css` | Light/Dark + song ngữ `vi`/`en` |
| State & Validation | `zustand ^5.1.0` (cart theo user), `zod ^4.6.7` | Validation server-side cho mọi Action |
| Database & Auth | Supabase PostgreSQL (`@supabase/ssr ^0.12.7`, `@supabase/supabase-js ^2.120.0`) | **46 bảng `public`**, **46/46 bật RLS**, **20 migrations** |
| Bản đồ & Geocoding | `leaflet ^1.9.4`, `react-leaflet ^5.0.0`, **Esri ArcGIS Tiles** + Nominatim OSM | Giữ `VIETNAM_MAX_BOUNDS` + nhãn **Hoàng Sa / Trường Sa** |
| Node runtime | Local: `v26.13.1` / `npm 11.20.0` · CI: Node `22` | Nên thống nhất kiểm tra tương thích Node 22/26 |
| Rate Limit | Upstash Redis REST (`UPSTASH_REDIS_REST_*` hoặc fallback `KV_REST_API_*`) | Tự động fallback bộ nhớ cục bộ khi lỗi |
| AI Adapter | `AI_PROVIDER=gemini` (model mặc định `gemini-flash-lite-latest`), có adapter OpenAI | Live trên Prod; luôn gắn nhãn `verified: false` |
| Bảo vệ mật khẩu | HaveIBeenPwned k-anonymity (`api.pwnedpasswords.com/range/{prefix5}`) | Fail-open `2500 ms`, không log hash/PII |
| Thanh toán | `PAYMENT_PROVIDER=none` (**COD-only**) | Code `payos` & `mock` đã có nhưng bị khóa mặc định |
| Cron / Nền | Supabase `pg_cron` (`agricycle-expire-unpaid-orders`, `*/5 * * * *`) | Đã ghi nhận trên cả Staging và Production |
| Kiểm thử | Vitest `^5.1.2`, `@electric-sql/pglite ^0.6.3`, Playwright `^1.65.2`, PG16 (`concurrency.sh`) | 34 file test (192 ca Vitest) + 3 spec E2E |

**Cấu trúc mã nguồn:**
- `src/app/**/page.tsx`: **53 trang**
- `src/app/**/route.ts`: **12 Route Handlers** (`/api/v1/*`, `/api/carbon/export`, `/api/geo/*`, `/api/payments/webhook/[provider]`, `/auth/*`, `/healthz`)
- `src/**/actions.ts`: **21 file Server Actions** (13 cạnh route trong `src/app/`, 8 trong `src/modules/`)
- `src/modules/`: **13 domain modules** (`ai`, `carbon`, `economics`, `logistics`, `messaging`, `openapi`, `organizations`, `passport`, `prices`, `rfq`, `seasons`, `sourcing`, `voice`)
- `supabase/migrations/`: **20 migration SQL** cộng thêm theo thứ tự thời gian

---

## 2. Sơ đồ kiến trúc tổng thể

```mermaid
flowchart TB
  Browser["Trình duyệt / Mobile Web\n(Next.js Client + Leaflet Esri + Web Speech)"]
  MW["src/middleware.ts\nRefresh session, UUID guard /browse/[id],\nrate-limit POST, role redirect"]
  RSC["Next.js App Router\n53 Pages (RSC) + 21 Server Actions + 12 Route Handlers"]
  Modules["src/modules/* & src/lib/*\nvalidation (zod), pricing, geo, vietnam-places,\npassword-breach, rate-limit, payments, i18n"]
  SupaAuth["Supabase Auth\n(JWT/Cookie, Email/SMTP, OAuth optional)"]
  SupaDB["Supabase PostgreSQL\n46 bảng (RLS 100%) + RPC SECURITY DEFINER\n+ pg_cron (*/5 * * * *)"]
  SupaRT["Supabase Realtime\n(messages, notifications)"]
  SupaStore["Supabase Storage\n(ảnh tin đăng, chứng từ)"]
  Upstash["Upstash Redis / Vercel KV\n(rate-limit phân tán)"]
  Gemini["Gemini / OpenAI API\n(AI_PROVIDER=gemini, verified=false)"]
  HIBP["HaveIBeenPwned API\n(k-anonymity prefix5)"]
  GeoExt["Esri ArcGIS Tiles\n& Nominatim OSM (search/reverse)"]
  Email["Resend Email API\n(tùy chọn, chưa bật)"]
  PayOS["PayOS / Webhook\n(HOÃN - PAYMENT_PROVIDER=none)"]

  Browser --> MW --> RSC
  RSC --> Modules
  Modules --> SupaAuth
  Modules --> SupaDB
  Browser --> SupaRT
  Browser --> SupaStore
  Browser --> GeoExt
  Modules --> GeoExt
  Modules --> Upstash
  Modules --> Gemini
  Modules --> HIBP
  Modules -. tùy chọn .-> Email
  Modules -. hoãn .-> PayOS
```

---

## 3. Truy vết 6 luồng nghiệp vụ cốt lõi (UI → Action/API → DB/RPC → RLS)

### 3.1. Đăng tin phụ phẩm (thường, giọng nói, CSV hàng loạt)
- **UI:** `/farmer/create`, `/farmer/listings`, `/farmer/listings/[id]/edit`, `/organizations/[slug]` (CSV import).
- **Thành phần phụ trợ:** `ListingForm` (`src/components/listing-form.tsx`), `VoiceListingAssistant` + `src/modules/voice/parser.ts`, `VietnamPlacePicker` (`src/components/domain/vietnam-place-picker.tsx`), `ImageUploader` (`src/lib/image-compress.ts`), `src/modules/organizations/csv.ts`.
- **Server Actions:** `src/app/farmer/actions.ts` (`createListing`, `updateListing`), `src/modules/organizations/actions.ts` (CSV bulk import).
- **DB/RPC:** `public.listings`, `public.listing_images`, `public.pickup_locations`; RPC `create_listing`, `edit_listing` (optimistic locking theo `updated_at`), `bulk_create_listings`, `validate_bulk_tiers`.
- **Bảo vệ:** Middleware chặn role ngoài `farmer`/`admin`; RLS khóa chủ sở hữu tin hoặc thành viên tổ chức có quyền; `pickup_locations` tách riêng tọa độ lấy hàng khỏi `area_lat/area_lng` công khai.
- **Lưu ý dữ liệu hiện tại:** Toàn bộ 12 tin active trên Production có `moisture_pct = null` và `location_precision = 'unknown'` (`BUG-005`).

### 3.2. Tìm nguồn, Ghép cung–cầu, Gom nhiều nông hộ & Bản đồ mùa vụ
- **UI:** `/browse`, `/browse/[id]`, `/browse?view=map`, `/sourcing`, `/seasons`, `/prices`, `/economics`.
- **Logic:** `src/modules/sourcing/matcher.ts`, `src/modules/seasons/catalog.ts`, `src/modules/economics/calculator.ts`, `src/lib/geo.ts` (`locateListing` chỉ trả tọa độ khi `location_precision='area'` & `location_source='seller'`), `src/lib/vietnam-places.ts` (34 tỉnh/thành theo Nghị quyết 202/2025/QH15).
- **DB/RPC:** `public.listings`, `public.consolidation_plans`, `public.consolidation_plan_items`, `public.seasonal_supply_forecasts`; RPC `save_consolidation_plan`, `create_seasonal_forecast`, `get_market_price_board`.
- **Phát hiện Phase 0:** Tin đăng cũ còn ghi `tây nguyên`, `Long An`, `Tiền Giang`, `Bến Tre`, `Hậu Giang` (`BUG-003`); `seasonal_supply_forecasts` = `0` dòng trên cả Prod & Staging (`BUG-007`).

### 3.3. Bảng nhu cầu thu mua, RFQ & Chat Realtime
- **UI:** `/demands`, `/rfq`, `/rfq/[id]`, `/messages`, `/messages/[id]`, `/notifications`.
- **Server Actions:** `src/modules/rfq/actions.ts`, `src/modules/messaging/actions.ts`, `src/app/notifications/actions.ts`.
- **DB/RPC:** `public.buyer_demands`, `public.rfq_requests`, `public.rfq_offers`, `public.conversations`, `public.messages`; RPC `create_rfq`, `submit_rfq_offer`, `respond_rfq`, `accept_rfq_and_create_order`, `get_or_create_conversation`, `send_message`.
- **Realtime:** `public.messages` và `public.notifications` qua Supabase Realtime.
- **Lỗi P0/P1 đã xác nhận (`BUG-002`):** Policy `demands_select` cấp cho `{authenticated, anon}` gọi `public.is_org_member(buyer_org_id)`, nhưng `anon` **không có quyền `EXECUTE`** trên `is_org_member(uuid)` → query `/demands` cho khách vãng lai lỗi `42501`, UI nuốt lỗi và hiện *"Chưa có nhu cầu thu mua nào"*, trong khi `/ai` dùng RPC `SECURITY DEFINER` `get_market_price_reference` nên trả `open_demands_count = 2`.

### 3.4. Đặt đơn COD, Giá sỉ, Idempotency & Đối soát thanh toán
- **UI:** `/cart`, `/checkout`, `/profile/orders`, `/profile/orders/[id]`, `/farmer/orders`, `/admin/reconciliation`, `/payment/mock` (khóa ở Prod).
- **Logic:** `src/lib/cart-store.ts`, `src/lib/pricing.ts` (`quoteCartLines` khớp SQL `effective_unit_price`), `src/lib/payments/*`, `src/app/api/payments/webhook/[provider]/route.ts`.
- **Server Actions:** `src/app/checkout/actions.ts` (`quoteCheckout`, `placeOrder` — kiểm `expectedTotal` cả khi gửi `idempotencyKey`, chỉ miễn nếu key đó đã commit đơn trong `order_idempotency_keys`), `src/app/farmer/orders/actions.ts`, `src/app/profile/orders/actions.ts`, `src/app/admin/reconciliation/actions.ts`.
- **DB/RPC:** `orders`, `order_items`, `order_status_history`, `order_idempotency_keys`, `payment_intents`, `payment_receipts`, `webhook_inbox`, `reconciliation_cases`, `allocation_decisions`, `stock_returns`; RPC `place_order`, `update_order_item_status`, `cancel_order`, `expire_unpaid_orders`, `record_verified_payment`, `assert_fulfillment`, `request_current_allocation`, `approve_allocation`, `confirm_stock_return`.
- **Cơ chế an toàn:** `PAYMENT_PROVIDER=none` (COD-only). Chặn giao hàng ở DB khi còn giữ đối soát. Hoàn tiền/phân bổ cần phê duyệt kép (dual-control).

### 3.5. Giao nhận, Điểm tập kết & Logistics
- **UI:** `/logistics`, `/farmer/orders` (form cập nhật vận đơn), `/browse?view=map`.
- **Logic:** `src/modules/logistics/estimator.ts` (tải trọng kg + thể tích m³ + cước đường chim bay tham khảo), `src/components/map/leaflet-map.tsx` (Esri Street/Satellite/Topo, `VIETNAM_MAX_BOUNDS`, Hoàng Sa/Trường Sa).
- **Server Actions & API:** `src/modules/logistics/actions.ts` (`upsertShipment`, điểm tập kết), `/api/geo/search`, `/api/geo/reverse`.
- **DB/RPC:** `collection_hubs`, `shipments`, `shipment_events`; RPC `upsert_shipment`, `add_shipment_event`.
- **Phát hiện Phase 0:** `/logistics` cộng lẫn `stock` khác đơn vị (`kg`, `bó`, `bao`) dưới nhãn *"Tổng tồn kho (đơn vị)"* (`BUG-004`). Chưa có vai trò `transporter`/`driver` riêng và chưa có adapter định tuyến đường bộ thực tế (`BUG-008`).

### 3.6. Carbon ESG, Hộ chiếu lô hàng QR & Open API v1
- **UI:** `/carbon`, `/phuong-phap-tinh`, `/leaderboard`, `/farmer/batches`, `/passport/[batchCode]`, `/developers`, `/knowledge`.
- **Route Handlers:** `/api/carbon/export` (CSV chống formula injection, XLS, JSON), `/api/v1/categories`, `/api/v1/impact`, `/api/v1/listings`, `/api/v1/openapi.json`, `/api/v1/passport/[batchCode]`.
- **Logic:** `src/modules/carbon/report.ts` (`computeCarbonAccounting` trả `net_co2e_kg: null` và `insufficient_transport_data` khi thiếu cự ly vận đơn), `src/modules/passport/qr.ts`.
- **DB/RPC:** `carbon_ledger`, `carbon_methodology_versions`, `carbon_adjustments`, `esg_report_exports`, `material_batches`, `batch_custody_events`, `knowledge_articles`, `feature_flags`, `admin_audit_logs`; RPC `get_carbon_analytics`, `record_carbon_adjustment`, `record_esg_export`, `create_material_batch`, `append_custody_event`, `get_material_passport`.
- **Lưu ý dữ liệu Production:** `completed_items = 4`, `0/4` bằng chứng vận đơn, `0` lô `material_batches` (`382,5 kg` CO₂e gộp ước tính, chưa tính ròng).

---

## 4. Dịch vụ & phụ thuộc bên ngoài

| Dịch vụ | Mục đích | Đang dùng ở code | Trạng thái / Ghi nhận trên `/privacy` |
|---|---|---|---|
| Supabase (`anawrcyvbzqpmqydnylw` / `dfuvvoyslrpzmekncumo`) | DB, Auth, RLS, Storage, Realtime, `pg_cron` | Có | Có ghi trong `/privacy` |
| Vercel | Hosting Next.js, Edge Middleware, Runtime logs | Có | Có ghi trong `/privacy` |
| Upstash Redis / Vercel KV | Rate limiting phân tán (`src/lib/rate-limit.ts`) | Có | **Thiếu trong `/privacy`** (`BUG-006`) |
| Google Gemini API | Phân tích ảnh, nháp tin, trợ lý AI (`src/modules/ai/provider.ts`) | Có (`AI_PROVIDER=gemini`) | **Thiếu trong `/privacy`** (`BUG-006`) |
| Esri ArcGIS Online | Ảnh nền bản đồ Đường phố / Vệ tinh / Địa hình (`leaflet-map.tsx`) | Có | **Lệch:** `/privacy` đang ghi *OpenStreetMap France* (`BUG-006`) |
| Nominatim OpenStreetMap | Tìm kiếm địa chỉ & reverse geocoding (`/api/geo/*`) | Có | **Chưa ghi rõ** (`BUG-006`) |
| HaveIBeenPwned Pwned Passwords | Kiểm tra mật khẩu rò rỉ k-anonymity (`password-breach.ts`) | Có | **Thiếu trong `/privacy`** (`BUG-006`) |
| Custom Gmail SMTP (Supabase Auth) | Gửi email xác minh / quên mật khẩu | Đã tắt `Confirm email` → đăng ký/đăng nhập chạy lại; Custom SMTP cần kiểm tra cho `/forgot-password` | **Cần kiểm tra lại cho `/forgot-password` (`BUG-001` P1)** |
| Resend Email API | Email đơn hàng giao dịch | Tùy chọn (`RESEND_API_KEY`) | Chưa bật |
| PayOS | Thanh toán online | Code sẵn, bị khóa (`PAYMENT_PROVIDER=none`) | Hoãn sang giai đoạn sau |

---

## 5. Bảo mật & kiểm soát truy cập

- **Headers (`next.config.mjs`):** CSP chặt (`connect-src` giới hạn Supabase host), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(self), geolocation=(self), payment=()`, HSTS trên Production.
- **Ranh giới an ninh:** Middleware (`src/lib/route-access.ts`) chỉ là lớp UX; ranh giới chính là RLS (46/46 bảng bật RLS) + `SECURITY DEFINER` RPC có kiểm `auth.uid()`, `my_role()`, `is_admin()`, `is_org_member()`.
- **Ẩn danh tài khoản:** `anonymize_my_account` chặn nếu còn hồ sơ đối soát/hoàn tiền mở.
