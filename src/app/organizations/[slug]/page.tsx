import Link from "next/link";
import { notFound } from "next/navigation";
import { Building2, CheckCircle2, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth";
import { getProfilesByIds } from "@/lib/queries";
import { i18n } from "@/lib/i18n/server";
import { DataTable, StateBadge } from "@/components/ui/data";
import type { Organization, OrganizationAuditLog, OrganizationMember, SupplierTrustScore } from "@/modules/organizations/types";
import { AcceptInviteForm, BulkCsvImporter, MemberRoleControls, OrgEditForm, OrgInviteForm, OrgVerificationButton } from "./org-controls";
import { B2bWorkspacePanel, type PlanRow, type ContractRow } from "./b2b-panel";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return { title: slug };
}

export default async function OrganizationDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [{ t, formatDateTime, formatVND, unit }, session, supabase] = await Promise.all([i18n(), getSession(), createClient()]);

  const { data: orgRow } = await supabase
    .from("organizations")
    .select("id, slug, name, org_type, tax_code, region, description, verification_status, created_by, created_at, updated_at")
    .eq("slug", slug)
    .maybeSingle();
  if (!orgRow) notFound();
  const org = orgRow as Organization;

  const [{ data: trustRaw }, { data: listings }] = await Promise.all([
    supabase.rpc("get_supplier_trust_score", { p_farmer_id: null, p_org_id: org.id }),
    supabase
      .from("listings")
      .select("id, title, price, unit, stock, min_order_qty, moisture_pct")
      .eq("organization_id", org.id)
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(20),
  ]);
  const trust = (trustRaw ?? null) as SupplierTrustScore | null;

  let myRole: string | null = null;
  let members: OrganizationMember[] = [];
  let logs: OrganizationAuditLog[] = [];
  if (session) {
    const { data: memRows } = await supabase
      .from("organization_members")
      .select("org_id, user_id, role, status, joined_at")
      .eq("org_id", org.id)
      .order("joined_at");
    members = (memRows ?? []) as OrganizationMember[];
    myRole = members.find((m) => m.user_id === session.user.id && m.status === "active")?.role ?? null;
    if (myRole && ["owner", "admin", "finance_viewer"].includes(myRole)) {
      const { data: logRows } = await supabase
        .from("organization_audit_logs")
        .select("id, org_id, actor_id, action, target_type, target_id, details, created_at")
        .eq("org_id", org.id)
        .order("created_at", { ascending: false })
        .limit(20);
      logs = (logRows ?? []) as OrganizationAuditLog[];
    }
  }
  const canManage = myRole === "owner" || myRole === "admin" || session?.profile.role === "admin";
  let plans: PlanRow[] = [];
  let contracts: ContractRow[] = [];
  if (myRole || session?.profile.role === "admin") {
    const [{ data: planRows }, { data: contractRows }] = await Promise.all([
      supabase
        .from("procurement_plans")
        .select("id, title, period_type, period_start, period_end, target_kg, budget_limit_vnd, status")
        .eq("org_id", org.id)
        .order("period_start", { ascending: false })
        .limit(20),
      supabase
        .from("supply_contracts")
        .select("id, title, version, total_quantity_kg, agreed_unit_price_vnd, total_value_vnd, status")
        .eq("buyer_org_id", org.id)
        .order("created_at", { ascending: false })
        .limit(20),
    ]);
    plans = (planRows ?? []) as PlanRow[];
    contracts = (contractRows ?? []) as ContractRow[];
  }
  const canPlan = canManage || myRole === "procurement_manager";
  const canImport = canManage || myRole === "sales_manager";
  const profiles = await getProfilesByIds(members.map((m) => m.user_id));

  return (
    <div className="space-y-6">
      <div className="split-row">
        <div>
          <p className="eyebrow">{t("Hồ sơ tổ chức")}</p>
          <h1 className="flex items-center gap-2">
            <Building2 className="size-7 text-primary" aria-hidden />
            {org.name}
          </h1>
          <p className="text-sm text-muted-foreground">
            {org.org_type}
            {org.region ? ` · ${org.region}` : ""}
            {org.tax_code ? ` · ${t("Mã số thuế")}: ${org.tax_code}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {org.verification_status === "verified" ? (
            <StateBadge tone="success">
              <CheckCircle2 className="size-3.5" aria-hidden />
              {t("Đã xác minh")}
            </StateBadge>
          ) : (
            <StateBadge tone="warning">{t(org.verification_status === "pending" ? "Chờ xác minh" : "Chưa xác minh")}</StateBadge>
          )}
          {canManage && ["unverified", "rejected"].includes(org.verification_status) && (
            <OrgVerificationButton orgId={org.id} slug={org.slug} />
          )}
        </div>
      </div>

      {org.description && <p className="surface text-sm leading-relaxed">{org.description}</p>}

      {canManage && (
        <details className="surface">
          <summary className="cursor-pointer font-semibold">{t("Chỉnh sửa hồ sơ tổ chức")}</summary>
          <div className="mt-4">
            <OrgEditForm
              orgId={org.id}
              slug={org.slug}
              initial={{
                name: org.name,
                taxCode: org.tax_code ?? "",
                region: org.region ?? "",
                description: org.description ?? "",
              }}
            />
          </div>
        </details>
      )}

      {trust && (
        <section className="surface space-y-2">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <ShieldCheck className="size-5 text-primary" aria-hidden />
            {t("Điểm tin cậy minh bạch")}
          </h2>
          {trust.sufficient_data && trust.score !== null ? (
            <div className="grid gap-3 sm:grid-cols-4">
              <div><strong className="text-2xl text-primary">{trust.score}/100</strong><p className="text-xs text-muted-foreground">{t("Điểm tổng hợp")}</p></div>
              <div><strong>{trust.completed_orders}</strong><p className="text-xs text-muted-foreground">{t("Đơn hoàn thành")}</p></div>
              <div><strong>{trust.review_count > 0 ? `${trust.avg_rating}/5` : "—"}</strong><p className="text-xs text-muted-foreground">{trust.review_count} {t("đánh giá")}</p></div>
              <div><strong>{trust.cancelled_items}</strong><p className="text-xs text-muted-foreground">{t("Dòng đã hủy")}</p></div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {t("Chưa đủ dữ liệu")} ({trust.completed_orders}/3 {t("Đơn hoàn thành")}).
            </p>
          )}
        </section>
      )}

      {!myRole && session && (
        <section className="surface space-y-3">
          <h2 className="text-lg font-semibold">{t("Tham gia bằng mã mời")}</h2>
          <AcceptInviteForm />
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">{t("Tin đăng của tổ chức")}</h2>
        {(listings ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("Chưa có sản phẩm nào.")}</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(listings ?? []).map((l) => (
              <Link key={l.id as string} href={`/browse/${l.id}`} className="surface space-y-1 hover:border-primary">
                <p className="font-semibold">{l.title as string}</p>
                <p className="text-sm text-primary">
                  {formatVND(Number(l.price))} / {unit(String(l.unit))}
                </p>
                <p className="text-xs text-muted-foreground">
                  MOQ: {l.min_order_qty as number} · {t("còn")} {l.stock as number}
                  {l.moisture_pct != null ? ` · ${t("Độ ẩm")}: ${l.moisture_pct}%` : ""}
                </p>
              </Link>
            ))}
          </div>
        )}
      </section>

      {(myRole || session?.profile.role === "admin") && (
        <B2bWorkspacePanel
          orgId={org.id}
          slug={org.slug}
          canPlan={canPlan}
          canVerify={canManage}
          plans={plans}
          contracts={contracts}
        />
      )}

      {canImport && (
        <section className="surface space-y-4">
          <h2 className="text-xl font-semibold">{t("Nhập tin hàng loạt bằng CSV")}</h2>
          <BulkCsvImporter orgId={org.id} slug={org.slug} />
        </section>
      )}

      {myRole && (
        <section className="space-y-4">
          <h2 className="text-xl font-semibold">{t("Thành viên & Phân quyền")}</h2>
          {canManage && <div className="surface"><OrgInviteForm orgId={org.id} slug={org.slug} /></div>}
          <DataTable caption={t("Thành viên")} head={[t("Họ tên"), t("Vai trò"), t("Ngày tham gia"), t("Thao tác")]}>
            {members.map((m) => (
              <tr key={m.user_id}>
                <td>{profiles.get(m.user_id)?.full_name ?? m.user_id.slice(0, 8)}</td>
                <td><StateBadge tone="neutral">{m.role}</StateBadge></td>
                <td>{formatDateTime(m.joined_at)}</td>
                <td>
                  {canManage ? (
                    <MemberRoleControls orgId={org.id} slug={org.slug} userId={m.user_id} currentRole={m.role} />
                  ) : (
                    "—"
                  )}
                </td>
              </tr>
            ))}
          </DataTable>
        </section>
      )}

      {logs.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xl font-semibold">{t("Nhật ký hoạt động")}</h2>
          <DataTable caption={t("Nhật ký hoạt động")} head={[t("Hành động"), t("Đối tượng"), t("Thời gian")]}>
            {logs.map((log) => (
              <tr key={log.id}>
                <td><code>{log.action}</code></td>
                <td>{log.target_type ?? "—"}</td>
                <td>{formatDateTime(log.created_at)}</td>
              </tr>
            ))}
          </DataTable>
        </section>
      )}
    </div>
  );
}
