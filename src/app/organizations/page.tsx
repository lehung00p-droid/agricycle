import Link from "next/link";
import { Building2, CheckCircle2, Plus, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth";
import { i18n } from "@/lib/i18n/server";
import { StateBadge } from "@/components/ui/data";
import { EmptyState } from "@/components/ui/form";
import type { Organization } from "@/modules/organizations/types";

export async function generateMetadata() {
  const { t } = await i18n();
  return { title: t("Tổ chức & Hợp tác xã") };
}

export default async function OrganizationsPage() {
  const [{ t }, session, supabase] = await Promise.all([i18n(), getSession(), createClient()]);
  const { data: orgs } = await supabase
    .from("organizations")
    .select("id, slug, name, org_type, tax_code, region, description, verification_status, created_by, created_at, updated_at")
    .order("verification_status", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(50);

  let myOrgIds = new Set<string>();
  if (session) {
    const { data: mems } = await supabase
      .from("organization_members")
      .select("org_id")
      .eq("user_id", session.user.id)
      .eq("status", "active");
    myOrgIds = new Set((mems ?? []).map((m) => m.org_id as string));
  }

  const rows = (orgs ?? []) as Organization[];
  const typeLabel: Record<string, string> = {
    cooperative: t("Hợp tác xã"),
    agribusiness: t("Doanh nghiệp nông nghiệp"),
    processing_plant: t("Nhà máy chế biến"),
    buyer_enterprise: t("Doanh nghiệp thu mua"),
    supplier_enterprise: t("Nhà cung cấp"),
    logistics_partner: t("Đơn vị vận chuyển"),
  };

  return (
    <div className="space-y-6">
      <div className="split-row">
        <div>
          <p className="eyebrow">{t("Hệ sinh thái B2B")}</p>
          <h1>{t("Tổ chức & Hợp tác xã")}</h1>
        </div>
        <Link href="/organizations/new" className="ac-btn">
          <Plus />
          {t("Tạo tổ chức")}
        </Link>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title={t("Chưa có tổ chức nào")}
          hint={t("Tạo hồ sơ hợp tác xã hoặc doanh nghiệp để quản lý thành viên và đăng bán hàng loạt.")}
          action={
            <Link href="/organizations/new" className="ac-btn">
              {t("Tạo tổ chức")}
            </Link>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {rows.map((org) => (
            <Link key={org.id} href={`/organizations/${org.slug}`} className="surface flex flex-col gap-3 transition hover:border-primary">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold">
                  <Building2 className="size-5 shrink-0 text-primary" aria-hidden />
                  <span className="line-clamp-2">{org.name}</span>
                </div>
                {org.verification_status === "verified" ? (
                  <StateBadge tone="success">
                    <CheckCircle2 className="size-3.5" aria-hidden />
                    {t("Đã xác minh")}
                  </StateBadge>
                ) : (
                  <StateBadge tone="neutral">{t(org.verification_status === "pending" ? "Chờ xác minh" : "Chưa xác minh")}</StateBadge>
                )}
              </div>
              <p className="text-sm text-muted-foreground">
                {typeLabel[org.org_type] ?? org.org_type}
                {org.region ? ` · ${org.region}` : ""}
              </p>
              {org.description && <p className="line-clamp-2 text-sm">{org.description}</p>}
              {myOrgIds.has(org.id) && (
                <p className="mt-auto inline-flex items-center gap-1 text-xs font-semibold text-primary">
                  <ShieldCheck className="size-4" aria-hidden />
                  {t("Thành viên")}
                </p>
              )}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
