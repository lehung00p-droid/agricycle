import {i18n} from "@/lib/i18n/server";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

import { ListingBlockButton } from "../admin-controls";

export async function generateMetadata(){
  const {t:tr}=await i18n();
return { title: tr("Tin đăng") };}

export default async function AdminListings() {
  const {t:tr,formatVND,label}=await i18n();

  const supabase = await createClient();
  const { data } = await supabase
    .from("listings")
    .select("id, title, price, unit, stock, status, created_at")
    .in("status", ["active", "blocked", "hidden"])
    .order("created_at", { ascending: false })
    .limit(100);
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-bold">{tr("Tin đăng")}</h1>
      <ul className="divide-y rounded-xl border">
        {(data ?? []).map((l) => (
          <li key={l.id as string} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
            <div>
              <Link href={`/browse/${l.id}`} className="font-medium hover:underline">{l.title as string}</Link>
              <p className="text-xs text-muted-foreground">{formatVND(Number(l.price))}/{label(String(l.unit as string ?? ""))} {tr("· còn")} {l.stock as number} · {l.status as string}</p>
            </div>
            <ListingBlockButton listingId={l.id as string} blocked={l.status === "blocked"} />
          </li>
        ))}
      </ul>
    </div>
  );
}
