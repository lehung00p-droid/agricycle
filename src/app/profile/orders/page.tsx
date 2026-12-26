import {i18n} from "@/lib/i18n/server";

import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { shortId } from "@/lib/format";
import { StatusBadge } from "@/components/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState, Alert } from "@/components/ui/form";

export async function generateMetadata(){
  const {t:tr}=await i18n();
return { title: tr("Đơn hàng của tôi") };}

export default async function MyOrdersPage({ searchParams: searchParamsPromise }: { searchParams: Promise<{ new?: string; page?: string }> }) {
  const {t:tr,formatDateTime,formatVND}=await i18n();

  const searchParams = await searchParamsPromise;
  const session = await requireSession(undefined, "/profile/orders");
  const supabase = await createClient();
  const page = Math.max(1, Number(searchParams.page) || 1);
  const size = 10;
  const { data, count } = await supabase
    .from("orders")
    .select("id, status, total_amount, created_at, order_items(id, title, quantity, unit)", { count: "exact" })
    .eq("buyer_id", session.user.id)
    .order("created_at", { ascending: false })
    .range((page - 1) * size, page * size - 1);
  const orders = data ?? [];
  const pages = Math.max(1, Math.ceil((count ?? 0) / size));

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-2xl font-bold">{tr("Đơn hàng của tôi")}</h1>
      {searchParams.new && <Alert kind="success">{tr("Đặt hàng thành công! Người bán sẽ sớm xác nhận đơn của bạn.")}</Alert>}
      {orders.length === 0 ? (
        <EmptyState title={tr("Bạn chưa có đơn hàng nào")} action={<Link href="/browse" className={buttonVariants()}>{tr("Đi chợ")}</Link>} />
      ) : (
        <ul className="space-y-3">
          {orders.map((o) => {
            const items = (o.order_items ?? []) as { id: string; title: string; quantity: number; unit: string | null }[];
            return (
              <li key={o.id as string}>
                <Link href={`/profile/orders/${o.id}`} className="block rounded-xl border p-4 hover:bg-muted/40">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">{tr("Đơn #")}{shortId(o.id as string)}</span>
                    <StatusBadge status={o.status as string} />
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {formatDateTime(o.created_at as string)} · {items.length} {tr("sản phẩm")}
                  </p>
                  <p className="mt-1 truncate text-sm">{items.map((i) => `${i.title} ×${i.quantity}`).join(", ")}</p>
                  <p className="mt-1 font-bold text-primary">{formatVND(Number(o.total_amount))}</p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {pages > 1 && (
        <nav className="flex justify-center gap-3" aria-label={tr("Phân trang")}>
          {page > 1 && <Link className={buttonVariants({ variant: "outline" })} href={`/profile/orders?page=${page - 1}`}>{tr("← Trước")}</Link>}
          <span className="self-center text-sm text-muted-foreground">{tr("Trang")} {page}/{pages}</span>
          {page < pages && <Link className={buttonVariants({ variant: "outline" })} href={`/profile/orders?page=${page + 1}`}>{tr("Sau →")}</Link>}
        </nav>
      )}
    </div>
  );
}
