"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useI18n } from "@/lib/i18n/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, Textarea } from "@/components/ui/form";
import { adminAdjustCodSettlement, adminResolveOrderDispute } from "./actions";

export function CodAdjustControl({ settlementId, currentStatus, currentRefunded }: { settlementId: string; currentStatus: string; currentRefunded: number }) {
  const { t } = useI18n();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [status, setStatus] = useState<"settled" | "adjusted" | "discrepancy">(
    currentStatus === "settled" || currentStatus === "adjusted" || currentStatus === "discrepancy" ? currentStatus : "settled"
  );
  const [refunded, setRefunded] = useState(String(currentRefunded));
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string | null>(null);

  return (
    <details className="text-xs">
      <summary className="cursor-pointer font-medium text-primary">{t("Điều chỉnh")}</summary>
      <form
        className="mt-2 space-y-2 rounded-lg border bg-background p-2"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            setErr(null);
            const res = await adminAdjustCodSettlement({
              settlementId,
              refundedAmount: Number(refunded),
              status,
              note,
            });
            if (res !== "ok") setErr(t("Vui lòng kiểm tra lại số tiền và ghi chú."));
            else {
              setNote("");
              router.refresh();
            }
          });
        }}
      >
        <Select aria-label={t("Trạng thái COD")} value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
          <option value="settled">{t("Đã tất toán")}</option>
          <option value="adjusted">{t("Đã điều chỉnh")}</option>
          <option value="discrepancy">{t("Đang lệch tiền")}</option>
        </Select>
        <Input type="number" min={0} step={1000} aria-label={t("Đã hoàn (VND)")} value={refunded} onChange={(e) => setRefunded(e.target.value)} />
        <Input aria-label={t("Ghi chú đối soát")} placeholder={t("Lý do điều chỉnh…")} value={note} onChange={(e) => setNote(e.target.value)} required minLength={3} maxLength={1000} />
        {err && <p className="text-destructive">{err}</p>}
        <Button type="submit" size="sm" disabled={pending}>{t("Lưu")}</Button>
      </form>
    </details>
  );
}

export function DisputeResolveControl({ disputeId, currentStatus }: { disputeId: string; currentStatus: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [status, setStatus] = useState<"under_review" | "awaiting_info" | "resolved_buyer" | "resolved_seller" | "resolved_split" | "rejected">(
    currentStatus === "under_review" || currentStatus === "awaiting_info" || currentStatus === "resolved_buyer" || currentStatus === "resolved_seller" || currentStatus === "resolved_split" || currentStatus === "rejected"
      ? currentStatus
      : "under_review"
  );
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string | null>(null);

  return (
    <details className="text-xs">
      <summary className="cursor-pointer font-medium text-primary">{t("Xử lý")}</summary>
      <form
        className="mt-2 space-y-2 rounded-lg border bg-background p-2"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            setErr(null);
            const res = await adminResolveOrderDispute({ disputeId, status, note });
            if (res !== "ok") setErr(t("Vui lòng nhập quyết định (tối thiểu 5 ký tự)."));
            else {
              setNote("");
              router.refresh();
            }
          });
        }}
      >
        <Select aria-label={t("Kết luận khiếu nại")} value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
          <option value="under_review">{t("Đang xem xét")}</option>
          <option value="awaiting_info">{t("Chờ bổ sung")}</option>
          <option value="resolved_buyer">{t("Chấp nhận cho người mua")}</option>
          <option value="resolved_seller">{t("Giữ nguyên cho người bán")}</option>
          <option value="resolved_split">{t("Hòa giải / chia sẻ")}</option>
          <option value="rejected">{t("Từ chối khiếu nại")}</option>
        </Select>
        <Textarea aria-label={t("Nội dung quyết định")} placeholder={t("Ghi rõ căn cứ xử lý…")} value={note} onChange={(e) => setNote(e.target.value)} required minLength={5} maxLength={2000} className="min-h-14" />
        {err && <p className="text-destructive">{err}</p>}
        <Button type="submit" size="sm" disabled={pending}>{t("Lưu quyết định")}</Button>
      </form>
    </details>
  );
}
