import { createClient } from "@/lib/supabase/server";
import { getAdminMfaStatus } from "@/lib/admin-mfa";
import { i18n } from "@/lib/i18n/server";
import { DataTable, StateBadge } from "@/components/ui/data";
import { Alert, EmptyState } from "@/components/ui/form";
import { FlagToggle } from "./flag-toggle";

export async function generateMetadata() {
  const { t } = await i18n();
  return { title: t("Hệ thống & Cờ tính năng") };
}

export default async function AdminSystemPage() {
  const [{ t, formatDateTime }, supabase] = await Promise.all([i18n(), createClient()]);

  const [{ data: flags }, { data: aiRuns }, { data: logs }, mfa] = await Promise.all([
    supabase.from("feature_flags").select("key, enabled, description, updated_at").order("key"),
    supabase.from("ai_runs").select("id, task_type, provider, status, latency_ms, created_at").order("created_at", { ascending: false }).limit(20),
    supabase.from("admin_audit_logs").select("id, action, target_type, target_id, details, created_at").order("created_at", { ascending: false }).limit(30),
    getAdminMfaStatus(supabase),
  ]);

  const runs = aiRuns ?? [];
  const okRuns = runs.filter((r) => r.status === "ok").length;
  const errRuns = runs.filter((r) => r.status === "error").length;
  const avgLatency = runs.length
    ? Math.round(runs.reduce((s, r) => s + Number(r.latency_ms ?? 0), 0) / runs.length)
    : 0;

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow">{t("Quản trị doanh nghiệp")}</p>
        <h1>{t("Hệ thống & Cờ tính năng")}</h1>
      </div>

      <section className="surface space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">{t("Xác thực đa yếu tố (MFA) cho quản trị viên")}</h2>
          <StateBadge tone={mfa.satisfied ? (mfa.enforced ? "success" : "neutral") : "warning"}>
            {mfa.enforced
              ? (mfa.satisfied ? t("Đang bắt buộc · AAL2") : t("Cần xác thực MFA (AAL2)"))
              : `${t("Chưa bắt buộc")} · ${mfa.currentLevel.toUpperCase()}`}
          </StateBadge>
        </div>
        {mfa.enforced && !mfa.satisfied && (
          <Alert kind="warning">
            {t("Biến REQUIRE_ADMIN_MFA đang bật nhưng phiên hiện tại chưa đạt AAL2.")}
          </Alert>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t("Cờ tính năng")}</h2>
        {(flags ?? []).length === 0 ? (
          <EmptyState title={t("Chưa có cờ tính năng.")} />
        ) : (
          <DataTable caption={t("Cờ tính năng")} head={[t("Khóa"), t("Mô tả"), t("Trạng thái"), t("Thao tác")]}>
            {(flags ?? []).map((f) => (
              <tr key={String(f.key)}>
                <td className="font-mono text-xs">{String(f.key)}</td>
                <td className="text-sm">{f.description ? String(f.description) : "—"}</td>
                <td>
                  <StateBadge tone={f.enabled ? "success" : "neutral"}>
                    {f.enabled ? t("Đang bật") : t("Đang tắt")}
                  </StateBadge>
                </td>
                <td><FlagToggle flagKey={String(f.key)} enabled={Boolean(f.enabled)} /></td>
              </tr>
            ))}
          </DataTable>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t("Giám sát AI gần đây")}</h2>
        <div className="grid grid-cols-3 gap-3">
          <div className="surface"><p className="text-xs text-muted-foreground">{t("Tổng lượt")}</p><p className="text-xl font-bold tabular-nums">{runs.length}</p></div>
          <div className="surface"><p className="text-xs text-muted-foreground">{t("Thành công / Lỗi")}</p><p className="text-xl font-bold tabular-nums">{okRuns} / {errRuns}</p></div>
          <div className="surface"><p className="text-xs text-muted-foreground">{t("Độ trễ TB")}</p><p className="text-xl font-bold tabular-nums">{avgLatency} ms</p></div>
        </div>
        {runs.length > 0 && (
          <div className="space-y-2">
            {runs.slice(0, 8).map((r) => (
              <div key={String(r.id)} className="review-entry">
                <b>{String(r.task_type)}</b>
                <span className="font-mono text-xs">{String(r.provider)} · {String(r.status)}</span>
                <small>{formatDateTime(String(r.created_at))} · {Number(r.latency_ms ?? 0)} ms</small>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t("Nhật ký kiểm toán quản trị")}</h2>
        {(logs ?? []).length === 0 ? (
          <EmptyState title={t("Chưa có thao tác quản trị nào.")} />
        ) : (
          <div className="space-y-2">
            {(logs ?? []).map((l) => (
              <div key={String(l.id)} className="review-entry">
                <b>{String(l.action)}</b>
                <span className="font-mono text-xs">{l.target_type ? `${l.target_type}` : "system"}</span>
                <small>{formatDateTime(String(l.created_at))}{l.target_id ? ` · ${l.target_id}` : ""}</small>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
