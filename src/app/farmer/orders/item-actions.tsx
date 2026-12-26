"use client";
import {useI18n} from "@/lib/i18n/client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setItemStatus } from "./actions";
import { Button } from "@/components/ui/button";
import { farmerCanCancel, nextFarmerStatus } from "@/lib/order-status";
import type { OrderStatus } from "@/lib/types";

export function ItemActions({ itemId, status, blockedByPayment }: { itemId: string; status: OrderStatus; blockedByPayment: boolean }) {
  const {label,t:tr}=useI18n();

  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const next = nextFarmerStatus(status);

  function go(to: string, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    start(async () => {
      setError(null);
      const r = await setItemStatus({ itemId, status: to });
      if (!r.ok) setError(r.error);
      else router.refresh();
    });
  }

  if (!next && !farmerCanCancel(status)) return null;
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap gap-2">
        {next && (
          <Button size="sm" disabled={pending || (blockedByPayment)} onClick={() => go(next.to)}>
            {label(String(next.label ?? ""))}
          </Button>
        )}
        {farmerCanCancel(status) && (
          <Button size="sm" variant="destructive" disabled={pending} onClick={() => go("cancelled", status === "shipping" ? tr("Hủy giao hàng? Chỉ nhập kho khi nhận lại hàng.") : tr("Hủy sản phẩm này và hoàn tồn kho?"))}>
            {tr("Hủy")}
          </Button>
        )}
      </div>
      {blockedByPayment && <p className="text-xs text-amber-700">{tr("Chờ thanh toán hoặc đối soát trước khi tiếp tục.")}</p>}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
