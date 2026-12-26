import {i18n} from "@/lib/i18n/server";

import Link from "next/link";
import { getLeaderboard } from "@/lib/queries";

import { cn } from "@/lib/utils";
import type { Party, Period } from "@/lib/types";

export async function generateMetadata(){
  const {t:tr}=await i18n();
return {
  title: tr("Bảng xếp hạng CO₂e"),
  description: tr("Người mua và nông dân giúp giảm phát thải nhiều nhất theo ngày, tuần, tháng."),
};}

const PERIODS: { id: Period; label: string }[] = [
  { id: "day", label: "Hôm nay" },
  { id: "week", label: "Tuần này" },
  { id: "month", label: "Tháng này" },
  { id: "all", label: "Mọi thời điểm" },
];
const PARTIES: { id: Party; label: string }[] = [
  { id: "seller", label: "Người bán" },
  { id: "buyer", label: "Người mua" },
];

export default async function LeaderboardPage({ searchParams: searchParamsPromise }: { searchParams: Promise<{ period?: string; party?: string }> }) {
  const {t:tr,label,formatKg}=await i18n();

  const searchParams = await searchParamsPromise;
  const period = (PERIODS.find((p) => p.id === searchParams.period)?.id ?? "month") as Period;
  const party = (PARTIES.find((p) => p.id === searchParams.party)?.id ?? "seller") as Party;
  const rows = await getLeaderboard(period, party, 20);
  const href = (p: Period, q: Party) => `/leaderboard?period=${p}&party=${q}`;
  const pill = (active: boolean) => cn("rounded-full border px-3 py-1 text-sm", active ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted");

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-2xl font-bold">{tr("Bảng xếp hạng CO₂e")}</h1>
      <p className="text-sm text-muted-foreground">
        {tr("Chỉ tính đơn đã hoàn thành. Số liệu là ước tính –")} <Link className="underline" href="/phuong-phap-tinh">{tr("xem phương pháp")}</Link>{tr(". Múi giờ Việt Nam, tuần bắt đầu từ thứ Hai.")}
      </p>
      <nav className="flex flex-wrap gap-2" aria-label={tr("Vai trò")}>
        {PARTIES.map((p) => <Link key={p.id} href={href(period, p.id)} className={pill(p.id === party)}>{label(String(p.label ?? ""))}</Link>)}
      </nav>
      <nav className="flex flex-wrap gap-2" aria-label={tr("Khoảng thời gian")}>
        {PERIODS.map((p) => <Link key={p.id} href={href(p.id, party)} className={pill(p.id === period)}>{label(String(p.label ?? ""))}</Link>)}
      </nav>
      {rows.length === 0 ? (
        <p className="rounded-xl border p-6 text-center text-muted-foreground">{tr("Chưa có dữ liệu trong khoảng thời gian này.")}</p>
      ) : (
        <ol className="divide-y rounded-xl border">
          {rows.map((r) => (
            <li key={r.rnk} className={cn("flex items-center justify-between px-4 py-3", r.is_me && "bg-primary/10 font-medium")}>
              <span>
                <span className="mr-3 inline-block w-6 text-right text-muted-foreground">{r.rnk}</span>
                {r.display_name}
                {r.is_me && <span className="ml-2 text-xs text-primary">{tr("(bạn)")}</span>}
              </span>
              <span className="text-green-700">{formatKg(r.co2e_kg, 1)} kg</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
