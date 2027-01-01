"use client";
import {useI18n} from "@/lib/i18n/client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { replacementLink, cancelOrder, confirmReceived, getReorderItems, submitReview, confirmDeliveryReceipt, openOrderDispute, addDisputeMessage } from "../actions";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/form";
import { useCartStore } from "@/lib/cart-store";
import { Button } from "@/components/ui/button";
import { Alert, Textarea } from "@/components/ui/form";

export function OrderActions({ orderId, canCancel }: { orderId: string; canCancel: boolean }) {
  const {t:tr,label}=useI18n();

  const router = useRouter();
  const addItem = useCartStore((s) => s.addItem);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {canCancel && (
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() => {
              if (!window.confirm(tr("Hủy các sản phẩm đang chờ xác nhận trong đơn này?"))) return;
              start(async () => {
                const res = await cancelOrder(orderId);
                setMsg(res.ok ? { kind: "success", text: tr("Đã hủy các sản phẩm đang chờ xác nhận.") } : { kind: "error", text: res.error });
                if (res.ok) router.refresh();
              });
            }}
          >
            {tr("Hủy các mục chờ xác nhận")}
          </Button>
        )}
        <Button
          variant="outline"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const res = await getReorderItems(orderId);
              if (!res.ok || !res.data) {
                setMsg({ kind: "error", text: res.ok ? tr("Không thể mua lại.") : res.error });
                return;
              }
              res.data.lines.forEach((l) =>
                addItem(
                  { listingId: l.listingId, farmerId: l.farmerId, title: l.title, price: l.price, unit: l.unit, imageUrl: l.imageUrl, stock: l.stock },
                  l.quantity
                )
              );
              if (res.data.lines.length === 0) setMsg({ kind: "error", text: tr("Các sản phẩm trong đơn này hiện không còn bán.") });
              else {
                setMsg({
                  kind: "success",
                  text: `${tr("Đã thêm")} ${res.data.lines.length} ${tr("sản phẩm vào giỏ")}${res.data.skipped ? ` (${tr("bỏ qua")} ${res.data.skipped} ${tr("sản phẩm không còn bán")})` : ""}.`,
                });
                router.push("/cart");
              }
            })
          }
        >
          {tr("Mua lại")}
        </Button>
      </div>
      {msg && <Alert kind={msg.kind}>{label(String(msg.text ?? ""))}</Alert>}
    </div>
  );
}

export function ConfirmReceivedButton({ itemId, orderId }: { itemId: string; orderId: string }) {
  const {t:tr}=useI18n();

  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <Button
        size="sm"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await confirmReceived(itemId, orderId);
            if (!res.ok) setError(res.error);
            else router.refresh();
          })
        }
      >
        {tr("Đã nhận hàng")}
      </Button>
      {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
    </div>
  );
}

export function ReviewForm({ itemId, orderId }: { itemId: string; orderId: string }) {
  const {t:tr}=useI18n();

  const router = useRouter();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      className="space-y-2 rounded-lg bg-muted/50 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          setError(null);
          const res = await submitReview({ orderItemId: itemId, rating, comment }, orderId);
          if (!res.ok) setError(res.error);
          else router.refresh();
        });
      }}
    >
      <fieldset className="flex items-center gap-1">
        <legend className="sr-only">{tr("Số sao")}</legend>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => setRating(n)}
            aria-label={`${n} sao`}
            aria-pressed={rating === n}
            className={n <= rating ? "text-2xl text-amber-500" : "text-2xl text-gray-300"}
          >
            ★
          </button>
        ))}
      </fieldset>
      <Textarea aria-label={tr("Nhận xét")} value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000} placeholder={tr("Nhận xét của bạn (tùy chọn)")} className="min-h-16" />
      {error && <Alert kind="error">{error}</Alert>}
      <Button type="submit" size="sm" disabled={pending}>{tr("Gửi đánh giá")}</Button>
    </form>
  );
}

export function ReplacementLink({orderId}:{orderId:string}) {
  const {t:tr}=useI18n();

  const [pending,start]=useTransition();
  const [message,setMessage]=useState("");
  return <div>
    <Button disabled={pending} type="button" onClick={()=>start(async()=>{
      const result=await replacementLink(orderId);
      if (result.ok && result.data) window.location.assign(result.data.url);
      else if (!result.ok) setMessage(result.error);
    })}>{tr("Lấy liên kết theo tổng mới")}</Button>
    {message && <p role="alert">{message}</p>}
  </div>;
}

export function ReceiptConfirmPanel({
  itemId,
  orderId,
  deliveredQty,
}: {
  itemId: string;
  orderId: string;
  deliveredQty: number;
}) {
  const { t: tr } = useI18n();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [action, setAction] = useState<"accept" | "partial_accept" | "reject" | "request_revision">("accept");
  const [acceptedQty, setAcceptedQty] = useState(String(deliveredQty));
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<{ kind: "error" | "success"; text: string } | null>(null);

  return (
    <details className="rounded-lg border p-3 text-sm">
      <summary className="cursor-pointer font-medium">{tr("Xác nhận phiếu cân giao nhận")}</summary>
      <form
        className="mt-3 space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            setMsg(null);
            const qty = action === "accept" ? deliveredQty : action === "reject" ? 0 : Number(acceptedQty);
            const res = await confirmDeliveryReceipt({ itemId, orderId, acceptedQty: qty, action, reason });
            if (!res.ok) setMsg({ kind: "error", text: res.error });
            else {
              setMsg({ kind: "success", text: tr("Đã cập nhật xác nhận giao nhận.") });
              router.refresh();
            }
          });
        }}
      >
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor={`rec-act-${itemId}`}>{tr("Quyết định")}</Label>
            <Select id={`rec-act-${itemId}`} value={action} onChange={(e) => setAction(e.target.value as typeof action)}>
              <option value="accept">{tr("Nhận đủ số đã giao")}</option>
              <option value="partial_accept">{tr("Nhận một phần")}</option>
              <option value="reject">{tr("Từ chối toàn bộ")}</option>
              <option value="request_revision">{tr("Yêu cầu sửa phiếu cân")}</option>
            </Select>
          </div>
          {action === "partial_accept" && (
            <div className="space-y-1">
              <Label htmlFor={`rec-qty-${itemId}`}>{tr("Số lượng chấp nhận")}</Label>
              <Input id={`rec-qty-${itemId}`} type="number" min={1} max={deliveredQty} value={acceptedQty} onChange={(e) => setAcceptedQty(e.target.value)} required />
            </div>
          )}
        </div>
        <Textarea aria-label={tr("Lý do / ghi chú")} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} placeholder={tr("Lý do từ chối hoặc yêu cầu điều chỉnh (tùy chọn)")} className="min-h-14" />
        {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
        <Button type="submit" size="sm" disabled={pending}>{tr("Xác nhận")}</Button>
      </form>
    </details>
  );
}

export function DisputePanel({
  itemId,
  orderId,
  disputeId,
}: {
  itemId: string;
  orderId: string;
  disputeId?: string | null;
}) {
  const { t: tr } = useI18n();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [reasonCode, setReasonCode] = useState<"short_delivery" | "quality_mismatch" | "damaged" | "non_delivery" | "payment_discrepancy" | "other">("short_delivery");
  const [desc, setDesc] = useState("");
  const [evidenceRef, setEvidenceRef] = useState("");
  const [reply, setReply] = useState("");
  const [msg, setMsg] = useState<{ kind: "error" | "success"; text: string } | null>(null);

  if (disputeId) {
    return (
      <form
        className="space-y-2 pt-2"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            setMsg(null);
            const res = await addDisputeMessage({ disputeId, orderId, body: reply });
            if (!res.ok) setMsg({ kind: "error", text: res.error });
            else {
              setReply("");
              setMsg({ kind: "success", text: tr("Đã gửi phản hồi khiếu nại.") });
              router.refresh();
            }
          });
        }}
      >
        <Textarea aria-label={tr("Phản hồi khiếu nại")} value={reply} onChange={(e) => setReply(e.target.value)} maxLength={2000} placeholder={tr("Bổ sung thông tin hoặc bằng chứng…")} className="min-h-14" />
        {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
        <Button type="submit" size="sm" variant="outline" disabled={pending || !reply.trim()}>{tr("Gửi phản hồi")}</Button>
      </form>
    );
  }

  return (
    <details className="rounded-lg border p-3 text-sm">
      <summary className="cursor-pointer text-muted-foreground hover:text-foreground">{tr("Mở khiếu nại")}</summary>
      <form
        className="mt-3 space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            setMsg(null);
            const res = await openOrderDispute({ orderItemId: itemId, orderId, reasonCode, description: desc, evidenceRef });
            if (!res.ok) setMsg({ kind: "error", text: res.error });
            else {
              setDesc("");
              setEvidenceRef("");
              setMsg({ kind: "success", text: tr("Đã mở hồ sơ khiếu nại (SLA 72 giờ).") });
              router.refresh();
            }
          });
        }}
      >
        <Select aria-label={tr("Lý do khiếu nại")} value={reasonCode} onChange={(e) => setReasonCode(e.target.value as typeof reasonCode)}>
          <option value="short_delivery">{tr("Giao thiếu số lượng")}</option>
          <option value="quality_mismatch">{tr("Chất lượng không đúng mô tả")}</option>
          <option value="damaged">{tr("Hàng hư hỏng khi vận chuyển")}</option>
          <option value="non_delivery">{tr("Chưa nhận được hàng")}</option>
          <option value="payment_discrepancy">{tr("Lệch số tiền thanh toán")}</option>
          <option value="other">{tr("Lý do khác")}</option>
        </Select>
        <Textarea aria-label={tr("Mô tả chi tiết")} value={desc} onChange={(e) => setDesc(e.target.value)} minLength={10} maxLength={2000} placeholder={tr("Mô tả rõ vấn đề (ít nhất 10 ký tự)")} className="min-h-16" required />
        <Input aria-label={tr("Mã tham chiếu bằng chứng")} value={evidenceRef} onChange={(e) => setEvidenceRef(e.target.value)} maxLength={200} placeholder={tr("Mã tham chiếu biên nhận / ảnh (tùy chọn)")} />
        {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
        <Button type="submit" size="sm" variant="destructive" disabled={pending}>{tr("Gửi khiếu nại")}</Button>
      </form>
    </details>
  );
}
