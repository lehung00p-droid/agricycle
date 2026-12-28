# Baseline build Next 15.5.31

Kích thước JS từ build local. Chưa đo Lighthouse, LCP, INP, CLS hay độ trễ Supabase. Không quy đổi dung lượng bundle thành điểm tốc độ.

```text
                                 Size  First Load JS
┌ ƒ /                                    1.58 kB         114 kB
├ ƒ /_not-found                            189 B         104 kB
├ ƒ /admin                                 189 B         104 kB
├ ƒ /admin/categories                      173 B         146 kB
├ ƒ /admin/listings                        187 B         149 kB
├ ƒ /admin/organizations                 2.13 kB         147 kB
├ ƒ /admin/reconciliation                5.25 kB         138 kB
├ ƒ /admin/reports                         187 B         149 kB
├ ƒ /admin/system                        2.07 kB         147 kB
├ ƒ /admin/users                           172 B         146 kB
├ ƒ /ai                                  8.45 kB         154 kB
├ ƒ /api/carbon/export                     189 B         104 kB
├ ƒ /api/geo/reverse                       189 B         104 kB
├ ƒ /api/geo/search                        189 B         104 kB
├ ƒ /api/payments/webhook/[provider]       189 B         104 kB
├ ƒ /api/v1/categories                     189 B         104 kB
├ ƒ /api/v1/impact                         189 B         104 kB
├ ƒ /api/v1/listings                       189 B         104 kB
├ ƒ /api/v1/openapi.json                   189 B         104 kB
├ ƒ /api/v1/passport/[batchCode]           189 B         104 kB
├ ƒ /auth/callback                         189 B         104 kB
├ ƒ /auth/locked                         1.35 kB         139 kB
├ ƒ /auth/signout                          189 B         104 kB
├ ƒ /auth/verify                         3.95 kB         227 kB
├ ƒ /browse                              1.64 kB         155 kB
├ ƒ /browse/[id]                         8.54 kB         163 kB
├ ƒ /carbon                              2.36 kB         135 kB
├ ƒ /cart                                4.73 kB         151 kB
├ ƒ /checkout                            6.79 kB         181 kB
├ ƒ /dashboard                           1.57 kB         111 kB
├ ƒ /demands                             2.22 kB         144 kB
├ ƒ /developers                          1.57 kB         108 kB
├ ƒ /farmer/batches                      4.64 kB         147 kB
├ ƒ /farmer/create                         150 B         259 kB
├ ƒ /farmer/listings                     2.64 kB         153 kB
├ ƒ /farmer/listings/[id]/edit             150 B         259 kB
├ ƒ /farmer/orders                       2.44 kB         148 kB
├ ƒ /forgot-password                     5.13 kB         256 kB
├ ƒ /healthz                               189 B         104 kB
├ ƒ /knowledge                           1.57 kB         108 kB
├ ƒ /knowledge/[slug]                      167 B         107 kB
├ ƒ /leaderboard                           172 B         107 kB
├ ƒ /login                                5.7 kB         256 kB
├ ƒ /logistics                           3.53 kB         153 kB
├ ○ /manifest.webmanifest                  189 B         104 kB
├ ƒ /messages                            1.57 kB         108 kB
├ ƒ /messages/[id]                       2.47 kB         217 kB
├ ƒ /notifications                       1.99 kB         147 kB
├ ƒ /organizations                       1.57 kB         108 kB
├ ƒ /organizations/[slug]                5.69 kB         148 kB
├ ƒ /organizations/new                   2.45 kB         141 kB
├ ƒ /passport/[batchCode]                1.57 kB         108 kB
├ ƒ /payment/mock                        3.47 kB         150 kB
├ ƒ /phuong-phap-tinh                      189 B         104 kB
├ ƒ /privacy                               172 B         107 kB
├ ƒ /profile                             4.43 kB         150 kB
├ ƒ /profile/orders                        181 B         110 kB
├ ƒ /profile/orders/[id]                 5.41 kB         152 kB
├ ƒ /register                             7.2 kB         185 kB
├ ƒ /reset-password                      5.45 kB         256 kB
├ ƒ /rfq                                   167 B         107 kB
├ ƒ /rfq/[id]                            4.63 kB         147 kB
├ ○ /robots.txt                            189 B         104 kB
├ ƒ /sitemap.xml                           189 B         104 kB
└ ƒ /terms                                 172 B         107 kB
+ First Load JS shared by all             103 kB
  ├ chunks/1255-938ff32cf2158a6c.js      46.6 kB
  ├ chunks/4bd1b696-f785427dddbba9fb.js  54.2 kB
  └ other shared chunks (total)          2.54 kB


ƒ Middleware                             96.4 kB

○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand


```