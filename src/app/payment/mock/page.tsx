import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { enabledOnlineMethod } from "@/lib/payments";
import { formatVND, shortId } from "@/lib/format";
import { AuthShell } from "@/components/auth-shell";
import { MockPayButtons } from "./mock-pay-buttons";

export const metadata: Metadata = { title: "Thanh toán thử nghiệm", robots: { index: false } };

export default async function MockPaymentPage({ searchParams: searchParamsPromise }: { searchParams: Promise<{ order?: string }> }) {
  const searchParams = await searchParamsPromise;
  if (enabledOnlineMethod() !== "mock") notFound();
  const id = searchParams.order ?? "";
  const session = await requireSession(undefined, `/payment/mock?order=${id}`);
  const supabase = await createClient();
  const { data: order } = await supabase
    .from("orders")
    .select("id, total_amount, payment_status, buyer_id")
    .eq("id", id)
    .maybeSingle();
  if (!order || order.buyer_id !== session.user.id) notFound();

  return (
    <AuthShell title="Cổng thanh toán thử nghiệm" description="Chỉ dùng cho môi trường dev / sandbox">
      <p className="text-center text-sm">
        Đơn <b>#{shortId(order.id as string)}</b> – số tiền <b>{formatVND(Number(order.total_amount))}</b>
      </p>
      <MockPayButtons orderId={order.id as string} alreadyPaid={order.payment_status === "paid"} />
    </AuthShell>
  );
}
