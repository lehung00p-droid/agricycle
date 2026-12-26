import {i18n} from "@/lib/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getPlatformImpact } from "@/lib/queries";

import { Card, CardContent } from "@/components/ui/card";

export async function generateMetadata(){
  const {t:tr}=await i18n();
return { title: tr("Tổng quan") };}

export default async function AdminHome() {
  const {t:tr,formatVND,formatKg}=await i18n();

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
    [tr("Người dùng"), String(users.count ?? 0)],
    [tr("Tin đang bán"), String(listings.count ?? 0)],
    [tr("Tổng đơn"), String(orders.count ?? 0)],
    [tr("Báo cáo chờ xử lý"), String(reports.count ?? 0)],
    [tr("Giá trị đơn hoàn thành"), formatVND(gmv)],
    [tr("CO₂e ước tính giảm"), impact ? `${formatKg(impact.totalCo2e, 1)} kg` : tr("Không có dữ liệu")],
  ];
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
      {stats.map(([l, v]) => (
        <Card key={l}><CardContent className="p-4"><p className="text-xs text-muted-foreground">{l}</p><p className="text-2xl font-bold">{v}</p></CardContent></Card>
      ))}
    </div>
  );
}
