import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { formatVND } from "@/lib/format";
import { ListingBlockButton } from "../admin-controls";

export const metadata = { title: "Tin đăng" };

export default async function AdminListings() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("listings")
    .select("id, title, price, unit, stock, status, created_at")
    .in("status", ["active", "blocked", "hidden"])
    .order("created_at", { ascending: false })
    .limit(100);
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-bold">Tin đăng</h1>
      <ul className="divide-y rounded-xl border">
        {(data ?? []).map((l) => (
          <li key={l.id as string} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
            <div>
              <Link href={`/browse/${l.id}`} className="font-medium hover:underline">{l.title as string}</Link>
              <p className="text-xs text-muted-foreground">{formatVND(Number(l.price))}/{l.unit as string} · còn {l.stock as number} · {l.status as string}</p>
            </div>
            <ListingBlockButton listingId={l.id as string} blocked={l.status === "blocked"} />
          </li>
        ))}
      </ul>
    </div>
  );
}
