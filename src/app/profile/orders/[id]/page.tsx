import {i18n} from "@/lib/i18n/server";

import Link from "next/link";
import { notFound } from "next/navigation";
import { Leaf } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getProfilesByIds } from "@/lib/queries";
import { shortId } from "@/lib/format";
import { PAYMENT_LABEL, PAYMENT_STATUS_LABEL, STATUS_LABEL, TIMELINE } from "@/lib/order-status";
import { StatusBadge } from "@/components/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/form";
import { buttonVariants } from "@/components/ui/button";
import { ReplacementLink, ConfirmReceivedButton, OrderActions, ReviewForm } from "./order-actions";
import type { OrderStatus } from "@/lib/types";

export async function generateMetadata(){
  const {t:tr}=await i18n();
return { title: tr("Chi tiết đơn hàng") };}

export default async function OrderDetailPage({ params: paramsPromise, searchParams: searchParamsPromise }: { params: Promise<{ id: string }>; searchParams: Promise<{ placed?: string }> }) {
  const {t:tr,formatDateTime,formatVND,formatKg,label}=await i18n();

  const params = await paramsPromise;
  const searchParams = await searchParamsPromise;
  const session = await requireSession(undefined, `/profile/orders/${params.id}`);
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) notFound();
  const supabase = await createClient();
  const { data: order } = await supabase
    .from("orders")
    .select("id, status, subtotal, shipping_fee, total_amount, captured_amount, refunded_amount, obligation_version, reconciliation_hold, expires_at, full_name, phone, address, note, payment_method, payment_status, delivery_method, created_at, buyer_id")
    .eq("id", params.id)
    .maybeSingle();
  if (!order || order.buyer_id !== session.user.id) notFound();

  const { data: itemRows } = await supabase
    .from("order_items")
    .select("id, title, price, quantity, unit, status, co2e_kg, carbon_counted, farmer_id, listing_id")
    .eq("order_id", order.id)
    .order("created_at");
  const items = itemRows ?? [];
  const itemIds = items.map((i) => i.id as string);

  const [{ data: history }, { data: reviews }, farmers] = await Promise.all([
    itemIds.length
      ? supabase.from("order_status_history").select("order_item_id, to_status, created_at").in("order_item_id", itemIds).order("created_at")
      : Promise.resolve({ data: [] as { order_item_id: string; to_status: string; created_at: string }[] }),
    itemIds.length ? supabase.from("reviews").select("order_item_id, rating, comment").in("order_item_id", itemIds) : Promise.resolve({ data: [] as { order_item_id: string; rating: number; comment: string | null }[] }),
    getProfilesByIds(items.map((i) => i.farmer_id as string)),
  ]);
  const reviewed = new Map((reviews ?? []).map((r) => [r.order_item_id as string, r]));
  const canCancel = items.some((i) => i.status === "pending");
  const co2Total = items.filter((i) => i.status === "completed" && i.carbon_counted).reduce((s, i) => s + Number(i.co2e_kg), 0);
  const needsPayment = order.payment_method !== "cod" && order.payment_status === "unpaid" && order.status !== "cancelled";

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {searchParams.placed && <Alert kind="success">{tr("Đặt hàng thành công!")}</Alert>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{tr("Đơn #")}{shortId(order.id as string)}</h1>
        <StatusBadge status={order.status as string} />
      </div>
      <p className="text-sm text-muted-foreground">{tr("Đặt lúc")} {formatDateTime(order.created_at as string)}</p>

      {needsPayment && !order.reconciliation_hold && order.payment_method === "payos" && (
        <Alert kind="warning">
          {tr("Chưa ghi nhận thanh toán. Nếu đã chuyển khoản, vui lòng chờ đối soát và không chuyển lại.")}
          {order.expires_at && <> {tr("Giữ hàng đến")} {formatDateTime(order.expires_at as string)}.</>}
        </Alert>
      )}
      {needsPayment && !order.reconciliation_hold && order.payment_method === "payos" && Number(order.obligation_version)>1 &&
        <ReplacementLink orderId={order.id as string} />}
      {order.reconciliation_hold && (
        <Alert kind="warning">
          {tr("Đơn đang được đối soát. Vui lòng không chuyển thêm tiền.")}
          {Number(order.captured_amount) - Number(order.refunded_amount) > Number(order.total_amount) &&
            <> {tr("Khoản chênh lệch")} {formatVND(Number(order.captured_amount) - Number(order.refunded_amount) - Number(order.total_amount))} {tr("chưa được xác nhận hoàn.")}</>}
        </Alert>
      )}
      {needsPayment && order.payment_method === "mock" && (
        <Alert kind="warning">
          {tr("Đơn chưa thanh toán.")} <Link className="font-medium underline" href={`/payment/mock?order=${order.id}`}>{tr("Thanh toán ngay")}</Link>
        </Alert>
      )}

      {co2Total > 0 && (
        <Alert kind="success">
          <span className="inline-flex items-center gap-1"><Leaf className="size-4" aria-hidden /> {tr("Ước tính giảm phát thải từ đơn này:")} <strong>{formatKg(co2Total, 2)} kg CO₂e</strong></span>
        </Alert>
      )}

      <Card>
        <CardHeader><CardTitle className="text-base">{tr("Sản phẩm")}</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          {items.map((it) => {
            const st = it.status as OrderStatus;
            const hist = (history ?? []).filter((h) => h.order_item_id === it.id);
            const done = new Set(hist.map((h) => h.to_status as string));
            const review = reviewed.get(it.id as string);
            return (
              <div key={it.id as string} className="space-y-2 border-b pb-4 last:border-0 last:pb-0">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">{it.title as string} × {it.quantity as number} {label(String(it.unit as string ?? ""))}</p>
                    <p className="text-sm text-muted-foreground">
                      {tr("Người bán:")} {farmers.get(it.farmer_id as string)?.full_name ?? tr("Nông dân")} · {formatVND(Number(it.price))} / {label(String(it.unit as string ?? ""))}
                    </p>
                  </div>
                  <div className="text-right">
                    <StatusBadge status={st} />
                    <p className="mt-1 font-medium">{formatVND(Number(it.price) * Number(it.quantity))}</p>
                  </div>
                </div>

                {st !== "cancelled" ? (
                  <ol className="flex flex-wrap gap-x-4 gap-y-1 text-xs" aria-label={tr("Tiến trình")}>
                    {TIMELINE.map((s) => (
                      <li key={s} className={done.has(s) ? "font-medium text-primary" : "text-muted-foreground"}>
                        {done.has(s) ? "●" : "○"} {label(String(STATUS_LABEL[s] ?? ""))}
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="text-xs text-destructive">{tr("Sản phẩm này đã bị hủy.")}</p>
                )}

                {st === "completed" && Number(it.co2e_kg) > 0 && (
                  <p className="text-xs text-green-700">
                    {it.carbon_counted ? `${tr("Ước tính giảm phát thải")}: ${formatKg(Number(it.co2e_kg), 2)} kg CO₂e` : tr("Đơn này không được tính điểm carbon (giới hạn chống gian lận).")}
                  </p>
                )}

                {st === "shipping" && !order.reconciliation_hold && <ConfirmReceivedButton itemId={it.id as string} orderId={order.id as string} />}
                {st === "completed" &&
                  (review ? (
                    <p className="text-sm">
                      {tr("Bạn đã đánh giá:")} <span className="text-amber-500">{"★".repeat(review.rating as number)}</span>
                      {review.comment ? ` – ${review.comment}` : ""}
                    </p>
                  ) : (
                    <ReviewForm itemId={it.id as string} orderId={order.id as string} />
                  ))}
              </div>
            );
          })}
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-base">{tr("Nhận hàng")}</CardTitle></CardHeader>
          <CardContent className="space-y-1 text-sm">
            <p className="font-medium">{order.full_name as string} · {order.phone as string}</p>
            <p>{order.delivery_method === "pickup" ? tr("Nhận tại chỗ") : (order.address as string)}</p>
            {order.note && <p className="italic text-muted-foreground">{tr("Ghi chú:")} {order.note as string}</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base">{tr("Thanh toán")}</CardTitle></CardHeader>
          <CardContent className="space-y-1 text-sm">
            <p>{PAYMENT_LABEL[order.payment_method as string] ?? order.payment_method}</p>
            <p className="text-muted-foreground">{label(String(PAYMENT_STATUS_LABEL[order.payment_status as string] ?? ""))}</p>
            <div className="flex justify-between pt-2"><span>{tr("Tạm tính")}</span><span>{formatVND(Number(order.subtotal))}</span></div>
            <div className="flex justify-between"><span>{tr("Vận chuyển")}</span><span>{Number(order.shipping_fee) === 0 ? tr("Miễn phí") : formatVND(Number(order.shipping_fee))}</span></div>
            <div className="flex justify-between border-t pt-2 text-base font-bold"><span>{tr("Tổng")}</span><span className="text-primary">{formatVND(Number(order.total_amount))}</span></div>
          </CardContent>
        </Card>
      </div>

      <OrderActions orderId={order.id as string} canCancel={canCancel} />
      <Link href="/profile/orders" className={buttonVariants({ variant: "ghost" })}>{tr("← Tất cả đơn hàng")}</Link>
    </div>
  );
}
