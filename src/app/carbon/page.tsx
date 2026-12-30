import Link from "next/link";
import { Download, AlertTriangle, Leaf, Wind, PackageCheck, QrCode, Scale, FileSpreadsheet } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth";
import { i18n } from "@/lib/i18n/server";
import { DataTable, StateBadge, Tabs } from "@/components/ui/data";
import { EmptyState } from "@/components/ui/form";
import { computeCarbonAccounting, type CarbonAnalyticsPayload } from "@/modules/carbon/report";
import { MonthlyCarbonChart } from "./carbon-charts";
import { PrintReportButton } from "./print-button";

export async function generateMetadata() {
  const { t } = await i18n();
  return { title: t("Phân tích Carbon & Báo cáo ESG") };
}

export default async function CarbonPage({
  searchParams,
}: {
  searchParams: Promise<{ scope?: string; orgId?: string }>;
}) {
  const [{ t, formatKg, formatDateTime }, session, sp, supabase] = await Promise.all([
    i18n(),
    getSession(),
    searchParams,
    createClient(),
  ]);

  let myOrgs: { id: string; name: string }[] = [];
  if (session) {
    const { data: mems } = await supabase
      .from("organization_members")
      .select("org_id, organizations(id, name)")
      .eq("user_id", session.user.id)
      .eq("status", "active");
    myOrgs = (mems ?? [])
      .map((m) => (m as unknown as { organizations: { id: string; name: string } | null }).organizations)
      .filter((o): o is { id: string; name: string } => Boolean(o));
  }

  const wantedScope = sp.scope;
  const activeOrg = wantedScope === "organization" && sp.orgId ? myOrgs.find((o) => o.id === sp.orgId) : undefined;
  const scope: "platform" | "me" | "organization" =
    session && wantedScope === "me"
      ? "me"
      : session && activeOrg
        ? "organization"
        : "platform";

  const { data } = await supabase.rpc("get_carbon_analytics", {
    p_scope: scope,
    p_org_id: scope === "organization" && activeOrg ? activeOrg.id : null,
    p_months: 12,
  });
  const analytics = (data as CarbonAnalyticsPayload | null) ?? null;

  const tabs = [
    { href: "/carbon", active: scope === "platform", title: t("Toàn nền tảng") },
    ...(session ? [{ href: "/carbon?scope=me", active: scope === "me", title: t("Tác động của tôi") }] : []),
    ...myOrgs.slice(0, 3).map((o) => ({
      href: `/carbon?scope=organization&orgId=${o.id}`,
      active: scope === "organization" && activeOrg?.id === o.id,
      title: o.name,
    })),
  ];

  const exportBase = `/api/carbon/export?scope=${scope}${scope === "organization" && activeOrg ? `&orgId=${activeOrg.id}` : ""}&months=12`;

  return (
    <div className="space-y-6">
      <div className="split-row">
        <div>
          <p className="eyebrow">{t("Bền vững & ESG")}</p>
          <h1>{t("Phân tích Carbon & Báo cáo ESG")}</h1>
        </div>
        <div className="no-print flex flex-wrap gap-2">
          <PrintReportButton />
          {session && analytics && (
            <>
              <a href={`${exportBase}&format=xls`} className="ac-btn quiet">
                <FileSpreadsheet className="size-4" aria-hidden />
                {t("Xuất Excel ESG")}
              </a>
              <a href={`${exportBase}&format=csv`} className="ac-btn quiet">
                <Download className="size-4" aria-hidden />
                {t("Xuất CSV ESG")}
              </a>
              <a href={`${exportBase}&format=json`} className="ac-btn quiet">
                <Download className="size-4" aria-hidden />
                {t("Xuất JSON ESG")}
              </a>
            </>
          )}
        </div>
      </div>

      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Tabs label={t("Phạm vi báo cáo")} tabs={tabs} />
        <div className="flex flex-wrap gap-2">
          <Link href="/prices" className="text-link text-sm">{t("Bảng giá phụ phẩm")}</Link>
          <Link href="/economics" className="text-link text-sm">{t("Phân tích hiệu quả kinh tế")}</Link>
        </div>
      </div>

      <div className="surface flex flex-wrap items-start gap-3 border-amber-500/40 bg-amber-500/5 text-sm">
        <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-600" aria-hidden />
        <div className="space-y-1">
          <p className="font-semibold">
            {t("CO₂e giảm phát thải ước tính — không phải tín chỉ carbon đã kiểm định")}
          </p>
          <p className="text-muted-foreground">
            {analytics?.methodology?.version_code ? `${analytics.methodology.version_code} · ` : ""}
            {analytics?.methodology?.source_reference ?? t("Số liệu được tính từ hệ số danh mục tham khảo và chỉ cộng 1 chiều (người bán) ở phạm vi toàn nền tảng.")}
          </p>
          <Link href="/phuong-phap-tinh" className="no-print inline-flex min-h-[44px] items-center font-medium text-primary underline">
            {t("Xem phương pháp tính")}
          </Link>
        </div>
      </div>

      {!analytics ? (
        <EmptyState title={t("Chưa tải được dữ liệu Carbon.")} />
      ) : (() => {
        const acct = computeCarbonAccounting(analytics);
        const {
          grossCo2eKg: gross,
          transportEmissionsKg: transport,
          processingEmissionsKg: processing,
          adjustmentCo2eKg: adjustment,
          netCo2eKg: net,
          netStatus,
          eligibleMassKg: eligibleMass,
          transportCoveredItems: coveredItems,
          completedItems,
          evidenceItemsCount: evidenceItems,
        } = acct;

        return (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="surface space-y-1">
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Wind className="size-4 text-primary" aria-hidden />
                  {netStatus === "complete"
                    ? t("CO₂e giảm phát thải ước tính (ròng)")
                    : netStatus === "insufficient_transport_data"
                      ? t("CO₂e gộp ước tính (chưa trừ vận chuyển)")
                      : t("CO₂e giảm phát thải ước tính")}
                </p>
                <p className="whitespace-nowrap text-xl font-bold text-primary tabular-nums sm:text-2xl">
                  {formatKg(net ?? gross, 1)} kg
                </p>
                {netStatus === "insufficient_transport_data" && (
                  <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
                    {t("Chưa đủ dữ liệu tính phát thải ròng")} ({coveredItems}/{completedItems})
                  </p>
                )}
              </div>
              <div className="surface space-y-1">
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Scale className="size-4 text-primary" aria-hidden />{t("Khối lượng đủ điều kiện")}</p>
                <p className="whitespace-nowrap text-xl font-bold tabular-nums sm:text-2xl">{formatKg(eligibleMass, 0)} kg</p>
              </div>
              <div className="surface space-y-1">
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><PackageCheck className="size-4 text-primary" aria-hidden />{t("Bằng chứng giao nhận")}</p>
                <p className="whitespace-nowrap text-xl font-bold tabular-nums sm:text-2xl">{evidenceItems}/{completedItems}</p>
              </div>
              <div className="surface space-y-1">
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><QrCode className="size-4 text-primary" aria-hidden />{t("Lô nguyên liệu đang truy xuất")}</p>
                <p className="whitespace-nowrap text-xl font-bold tabular-nums sm:text-2xl">{analytics.summary.active_batches}</p>
              </div>
            </div>

            <section className="surface space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold">{t("Bảng hạch toán CO₂e giảm phát thải ước tính")}</h2>
                {netStatus === "insufficient_transport_data" && (
                  <StateBadge tone="warning">{t("Chưa đủ dữ liệu tính phát thải ròng")}</StateBadge>
                )}
              </div>
              <dl className="ledger">
                <dt>{t("Kỳ báo cáo")}</dt>
                <dd>{analytics.period_start} → {analytics.period_end}</dd>
                <dt>{t("CO₂e gộp ước tính")}</dt>
                <dd>{formatKg(gross, 2)} kg</dd>
                <dt>{t("Phát thải vận chuyển ước tính")}</dt>
                <dd>
                  {coveredItems === 0 ? (
                    <span className="text-sm font-normal text-muted-foreground">
                      {t("Chưa có dữ liệu cự ly vận đơn")} (0/{completedItems})
                    </span>
                  ) : (
                    <>
                      -{formatKg(transport, 2)} kg
                      {coveredItems < completedItems && (
                        <span className="ml-2 text-xs font-normal text-amber-700 dark:text-amber-400">
                          ({t("Mới có dữ liệu vận đơn cho")} {coveredItems}/{completedItems})
                        </span>
                      )}
                    </>
                  )}
                </dd>
                <dt>{t("Phát thải xử lý")}</dt>
                <dd>-{formatKg(processing, 2)} kg</dd>
                <dt>{t("Điều chỉnh kiểm toán")}</dt>
                <dd>{adjustment >= 0 ? "+" : ""}{formatKg(adjustment, 2)} kg</dd>
                <dt className="font-semibold text-foreground">{t("CO₂e ròng giảm phát thải ước tính")}</dt>
                <dd className="text-primary">
                  {netStatus === "complete" && net !== null ? (
                    `${formatKg(net, 2)} kg`
                  ) : netStatus === "no_completed_items" ? (
                    "0 kg"
                  ) : (
                    <StateBadge tone="warning">{t("Chưa đủ dữ liệu tính phát thải ròng")}</StateBadge>
                  )}
                </dd>
              </dl>
              <p className="text-xs text-muted-foreground">
                {analytics.methodology?.assumptions ?? t("Ước tính nội bộ tham khảo — không phải chứng nhận tín chỉ carbon.")}
              </p>
            </section>

            <section className="surface space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-lg font-semibold">
                  <Leaf className="size-4 text-primary" aria-hidden />
                  {t("Chuỗi thời gian 12 tháng")}
                </h2>
                <StateBadge tone="neutral">{analytics.period_start} → {analytics.period_end}</StateBadge>
              </div>
              <MonthlyCarbonChart series={analytics.monthly_series} />
            </section>

            <section className="space-y-3">
              <h2 className="text-lg font-semibold">{t("Phân bổ theo danh mục phụ phẩm")}</h2>
              {analytics.by_category.length === 0 ? (
                <EmptyState title={t("Chưa có dữ liệu theo danh mục trong kỳ này.")} />
              ) : (() => {
                const totalCategoryCo2e = analytics.by_category.reduce((s, row) => s + Number(row.co2e_kg || 0), 0);
                return (
                  <DataTable
                    caption={t("Phân bổ Carbon theo danh mục")}
                    head={[t("Danh mục"), t("Hệ số (kg CO₂e/kg)"), t("Khối lượng (kg)"), t("CO₂e giảm phát thải ước tính (kg)"), t("Tỷ trọng")]}
                  >
                    {analytics.by_category.map((c) => {
                      const share = totalCategoryCo2e > 0 ? Math.round((Number(c.co2e_kg || 0) / totalCategoryCo2e) * 100) : 0;
                      return (
                        <tr key={c.category_name}>
                          <td><strong>{c.category_name}</strong></td>
                          <td className="tabular-nums">{Number(c.factor_kg_per_kg).toFixed(2)}</td>
                          <td className="tabular-nums">{formatKg(Number(c.mass_kg), 0)}</td>
                          <td className="font-medium text-primary tabular-nums">{formatKg(Number(c.co2e_kg), 2)}</td>
                          <td className="min-w-28">
                            <div className="flex items-center gap-2">
                              <div className="progress-track">
                                <div className="progress-fill" style={{ width: `${share}%` }} />
                              </div>
                              <span className="text-xs font-medium tabular-nums">{share}%</span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </DataTable>
                );
              })()}
            </section>

            {(analytics.adjustments ?? []).length > 0 && (
              <section className="space-y-3">
                <h2 className="text-lg font-semibold">{t("Lịch sử điều chỉnh CO₂e")}</h2>
                <DataTable
                  caption={t("Lịch sử điều chỉnh CO₂e")}
                  head={[t("Thời gian"), t("Lý do"), t("Điều chỉnh (kg)"), t("Vận chuyển / Xử lý (kg)"), t("Bằng chứng")]}
                >
                  {(analytics.adjustments ?? []).map((a) => (
                    <tr key={a.id}>
                      <td>{formatDateTime(a.created_at)}</td>
                      <td>{a.reason}</td>
                      <td className="tabular-nums">{Number(a.delta_co2e_kg) >= 0 ? "+" : ""}{formatKg(Number(a.delta_co2e_kg), 2)}</td>
                      <td className="tabular-nums">{formatKg(Number(a.transport_emissions_kg), 2)} / {formatKg(Number(a.processing_emissions_kg), 2)}</td>
                      <td>{a.evidence_ref || "—"}</td>
                    </tr>
                  ))}
                </DataTable>
              </section>
            )}
          </>
        );
      })()}
    </div>
  );
}
