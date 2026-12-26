"use client";
import {useI18n} from "@/lib/i18n/client";

import { useState, useTransition } from "react";
import { Flag } from "lucide-react";
import { reportListing } from "@/app/actions/report";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert, Select, Textarea } from "@/components/ui/form";

const REASONS = ["Lừa đảo / hàng giả", "Nội dung không phù hợp", "Sai thông tin sản phẩm", "Khác"];

export function ReportButton({ listingId }: { listingId: string }) {
  const {t:tr,label}=useI18n();

  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState(REASONS[0]);
  const [other, setOther] = useState("");
  const [details, setDetails] = useState("");
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [pending, start] = useTransition();

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
        <Flag className="size-3" aria-hidden /> {tr("Báo cáo vi phạm")}
      </button>
    );
  }

  return (
    <form
      className="space-y-2 rounded-lg border p-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await reportListing({ listingId, reason: reason === "Khác" ? other || "Khác" : reason, details });
          setMsg(res.ok ? { kind: "success", text: tr("Cảm ơn bạn, chúng tôi sẽ xem xét báo cáo.") } : { kind: "error", text: res.error });
          if (res.ok) setOpen(false);
        });
      }}
    >
      <Select aria-label={tr("Lý do")} value={reason} onChange={(e) => setReason(e.target.value)}>
        {REASONS.map((r) => (
          <option key={r}>{label(String(r ?? ""))}</option>
        ))}
      </Select>
      {reason === "Khác" && <Input aria-label={tr("Lý do khác")} value={other} onChange={(e) => setOther(e.target.value)} placeholder={tr("Nêu lý do")} maxLength={100} />}
      <Textarea aria-label={tr("Chi tiết")} value={details} onChange={(e) => setDetails(e.target.value)} placeholder={tr("Mô tả thêm (tùy chọn)")} maxLength={2000} />
      {msg && <Alert kind={msg.kind}>{label(String(msg.text ?? ""))}</Alert>}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={pending}>{tr("Gửi báo cáo")}</Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>{tr("Hủy")}</Button>
      </div>
    </form>
  );
}
