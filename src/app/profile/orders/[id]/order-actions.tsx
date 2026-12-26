"use client";
import {useI18n} from "@/lib/i18n/client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { replacementLink, cancelOrder, confirmReceived, getReorderItems, submitReview } from "../actions";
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
