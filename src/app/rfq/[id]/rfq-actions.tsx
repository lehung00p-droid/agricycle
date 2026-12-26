"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, Select, Textarea } from "@/components/ui/form";
import { useI18n } from "@/lib/i18n/client";
import { useToast } from "@/components/ui/toast";
import { convertRfqToOrder, respondRfq, submitRfqOffer } from "@/modules/rfq/actions";

export function RfqNegotiationControls({
  rfqId,
  defaultPrice,
  defaultQty,
  isBuyer,
  canAccept,
  canConvert,
  payosEnabled,
}: {
  rfqId: string;
  defaultPrice: number;
  defaultQty: number;
  isBuyer: boolean;
  canAccept: boolean;
  canConvert: boolean;
  payosEnabled: boolean;
}) {
  const { t } = useI18n();
  const toast = useToast();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");

  return (
    <div className="space-y-4">
      <form
        className="surface space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          setError("");
          const fd = new FormData(e.currentTarget);
          start(async () => {
            const res = await submitRfqOffer({
              rfqId,
              unitPrice: fd.get("unitPrice"),
              qty: fd.get("qty"),
              shippingFee: fd.get("shippingFee") || 0,
              validHours: fd.get("validHours") || 72,
              note: String(fd.get("note") ?? ""),
            });
            if (!res.ok) {
              setError(res.error);
              return;
            }
            toast(t("Đã gửi báo giá mới."));
            router.refresh();
          });
        }}
      >
        <h2 className="text-lg font-semibold">{t("Gửi đề xuất / thương lượng giá")}</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <Label htmlFor="off-price">{t("Đơn giá")}</Label>
            <Input id="off-price" name="unitPrice" type="number" min={1} defaultValue={defaultPrice} required />
          </div>
          <div className="space-y-1">
            <Label htmlFor="off-qty">{t("Số lượng")}</Label>
            <Input id="off-qty" name="qty" type="number" min={1} defaultValue={defaultQty} required />
          </div>
          <div className="space-y-1">
            <Label htmlFor="off-ship">{t("Phí vận chuyển")}</Label>
            <Input id="off-ship" name="shippingFee" type="number" min={0} defaultValue={0} />
          </div>
        </div>
        <div className="space-y-1">
          <Label htmlFor="off-note">{t("Ghi chú")}</Label>
          <Textarea id="off-note" name="note" maxLength={1000} />
        </div>
        {error && <Alert kind="error">{error}</Alert>}
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="ac-btn" disabled={pending}>
            {t("Gửi báo giá")}
          </button>
          {canAccept && (
            <button
              type="button"
              className="ac-btn quiet"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const res = await respondRfq(rfqId, "accept");
                  toast(res.ok ? t("Đã chấp nhận báo giá.") : res.error);
                  if (res.ok) router.refresh();
                })
              }
            >
              {t("Chấp nhận báo giá")}
            </button>
          )}
          <button
            type="button"
            className="ac-btn quiet"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const res = await respondRfq(rfqId, "reject");
                toast(res.ok ? t("Đã từ chối RFQ.") : res.error);
                if (res.ok) router.refresh();
              })
            }
          >
            {t("Từ chối")}
          </button>
        </div>
      </form>

      {isBuyer && canConvert && (
        <form
          className="surface space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            setError("");
            const fd = new FormData(e.currentTarget);
            start(async () => {
              const res = await convertRfqToOrder({
                rfqId,
                fullName: String(fd.get("fullName") ?? ""),
                phone: String(fd.get("phone") ?? ""),
                address: String(fd.get("address") ?? ""),
                paymentMethod: String(fd.get("paymentMethod") ?? "cod"),
              });
              if (!res.ok) {
                setError(res.error);
                return;
              }
              toast(t("Đã chuyển RFQ thành đơn hàng."));
              router.push(`/profile/orders/${res.data!.orderId}`);
            });
          }}
        >
          <h2 className="text-lg font-semibold">{t("Chốt đơn từ báo giá này")}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input name="fullName" required placeholder={t("Họ tên")} aria-label={t("Họ tên")} />
            <Input name="phone" required placeholder={t("SĐT")} aria-label={t("SĐT")} />
            <Input name="address" placeholder={t("Địa chỉ giao hàng")} aria-label={t("Địa chỉ giao hàng")} className="sm:col-span-2" />
            <Select name="paymentMethod" defaultValue="cod" aria-label={t("Thanh toán")}>
              <option value="cod">COD</option>
              {payosEnabled && <option value="payos">PayOS</option>}
            </Select>
          </div>
          <button type="submit" className="ac-btn" disabled={pending}>
            {t("Tạo đơn hàng")}
          </button>
        </form>
      )}
    </div>
  );
}
