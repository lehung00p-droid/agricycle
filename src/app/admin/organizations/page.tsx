import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { i18n } from "@/lib/i18n/server";
import { DataTable, StateBadge } from "@/components/ui/data";
import { EmptyState } from "@/components/ui/form";
import { OrgVerifyControls } from "./org-verify-controls";

export async function generateMetadata() {
  const { t } = await i18n();
  return { title: t("Quản lý tổ chức") };
}

export default async function AdminOrganizationsPage() {
  const [{ t, formatDateTime }, supabase] = await Promise.all([i18n(), createClient()]);
  const { data } = await supabase
    .from("organizations")
    .select("id, slug, name, org_type, tax_code, region, verification_status, created_at")
    .order("verification_status", { ascending: true })
    .order("created_at", { ascending: false })
    .limit(100);
  const rows = data ?? [];

  return (
    <div className="space-y-5">
      <div>
        <p className="eyebrow">{t("Quản trị doanh nghiệp")}</p>
        <h1>{t("Xác minh tổ chức & HTX")}</h1>
      </div>
      {rows.length === 0 ? (
        <EmptyState title={t("Chưa có tổ chức nào")} />
      ) : (
        <DataTable
          caption={t("Danh sách tổ chức")}
          head={[t("Tổ chức"), t("Loại hình"), t("Mã số thuế"), t("Trạng thái"), t("Thao tác")]}
        >
          {rows.map((o) => (
            <tr key={String(o.id)}>
              <td>
                <Link href={`/organizations/${o.slug}`} className="font-semibold text-primary hover:underline">
                  {String(o.name)}
                </Link>
                <small className="block text-xs text-muted-foreground">
                  {o.region ? `${o.region} · ` : ""}{formatDateTime(String(o.created_at))}
                </small>
              </td>
              <td>{String(o.org_type)}</td>
              <td className="font-mono text-xs">{o.tax_code ? String(o.tax_code) : "—"}</td>
              <td>
                <StateBadge tone={o.verification_status === "verified" ? "success" : o.verification_status === "rejected" ? "danger" : "warning"}>
                  {String(o.verification_status)}
                </StateBadge>
              </td>
              <td>
                <OrgVerifyControls orgId={String(o.id)} currentStatus={String(o.verification_status)} />
              </td>
            </tr>
          ))}
        </DataTable>
      )}
    </div>
  );
}
