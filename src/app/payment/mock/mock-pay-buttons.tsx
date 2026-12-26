"use client";
import {useI18n} from "@/lib/i18n/client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { mockPay } from "./actions";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/form";

export function MockPayButtons({ orderId, alreadyPaid }: { orderId: string; alreadyPaid: boolean }) {
  const {t:tr}=useI18n();

  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const go = (outcome: "paid" | "failed") =>
    start(async () => {
      setError(null);
      const res = await mockPay(orderId, outcome);
      if (!res.ok) setError(res.error);
      else router.push(`/profile/orders/${orderId}?placed=1`);
    });

  return (
    <div className="space-y-2">
      {alreadyPaid && <Alert kind="success">{tr("Đơn này đã được thanh toán.")}</Alert>}
      {error && <Alert kind="error">{error}</Alert>}
      <Button className="w-full" size="lg" disabled={pending || alreadyPaid} onClick={() => go("paid")}>{tr("Thanh toán thành công")}</Button>
      <Button className="w-full" size="lg" variant="outline" disabled={pending} onClick={() => go("failed")}>{tr("Hủy thanh toán")}</Button>
    </div>
  );
}
