"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Heart, MessageSquare, FileSpreadsheet } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { useToast } from "@/components/ui/toast";
import { Modal } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, Select, Textarea } from "@/components/ui/form";
import { toggleFavoriteSupplier } from "@/modules/organizations/actions";
import { createRfq } from "@/modules/rfq/actions";
import { startConversation } from "@/modules/messaging/actions";

export function FavoriteSupplierButton({
  farmerId,
  organizationId,
  initialFavorited,
}: {
  farmerId?: string;
  organizationId?: string;
  initialFavorited: boolean;
}) {
  const { t } = useI18n();
  const toast = useToast();
  const [favorited, setFavorited] = useState(initialFavorited);
  const [pending, start] = useTransition();

  return (
    <button
      type="button"
      className="ac-btn quiet"
      disabled={pending}
      aria-pressed={favorited}
      onClick={() =>
        start(async () => {
          const res = await toggleFavoriteSupplier({ farmerId, organizationId });
          if (!res.ok) {
            toast(res.error);
            return;
          }
          setFavorited(res.data!.favorited);
          toast(res.data!.favorited ? t("Đã lưu nhà cung cấp yêu thích.") : t("Đã bỏ yêu thích."));
        })
      }
    >
      <Heart className={favorited ? "fill-current text-destructive" : ""} aria-hidden />
      {favorited ? t("Đã yêu thích") : t("Yêu thích")}
    </button>
  );
}

export function ListingB2BButtons({
  listingId,
  sellerId,
  defaultPrice,
  defaultQty,
}: {
  listingId: string;
  sellerId: string;
  defaultPrice: number;
  defaultQty: number;
}) {
  const { t } = useI18n();
  const toast = useToast();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" className="ac-btn quiet" onClick={() => { setError(""); setOpen(true); }}>
        <FileSpreadsheet aria-hidden />
        {t("Yêu cầu báo giá")}
      </button>
      <button
        type="button"
        className="ac-btn quiet"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await startConversation({ sellerId, listingId });
            if (!res.ok) {
              toast(res.error);
              return;
            }
            router.push(`/messages/${res.data!.id}`);
          })
        }
      >
        <MessageSquare aria-hidden />
        {t("Nhắn tin người bán")}
      </button>
      {open && (
        <Modal title={t("Yêu cầu báo giá (RFQ)")} onClose={() => { if (!pending) setOpen(false); }}>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              setError("");
              const fd = new FormData(e.currentTarget);
              start(async () => {
                const res = await createRfq({
                  listingId,
                  qty: fd.get("qty"),
                  targetPrice: fd.get("targetPrice"),
                  deliveryMethod: String(fd.get("deliveryMethod") ?? "ship"),
                  note: String(fd.get("note") ?? ""),
                });
                if (!res.ok) {
                  setError(res.error);
                  return;
                }
                setOpen(false);
                toast(t("Đã gửi RFQ."));
                router.push(`/rfq/${res.data!.id}`);
              });
            }}
          >
            <div className="space-y-1">
              <Label htmlFor="rfq-qty">{t("Số lượng")}</Label>
              <Input id="rfq-qty" name="qty" type="number" min={1} defaultValue={defaultQty} required />
            </div>
            <div className="space-y-1">
              <Label htmlFor="rfq-price">{t("Giá mục tiêu")}</Label>
              <Input id="rfq-price" name="targetPrice" type="number" min={1} defaultValue={defaultPrice} required />
            </div>
            <div className="space-y-1">
              <Label htmlFor="rfq-delivery">{t("Giao nhận")}</Label>
              <Select id="rfq-delivery" name="deliveryMethod" defaultValue="ship">
                <option value="ship">{t("Giao hàng")}</option>
                <option value="pickup">{t("Nhận tại chỗ")}</option>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="rfq-note">{t("Ghi chú")}</Label>
              <Textarea id="rfq-note" name="note" maxLength={2000} />
            </div>
            {error && <Alert kind="error">{error}</Alert>}
            <button type="submit" className="ac-btn w-full" disabled={pending}>
              {pending ? t("Đang gửi…") : t("Gửi RFQ")}
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}
