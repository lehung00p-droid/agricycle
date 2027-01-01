# Kiểm toán UX & Hành trình Người dùng (Phase 7)

- **Quét 24 lượt (`12` route × Desktop `1440×900` + Mobile `390×844`):**
  - Trước Phase 7: `/carbon` mobile tràn ngang `532px / 390px` (`BUG-014`) do `.chip.warning` trong `.ledger dd`.
  - Sau Phase 7: sửa CSS `.ledger` 1 cột + `.chip` wrap ở `<= 640px`, kiểm chứng lại `24/24` không tràn ngang (`overflow: false`).
- **PWA an toàn quyền riêng tư:** `public/sw.js` chỉ cache tài nguyên tĩnh công khai (`manifest.webmanifest`, icon, `/_next/static/`), bỏ qua hoàn toàn `/api/`, `/admin`, `/profile`, `/checkout`, `/farmer`, `/rfq`, `/messages`, `/auth` và dọn cache khi đăng xuất.
- **Offline banner:** `PwaOfflineBanner` hiển thị cảnh báo rõ khi mất mạng, không bao giờ giả báo đã lưu dữ liệu.
