import {i18n} from "@/lib/i18n/server";

import Link from "next/link";
import Image from "next/image";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { publicImageUrl } from "@/lib/queries";

import { buttonVariants } from "@/components/ui/button";
import { Badge, EmptyState } from "@/components/ui/form";
import { ListingActions } from "@/components/listing-actions";

export async function generateMetadata(){
  const {t:tr}=await i18n();
return { title: tr("Tin đăng của tôi") };}

const STATUS: Record<string, { label: string; cls: string }> = {
  active: { label: "Đang bán", cls: "bg-green-100 text-green-800" },
  hidden: { label: "Tạm ẩn", cls: "bg-gray-100 text-gray-700" },
  blocked: { label: "Bị khóa bởi quản trị", cls: "bg-red-100 text-red-800" },
};

export default async function MyListingsPage() {
  const {t:tr,formatVND,label}=await i18n();

  const session = await requireSession(["farmer", "admin"], "/farmer/listings");
  const supabase = await createClient();
  const { data } = await supabase
    .from("listings")
    .select("id, title, price, unit, stock, status, image_url, created_at")
    .eq("farmer_id", session.user.id)
    .neq("status", "deleted")
    .order("created_at", { ascending: false });
  const items = data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{tr("Tin đăng của tôi")}</h1>
        <Link href="/farmer/create" className={buttonVariants()}>{tr("+ Đăng bán mới")}</Link>
      </div>
      {items.length === 0 ? (
        <EmptyState title={tr("Bạn chưa có tin đăng nào")} hint={tr("Đăng bán phụ phẩm đầu tiên của bạn.")} />
      ) : (
        <ul className="space-y-3">
          {items.map((l) => {
            const st = STATUS[l.status as string] ?? STATUS.hidden;
            const img = publicImageUrl(l.image_url as string | null);
            return (
              <li key={l.id as string} className="flex flex-col gap-3 rounded-xl border p-3 sm:flex-row sm:items-center">
                <div className="relative size-20 shrink-0 overflow-hidden rounded-lg bg-muted">
                  {img && <Image src={img} alt="" fill sizes="80px" className="object-cover" />}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <Link href={`/browse/${l.id}`} className="block truncate font-medium hover:underline">{l.title as string}</Link>
                  <p className="text-sm text-muted-foreground">
                    {formatVND(Number(l.price))} / {label(String(l.unit as string ?? ""))} {tr("· Tồn kho:")} {l.stock as number}
                    {(l.stock as number) <= 5 && <span className="ml-2 font-medium text-amber-700">{tr("Sắp hết")}</span>}
                  </p>
                  <Badge className={st.cls}>{label(String(st.label ?? ""))}</Badge>
                </div>
                {l.status !== "blocked" && <ListingActions id={l.id as string} status={l.status as string} />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
