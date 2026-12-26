import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { i18n } from "@/lib/i18n/server";
import { DataTable, StateBadge, Tabs } from "@/components/ui/data";
import { EmptyState } from "@/components/ui/form";
import type { RfqRequest } from "@/modules/rfq/types";

export async function generateMetadata() {
  const { t } = await i18n();
  return { title: t("Yêu cầu báo giá (RFQ)") };
}

export default async function RfqListPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const session = await requireSession(undefined, "/rfq");
  const [{ t, formatVND, formatDateTime, unit }, sp, supabase] = await Promise.all([i18n(), searchParams, createClient()]);
  const isSeller = sp.tab === "seller";

  const { data } = await supabase
    .from("rfq_requests")
    .select("id, buyer_id, seller_id, listing_id, requested_qty, target_unit_price, delivery_method, note, status, accepted_offer_id, converted_order_id, expires_at, created_at, listings(title, unit, stock)")
    .eq(isSeller ? "seller_id" : "buyer_id", session.user.id)
    .order("created_at", { ascending: false })
    .limit(50);

  const rows = (data ?? []) as unknown as RfqRequest[];

  return (
    <div className="space-y-6">
      <div className="split-row">
        <div>
          <p className="eyebrow">{t("Thương lượng B2B")}</p>
          <h1>{t("Yêu cầu báo giá (RFQ)")}</h1>
        </div>
        <Link href="/demands" className="ac-btn quiet">
          {t("Bảng nhu cầu thu mua")}
        </Link>
      </div>

      <Tabs
        label={t("Vai trò")}
        tabs={[
          { href: "/rfq", active: !isSeller, title: t("RFQ đã gửi") },
          { href: "/rfq?tab=seller", active: isSeller, title: t("RFQ nhận được") },
        ]}
      />

      {rows.length === 0 ? (
        <EmptyState title={t("Chưa có RFQ nào")} action={<Link href="/browse" className="ac-btn quiet">{t("Khám phá chợ")}</Link>} />
      ) : (
        <DataTable caption="RFQ" head={[t("Sản phẩm"), t("Số lượng"), t("Giá mục tiêu"), t("Trạng thái"), t("Thao tác")]}>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>
                <strong>{r.listings?.title ?? r.listing_id.slice(0, 8)}</strong>
                <small className="block text-xs text-muted-foreground">{formatDateTime(r.created_at)}</small>
              </td>
              <td>{r.requested_qty} {unit(r.listings?.unit ?? "kg")}</td>
              <td>{formatVND(Number(r.target_unit_price))}</td>
              <td>
                <StateBadge tone={r.status === "converted" || r.status === "accepted" ? "success" : r.status === "rejected" || r.status === "expired" ? "danger" : "warning"}>
                  {r.status}
                </StateBadge>
              </td>
              <td>
                <Link href={`/rfq/${r.id}`} className="ac-btn quiet">
                  {t("Chi tiết")}
                </Link>
              </td>
            </tr>
          ))}
        </DataTable>
      )}
    </div>
  );
}
