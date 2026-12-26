import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { enabledOnlineMethod } from "@/lib/payments";
import { i18n } from "@/lib/i18n/server";
import { StateBadge } from "@/components/ui/data";
import type { RfqOffer, RfqRequest } from "@/modules/rfq/types";
import { RfqNegotiationControls } from "./rfq-actions";

export default async function RfqDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireSession(undefined, `/rfq/${id}`);
  const [{ t, formatVND, formatDateTime, unit }, supabase] = await Promise.all([i18n(), createClient()]);

  const { data: rfqRow } = await supabase
    .from("rfq_requests")
    .select("id, buyer_id, seller_id, listing_id, requested_qty, target_unit_price, delivery_method, note, status, accepted_offer_id, converted_order_id, expires_at, created_at, listings(title, unit, stock)")
    .eq("id", id)
    .maybeSingle();
  if (!rfqRow) notFound();
  const rfq = rfqRow as unknown as RfqRequest;

  const { data: offerRows } = await supabase
    .from("rfq_offers")
    .select("id, rfq_id, round_no, proposed_by, unit_price, quantity, shipping_fee, valid_until, note, created_at")
    .eq("rfq_id", rfq.id)
    .order("round_no", { ascending: false });
  const offers = (offerRows ?? []) as RfqOffer[];
  const latest = offers[0];
  const isBuyer = rfq.buyer_id === session.user.id;
  const isOpen = ["open", "quoted", "countered", "accepted"].includes(rfq.status);
  const canAccept = Boolean(latest && latest.proposed_by !== session.user.id && ["open", "quoted", "countered"].includes(rfq.status));
  const canConvert = Boolean(isBuyer && (rfq.status === "accepted" || (latest && latest.proposed_by !== session.user.id && ["quoted", "countered"].includes(rfq.status))));

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="split-row">
        <div>
          <p className="eyebrow">RFQ #{rfq.id.slice(0, 8).toUpperCase()}</p>
          <h1>{rfq.listings?.title ?? rfq.listing_id}</h1>
        </div>
        <StateBadge tone={rfq.status === "converted" || rfq.status === "accepted" ? "success" : "warning"}>{rfq.status}</StateBadge>
      </div>

      {rfq.converted_order_id && (
        <div className="surface split-row">
          <span>{t("Đã chuyển thành đơn hàng")}</span>
          <Link href={`/profile/orders/${rfq.converted_order_id}`} className="ac-btn">
            {t("Xem đơn hàng")}
          </Link>
        </div>
      )}

      <section className="surface space-y-3">
        <h2 className="text-lg font-semibold">{t("Lịch sử thương lượng")}</h2>
        <div className="space-y-2">
          {offers.map((o) => (
            <div key={o.id} className="review-entry">
              <b>#{o.round_no} · {o.proposed_by === session.user.id ? t("Bạn") : t("Đối tác")}</b>
              <span>{formatVND(Number(o.unit_price))} × {o.quantity} {unit(rfq.listings?.unit ?? "kg")}</span>
              <small>
                {t("Phí vận chuyển")}: {formatVND(Number(o.shipping_fee))} · {t("Hết hạn")} {formatDateTime(o.valid_until)}
                {o.note ? ` · ${o.note}` : ""}
              </small>
            </div>
          ))}
        </div>
      </section>

      {isOpen && latest && (
        <RfqNegotiationControls
          rfqId={rfq.id}
          defaultPrice={Number(latest.unit_price)}
          defaultQty={latest.quantity}
          isBuyer={isBuyer}
          canAccept={canAccept}
          canConvert={canConvert}
          payosEnabled={enabledOnlineMethod() === "payos"}
        />
      )}
    </div>
  );
}
