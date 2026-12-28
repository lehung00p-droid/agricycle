# Đối chiếu 17 migration

Chỉ mục khai báo SQL. Danh sách hàm gồm cả hàm được định nghĩa lại. Không suy ra trạng thái production từ file.

## 20260101000000_core.sql

Bảng tạo mới tìm thấy — categories, settings, users

Hàm khai báo — f_unaccent, handle_new_user, is_admin, my_role, setting_numeric, touch_updated_at, unit_weight_kg

## 20260101000100_marketplace.sql

Bảng tạo mới tìm thấy — addresses, carbon_ledger, listing_images, listings, notifications, order_items, order_status_history, orders, reports, reviews

Hàm khai báo — listings_set_deleted_at

## 20260101000200_rls.sql

Bảng tạo mới tìm thấy — —

Hàm khai báo — is_order_buyer, is_order_farmer

## 20260101000300_functions.sql

Bảng tạo mới tìm thấy — —

Hàm khai báo — admin_set_user_locked, anonymize_my_account, cancel_order, get_leaderboard, get_platform_impact, get_rating_summary, is_valid_transition, mark_order_paid, order_items_after_status, order_items_before_update, period_start, place_order, push_notification, submit_review, update_order_item_status

## 20260101000400_geo.sql

Bảng tạo mới tìm thấy — —

Hàm khai báo — —

## 20261225000100_order_integrity.sql

Bảng tạo mới tìm thấy — payment_receipts

Hàm khai báo — cancel_order, expire_unpaid_orders, lock_pending_stock, mark_order_paid, record_payment, reprice_cancelled_lines, reserve_online_order, update_order_item_status

## 20261225000200_data_integrity.sql

Bảng tạo mới tìm thấy — —

Hàm khai báo — admin_set_user_locked, anonymize_my_account, check_order_buyer, edit_listing

## 20261225000300_reconciliation.sql

Bảng tạo mới tìm thấy — allocation_decisions, payment_intents, reconciliation_cases, stock_returns, webhook_inbox

Hàm khai báo — anonymize_my_account, approve_allocation, assert_fulfillment, claim_payment_intent, confirm_stock_return, finish_payment_intent, guard_fulfillment, hold_order, order_items_after_status, queue_payment_intent, record_payment, record_verified_payment, reprice_cancelled_lines, request_allocation, reserve_online_order, update_order_item_status

## 20261225000400_listing_location.sql

Bảng tạo mới tìm thấy — pickup_locations

Hàm khai báo — create_listing, edit_listing, erase_pickup_on_delete

## 20261225000500_admin_queue.sql

Bảng tạo mới tìm thấy — —

Hàm khai báo — admin_queue, request_current_allocation

## 20261226000100_organizations_marketplace_b2b.sql

Bảng tạo mới tìm thấy — favorite_suppliers, organization_audit_logs, organization_invitations, organization_members, organizations

Hàm khai báo — accept_org_invitation, admin_verify_organization, bulk_create_listings, create_organization, edit_listing, effective_unit_price, get_supplier_trust_score, has_org_role, invite_org_member, is_org_member, log_org_event, place_order, prevent_org_audit_mutation, remove_org_member, request_org_verification, update_org_member_role, update_organization, validate_bulk_tiers

## 20261226000200_rfq_messaging.sql

Bảng tạo mới tìm thấy — buyer_demands, conversations, messages, rfq_offers, rfq_requests

Hàm khai báo — accept_rfq_and_create_order, can_access_conversation, can_access_rfq, create_rfq, get_or_create_conversation, respond_rfq, send_message, submit_rfq_offer

## 20261226000300_logistics_passport.sql

Bảng tạo mới tìm thấy — batch_custody_events, collection_hubs, material_batches, shipment_events, shipments

Hàm khai báo — add_shipment_event, append_custody_event, can_access_shipment, compute_custody_hash, create_material_batch, get_material_passport, prevent_custody_mutation, prevent_shipment_event_mutation, upsert_shipment

## 20261226000400_ai_intelligence.sql

Bảng tạo mới tìm thấy — ai_runs

Hàm khai báo — get_market_price_reference, log_ai_run

## 20261226000500_carbon_esg.sql

Bảng tạo mới tìm thấy — carbon_methodology_versions, esg_report_exports

Hàm khai báo — get_carbon_analytics, record_esg_export

## 20261226000600_enterprise_knowledge_advisors.sql

Bảng tạo mới tìm thấy — admin_audit_logs, feature_flags, knowledge_articles

Hàm khai báo — admin_log_action, admin_set_feature_flag, list_public_profiles, prevent_admin_audit_mutation

## 20261227000100_fix_material_batches_rls.sql

Bảng tạo mới tìm thấy — —

Hàm khai báo — can_access_batch
