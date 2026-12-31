# Kế hoạch migration & chuyển dữ liệu an toàn — Phase 1

> Migration mới thêm ở Phase 1: **`20270101000100_phase1_data_security_legal.sql`** (thứ **21**).  
> Toàn bộ 20 migration cũ được **giữ nguyên**, **chưa áp** migration số 21 lên Staging/Production trong bước này.

---

## 1. Thứ tự đầy đủ 21 migration
1. `20260101000000_core.sql`
2. `20260101000100_marketplace.sql`
3. `20260101000200_rls.sql`
4. `20260101000300_functions.sql`
5. `20260101000400_geo.sql`
6. `20261225000100_order_integrity.sql`
7. `20261225000200_data_integrity.sql`
8. `20261225000300_reconciliation.sql`
9. `20261225000400_listing_location.sql`
10. `20261225000500_admin_queue.sql`
11. `20261226000100_organizations_marketplace_b2b.sql`
12. `20261226000200_rfq_messaging.sql`
13. `20261226000300_logistics_passport.sql`
14. `20261226000400_ai_intelligence.sql`
15. `20261226000500_carbon_esg.sql`
16. `20261226000600_enterprise_knowledge_advisors.sql`
17. `20261227000100_fix_material_batches_rls.sql`
18. `20261229000100_phase1_stability.sql`
19. `20261229000200_phase3_innovation.sql`
20. `20261229000300_phase4_business_esg.sql`
21. **`20270101000100_phase1_data_security_legal.sql`** *(MỚI — Phase 1)*

## 2. Kiểm tra trước khi áp lên Staging / Production
```sql
-- 1. Kiểm kê trước migration (chỉ đọc)
select
  (select count(*) from public.listings) as listings_cnt,
  (select count(*) from public.buyer_demands where status = 'open') as open_demands_cnt,
  (select count(*) from public.users) as users_cnt;

-- 2. Sau khi áp migration 20270101000100_phase1_data_security_legal.sql:
select region_resolution_status, count(*)::int
from public.listings
group by region_resolution_status
order by region_resolution_status;

select count(*) as admin_regions_cnt from public.admin_regions; -- kỳ vọng = 34
select count(*) as rls_disabled from pg_tables where schemaname = 'public' and rowsecurity = false; -- kỳ vọng = 0
```

## 3. Tính tương thích ngược & Idempotency
- Mọi bảng/cột mới đều dùng `if not exists`, có giá trị `default` an toàn (`visibility = 'public'`, `conversion_source`, `weight_precision`, `region_catalog_version`).
- Backfill địa giới giữ nguyên `region` và lưu `region_original`; có thể chạy lại `select public.backfill_listing_regions();` nhiều lần mà không mất dữ liệu hay ghi đè dòng `manual_confirmed`.
- Không `DROP TABLE`, không `DELETE` dữ liệu giao dịch.

## 4. Chiến lược rollback / forward-fix
- Do migration hoàn toàn cộng thêm (additive), nếu ứng dụng gặp lỗi sau triển khai:
  1. Rollback mã nguồn Vercel về commit trước (`ea5f7aa` / `7ee437a`).
  2. Giữ nguyên schema mới (tương thích ngược) và áp bản **forward-fix** nếu cần điều chỉnh policy/RPC — không drop cột đã backfill.
  3. Revalidate `/demands`, `/ai`, `/logistics`, `/browse`, `/profile` sau khi cập nhật.
