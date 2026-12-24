import type { Metadata } from "next";
import Link from "next/link";
import { Leaf } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getLeaderboard } from "@/lib/queries";
import { formatKg, formatVND } from "@/lib/format";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = { title: "Tổng quan" };

/** Mốc đầu ngày/tuần/tháng theo giờ Việt Nam (UTC+7), trả về ISO UTC. */
function vnBoundaries(now = new Date()) {
  const vn = new Date(now.getTime() + 7 * 3600_000);
  const day = Date.UTC(vn.getUTCFullYear(), vn.getUTCMonth(), vn.getUTCDate());
  const dow = (vn.getUTCDay() + 6) % 7; // thứ Hai = 0
  const toIso = (ms: number) => new Date(ms - 7 * 3600_000).toISOString();
  return {
    today: toIso(day),
    week: toIso(day - dow * 86400_000),
    month: toIso(Date.UTC(vn.getUTCFullYear(), vn.getUTCMonth(), 1)),
  };
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card>
      <CardContent className="space-y-1 p-4">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-2xl font-bold">{value}</p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  );
}

async function myCarbon(uid: string, party: "buyer" | "seller") {
  const supabase = await createClient();
  const { data } = await supabase.from("carbon_ledger").select("co2e_kg").eq("user_id", uid).eq("party", party);
  return (data ?? []).reduce((s, r) => s + Number(r.co2e_kg), 0);
}

async function myRank(party: "buyer" | "seller") {
  const rows = await getLeaderboard("all", party, 100);
  return rows.find((r) => r.is_me)?.rnk ?? null;
}

export default async function DashboardPage() {
  const session = await requireSession(undefined, "/dashboard");
  const { role, full_name } = session.profile;
  const uid = session.user.id;
  const supabase = await createClient();
  const b = vnBoundaries();

  let body: React.ReactNode;

  if (role === "farmer") {
    const [{ data: done }, { count: pending }, { data: low }, carbon, rank] = await Promise.all([
      supabase.from("order_items").select("price, quantity, completed_at").eq("farmer_id", uid).eq("status", "completed").gte("completed_at", b.month),
      supabase.from("order_items").select("id", { count: "exact", head: true }).eq("farmer_id", uid).eq("status", "pending"),
      supabase.from("listings").select("id, title, stock, unit").eq("farmer_id", uid).eq("status", "active").lte("stock", 5).order("stock").limit(5),
      myCarbon(uid, "seller"),
      myRank("seller"),
    ]);
    const sum = (since: string) =>
      (done ?? []).filter((r) => (r.completed_at as string) >= since).reduce((s, r) => s + Number(r.price) * Number(r.quantity), 0);
    body = (
      <>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Doanh thu hôm nay" value={formatVND(sum(b.today))} />
          <Stat label="Doanh thu tuần này" value={formatVND(sum(b.week))} />
          <Stat label="Doanh thu tháng này" value={formatVND(sum(b.month))} />
          <Stat label="Đơn chờ xác nhận" value={String(pending ?? 0)} hint="Cần xử lý" />
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <Stat label="CO₂e đã giảm (người bán)" value={`${formatKg(carbon, 1)} kg`} hint={rank ? `Hạng ${rank} toàn thời gian` : "Chưa có hạng"} />
          <Card>
            <CardHeader><CardTitle className="text-base">Sắp hết hàng</CardTitle></CardHeader>
            <CardContent className="text-sm">
              {(low ?? []).length === 0 ? (
                <p className="text-muted-foreground">Tồn kho ổn định.</p>
              ) : (
                <ul className="space-y-1">
                  {(low ?? []).map((l) => (
                    <li key={l.id as string} className="flex justify-between">
                      <Link className="hover:underline" href={`/farmer/listings/${l.id}/edit`}>{l.title as string}</Link>
                      <span className="text-destructive">còn {l.stock as number} {l.unit as string}</span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/farmer/orders" className={buttonVariants()}>Xử lý đơn hàng</Link>
          <Link href="/farmer/create" className={buttonVariants({ variant: "outline" })}>Đăng nông sản</Link>
          <Link href="/farmer/listings" className={buttonVariants({ variant: "outline" })}>Tin đăng của tôi</Link>
        </div>
      </>
    );
  } else if (role === "admin") {
    const count = async (table: string, f?: (q: any) => any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
      let q = supabase.from(table).select("id", { count: "exact", head: true });
      if (f) q = f(q);
      return (await q).count ?? 0;
    };
    const [users, listings, orders, reports] = await Promise.all([
      count("users"),
      count("listings", (q) => q.eq("status", "active")),
      count("orders"),
      count("reports", (q) => q.eq("status", "open")),
    ]);
    body = (
      <>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Người dùng" value={String(users)} />
          <Stat label="Tin đang bán" value={String(listings)} />
          <Stat label="Tổng đơn hàng" value={String(orders)} />
          <Stat label="Báo cáo chờ xử lý" value={String(reports)} />
        </div>
        <Link href="/admin" className={buttonVariants()}>Vào trang quản trị</Link>
      </>
    );
  } else {
    const [{ data: recent }, { count: active }, carbon, rank] = await Promise.all([
      supabase.from("orders").select("id, status, total_amount").eq("buyer_id", uid).order("created_at", { ascending: false }).limit(3),
      supabase.from("orders").select("id", { count: "exact", head: true }).eq("buyer_id", uid).in("status", ["pending", "confirmed", "shipping"]),
      myCarbon(uid, "buyer"),
      myRank("buyer"),
    ]);
    body = (
      <>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          <Stat label="Đơn đang xử lý" value={String(active ?? 0)} />
          <Stat label="CO₂e bạn đã giúp giảm" value={`${formatKg(carbon, 1)} kg`} hint={rank ? `Hạng ${rank} toàn thời gian` : "Chưa có hạng"} />
          <Stat label="Đơn gần đây" value={String((recent ?? []).length)} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/browse" className={buttonVariants()}>Đi chợ nông sản</Link>
          <Link href="/profile/orders" className={buttonVariants({ variant: "outline" })}>Đơn hàng của tôi</Link>
          <Link href="/leaderboard" className={buttonVariants({ variant: "outline" })}>Bảng xếp hạng</Link>
        </div>
      </>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold"><Leaf className="size-6 text-primary" aria-hidden /> Xin chào, {full_name || "bạn"}</h1>
        <p className="text-sm text-muted-foreground">Tổng quan tài khoản của bạn.</p>
      </div>
      {body}
    </div>
  );
}
