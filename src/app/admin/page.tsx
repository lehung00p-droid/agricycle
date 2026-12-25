import { createClient } from "@/lib/supabase/server";
import { getPlatformImpact } from "@/lib/queries";
import { formatKg, formatVND } from "@/lib/format";
import { Card, CardContent } from "@/components/ui/card";

export const metadata = { title: "Tổng quan" };

export default async function AdminHome() {
  const supabase = await createClient();
  const head = (t: string) => supabase.from(t).select("id", { count: "exact", head: true });
  const [users, listings, orders, reports, impact, { data: paid }] = await Promise.all([
    head("users"),
    head("listings").eq("status", "active"),
    head("orders"),
    head("reports").eq("status", "open"),
    getPlatformImpact(),
    supabase.from("orders").select("total_amount").eq("status", "completed"),
  ]);
  const gmv = (paid ?? []).reduce((s, o) => s + Number(o.total_amount), 0);
  const stats: [string, string][] = [
    ["Người dùng", String(users.count ?? 0)],
    ["Tin đang bán", String(listings.count ?? 0)],
    ["Tổng đơn", String(orders.count ?? 0)],
    ["Báo cáo chờ xử lý", String(reports.count ?? 0)],
    ["Giá trị đơn hoàn thành", formatVND(gmv)],
    ["CO₂e ước tính giảm", impact ? `${formatKg(impact.totalCo2e, 1)} kg` : "Không có dữ liệu"],
  ];
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
      {stats.map(([l, v]) => (
        <Card key={l}><CardContent className="p-4"><p className="text-xs text-muted-foreground">{l}</p><p className="text-2xl font-bold">{v}</p></CardContent></Card>
      ))}
    </div>
  );
}
