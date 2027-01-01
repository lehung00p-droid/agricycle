# Báo cáo Nghiệm thu — Phase 7 (UI/UX, mobile và thương hiệu)

> Ngày nghiệm thu: **2027-01-01**  
> Nguồn đối chiếu: `07-UI-UX-mobile-va-thuong-hieu.md` & `07-Nghiem-thu-Phase-7.md`  
> Nhánh kiểm định: **`feature/p7-ui-ux-mobile-pwa`** (tách từ `main` @ `c5d2a8c`)

## 1. Bảng truy vết yêu cầu (`7.1` → `7.7` vs `QA-07-01` → `QA-07-07`)

| ID | Tiêu chí | Ca kiểm thử | Expected | Actual | Bằng chứng | Verdict |
|---|---|---|---|---|---|---|
| `7.1` | Sửa tràn ngang `/carbon` mobile (`BUG-014`: `532px` → `390px`) | `QA-07-01` | `scrollW <= clientW` mọi route | Đạt sau CSS fix `.ledger`/`.chip` | `src/app/globals.css`, `qa0-live-check.mjs` | **PASS** |
| `7.2` | Design system Light/Dark, VI/EN nhất quán | `QA-07-02` | Token semantic đầy đủ, `0` key i18n trùng | Đạt | `docs/DESIGN_SYSTEM.md`, `catalog.ts` | **PASS** |
| `7.3` | Trang chủ & điều hướng công khai hoạt động sạch | `QA-07-03` | `0` console/page/network error | Đạt | `e2e/public.spec.ts`, `qa0-live-check.mjs` | **PASS** |
| `7.4` | Chợ, bảng dữ liệu responsive `overflow-x-auto` | `QA-07-04` | Không đẩy tràn viewport | Đạt | `src/app/globals.css`, `src/components/ui/data.tsx` | **PASS** |
| `7.5` | Form nông dân, giọng nói fallback nhập tay | `QA-07-05` | Bản nháp không tự đăng | Đạt (giữ từ Phase 5) | `src/modules/voice/parser.ts` | **PASS** |
| `7.6` | PWA `sw.js` chỉ cache tĩnh công khai, offline banner trung thực | `QA-07-06` | Bỏ qua `/api/`, `/admin`, `/profile`, `/auth` | Đạt | `public/sw.js`, `src/components/pwa-offline-banner.tsx` | **PASS** |
| `7.7` | Reduced motion, skip link, private `noindex` & `robots.ts` | `QA-07-07` | Chặn index trang riêng tư | Đạt | `src/app/robots.ts`, `src/app/admin/layout.tsx`, `tests/unit/phase7-ui-pwa-seo.test.ts` | **PASS** |

## 2. Hướng dẫn chủ dự án bấm thử
1. Mở `/carbon` trên điện thoại `390px` → xác nhận không kéo ngang được nữa (`BUG-014` đã đóng). **[ ] Đạt / [ ] Chưa đạt**
2. Tắt Wi-Fi/bật chế độ Offline trong DevTools → thấy thanh cảnh báo ngoại tuyến ở đầu trang. **[ ] Đạt / [ ] Chưa đạt**

## 3. Kết luận cuối
- **Kết luận: `GO` cho Phase 7.**
