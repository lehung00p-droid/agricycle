# Điểm sử dụng server action

Tra tên trong mã ứng dụng. Tham chiếu văn bản không chứng minh luồng chạy thành công.

|Hàm|Khai báo|Nơi có tham chiếu|
|---|---|---|
|resolveReport|src/app/admin/actions.ts|src/app/admin/admin-controls.tsx|
|saveCategory|src/app/admin/actions.ts|src/app/admin/admin-controls.tsx|
|setListingStatus|src/app/admin/actions.ts|src/app/admin/admin-controls.tsx, src/app/farmer/actions.ts, src/components/listing-actions.tsx|
|setUserLocked|src/app/admin/actions.ts|src/app/admin/admin-controls.tsx|
|verifyOrganizationAction|src/app/admin/organizations/actions.ts|src/app/admin/organizations/org-verify-controls.tsx|
|decide|src/app/admin/reconciliation/actions.ts|src/app/admin/reconciliation/review.tsx|
|toggleFeatureFlagAction|src/app/admin/system/actions.ts|src/app/admin/system/flag-toggle.tsx|
|placeOrder|src/app/checkout/actions.ts|src/app/checkout/checkout-form.tsx|
|validateCart|src/app/checkout/actions.ts|src/app/checkout/checkout-form.tsx|
|createListing|src/app/farmer/actions.ts|src/components/listing-form.tsx|
|setListingStatus|src/app/farmer/actions.ts|src/app/admin/actions.ts, src/app/admin/admin-controls.tsx, src/components/listing-actions.tsx|
|updateListing|src/app/farmer/actions.ts|src/components/listing-form.tsx|
|setItemStatus|src/app/farmer/orders/actions.ts|src/app/farmer/orders/item-actions.tsx|
|markAllRead|src/app/notifications/actions.ts|src/app/notifications/mark-read.tsx|
|mockPay|src/app/payment/mock/actions.ts|src/app/payment/mock/mock-pay-buttons.tsx|
|changePassword|src/app/profile/actions.ts|src/app/profile/profile-forms.tsx|
|deleteAddress|src/app/profile/actions.ts|src/app/profile/profile-forms.tsx|
|deleteMyAccount|src/app/profile/actions.ts|src/app/profile/profile-forms.tsx|
|saveAddress|src/app/profile/actions.ts|src/app/profile/profile-forms.tsx|
|updateProfile|src/app/profile/actions.ts|src/app/profile/profile-forms.tsx|
|cancelOrder|src/app/profile/orders/actions.ts|src/app/profile/orders/[id]/order-actions.tsx|
|confirmReceived|src/app/profile/orders/actions.ts|src/app/profile/orders/[id]/order-actions.tsx|
|getReorderItems|src/app/profile/orders/actions.ts|src/app/profile/orders/[id]/order-actions.tsx|
|replacementLink|src/app/profile/orders/actions.ts|src/app/profile/orders/[id]/order-actions.tsx|
|submitReview|src/app/profile/orders/actions.ts|src/app/profile/orders/[id]/order-actions.tsx|
|registerAccount|src/app/register/actions.ts|src/app/register/register-form.tsx|
|resetPassword|src/app/reset-password/actions.ts|src/app/reset-password/page.tsx|
|fetchMarketReference|src/modules/ai/actions.ts|src/app/ai/ai-workspace.tsx|
|runByproductAnalysis|src/modules/ai/actions.ts|src/app/ai/ai-workspace.tsx|
|runListingDraft|src/modules/ai/actions.ts|src/app/ai/ai-workspace.tsx|
|runSupplyAssistant|src/modules/ai/actions.ts|src/app/ai/ai-workspace.tsx|
|createCollectionHub|src/modules/logistics/actions.ts|src/app/logistics/logistics-client.tsx|
|upsertShipment|src/modules/logistics/actions.ts|**Cần kiểm tra điểm gọi**|
|sendMessage|src/modules/messaging/actions.ts|src/app/messages/[id]/chat-thread.tsx|
|startConversation|src/modules/messaging/actions.ts|src/components/domain/supplier-actions.tsx|
|acceptOrgInvite|src/modules/organizations/actions.ts|src/app/organizations/[slug]/org-controls.tsx|
|changeOrgMemberRole|src/modules/organizations/actions.ts|src/app/organizations/[slug]/org-controls.tsx|
|createOrganization|src/modules/organizations/actions.ts|src/app/organizations/new/new-org-form.tsx|
|importCsvListings|src/modules/organizations/actions.ts|src/app/organizations/[slug]/org-controls.tsx|
|inviteOrgMember|src/modules/organizations/actions.ts|src/app/organizations/[slug]/org-controls.tsx|
|previewCsvListings|src/modules/organizations/actions.ts|src/app/organizations/[slug]/org-controls.tsx|
|removeOrgMember|src/modules/organizations/actions.ts|src/app/organizations/[slug]/org-controls.tsx|
|requestOrgVerification|src/modules/organizations/actions.ts|src/app/organizations/[slug]/org-controls.tsx|
|toggleFavoriteSupplier|src/modules/organizations/actions.ts|src/components/domain/supplier-actions.tsx|
|updateOrganization|src/modules/organizations/actions.ts|**Cần kiểm tra điểm gọi**|
|appendCustodyEvent|src/modules/passport/actions.ts|src/app/farmer/batches/batch-manager.tsx|
|createMaterialBatch|src/modules/passport/actions.ts|src/app/farmer/batches/batch-manager.tsx|
|convertRfqToOrder|src/modules/rfq/actions.ts|src/app/rfq/[id]/rfq-actions.tsx|
|createBuyerDemand|src/modules/rfq/actions.ts|src/app/demands/demand-form.tsx|
|createRfq|src/modules/rfq/actions.ts|src/components/domain/supplier-actions.tsx|
|respondRfq|src/modules/rfq/actions.ts|src/app/rfq/[id]/rfq-actions.tsx|
|submitRfqOffer|src/modules/rfq/actions.ts|src/app/rfq/[id]/rfq-actions.tsx|