import {i18n} from "@/lib/i18n/server";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

import { EmptyState } from "@/components/ui/form";
import { ReportButtons } from "../admin-controls";

export async function generateMetadata(){
  const {t:tr}=await i18n();
return { title: tr("Báo cáo") };}

export default async function AdminReports() {
  const {t:tr,formatDateTime}=await i18n();

  const supabase = await createClient();
  const { data } = await supabase
    .from("reports")
    .select("id, reason, details, listing_id, reported_user_id, created_at")
    .eq("status", "open")
    .order("created_at")
    .limit(100);
  const rows = data ?? [];
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-bold">{tr("Báo cáo chờ xử lý")}</h1>
      {rows.length === 0 ? (
        <EmptyState title={tr("Không có báo cáo nào")} />
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.id as string} className="space-y-2 rounded-xl border p-4 text-sm">
              <p className="font-medium">{r.reason as string}</p>
              {r.details && <p className="text-muted-foreground">{r.details as string}</p>}
              <p className="text-xs text-muted-foreground">
                {formatDateTime(r.created_at as string)}
                {r.listing_id && <> · <Link className="underline" href={`/browse/${r.listing_id}`}>{tr("Xem tin")}</Link></>}
              </p>
              <ReportButtons reportId={r.id as string} hasListing={Boolean(r.listing_id)} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
