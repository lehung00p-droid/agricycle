# Báo cáo Hiệu năng Thực đo (Phase 8)

> Đo trực tiếp 3 vòng HTTP GET chỉ đọc ngày **2027-01-01** trên `https://agricycle-vn.vercel.app/` (máy khách Việt Nam → Vercel `iad1` → Supabase `ap-southeast-1`). **Không bịa số Lighthouse.**

| Route | 3 lần đo (ms) | p50 (ms) | Max (ms) | HTTP |
|---|---:|---:|---:|---:|
| `/healthz` | `1681, 1173, 1194` | **`1194`** | `1681` | `200` |
| `/` | `2294, 1950, 2408` | **`2294`** | `2408` | `200` |
| `/browse` | `4030, 2136, 1993` | **`2136`** | `4030` | `200` |
| `/logistics` | `735, 921, 1569` | **`921`** | `1569` | `200` |
| `/carbon` | `2238, 1352, 1563` | **`1563`** | `2238` | `200` |
| `/prices` | `1754, 2385, 2789` | **`2385`** | `2789` | `200` |

## Nhận định & hướng tối ưu
- Độ trễ p50 (~`0.9s – 2.4s`) chủ yếu do chênh lệch vùng địa lý giữa Vercel region `iad1` (Mỹ) và Supabase `ap-southeast-1` (Singapore).
- Khuyến nghị ở giai đoạn scale (Phase 9): chuyển Vercel Function Region về `sin1` (Singapore) cùng vùng với Supabase để cắt giảm mạnh độ trễ round-trip DB.
