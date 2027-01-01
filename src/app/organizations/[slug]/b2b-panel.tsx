"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useI18n } from "@/lib/i18n/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, Select } from "@/components/ui/form";
import { approveProcurementPlan, createProcurementPlan, createSupplyContract, submitOrgVerificationDocs } from "@/modules/organizations/b2b-actions";

export interface PlanRow {
  id: string;
  title: string;
  period_type: string;
  period_start: string;
  period_end: string;
  target_kg: number;
  budget_limit_vnd: number;
  status: string;
}

export interface ContractRow {
  id: string;
  title: string;
  version: number;
  total_quantity_kg: number;
  agreed_unit_price_vnd: number;
  total_value_vnd: number;
  status: string;
}

export function B2bWorkspacePanel({
  orgId,
  slug,
  canPlan,
  canVerify,
  plans,
  contracts,
}: {
  orgId: string;
  slug: string;
  canPlan: boolean;
  canVerify: boolean;
  plans: PlanRow[];
  contracts: ContractRow[];
}) {
  const { t, formatVND, formatKg } = useI18n();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [planTitle, setPlanTitle] = useState("");
  const [periodType, setPeriodType] = useState<"monthly" | "quarterly">("monthly");
  const [targetKg, setTargetKg] = useState("1000");
  const [budgetVnd, setBudgetVnd] = useState("10000000");
  const [contractTitle, setContractTitle] = useState("");
  const [contractKg, setContractKg] = useState("500");
  const [contractPrice, setContractPrice] = useState("4000");
  const [docRef, setDocRef] = useState("");

  return (
    <section className="space-y-4">
      <div className="split-row">
        <h2 className="text-xl font-semibold">{t("Kế hoạch thu mua & Hợp đồng B2B")}</h2>
        <a href={`/api/b2b/export?org=${orgId}`} className="ac-btn quiet">
          {t("Xuất CSV báo cáo tổ chức")}
        </a>
      </div>

      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}

      <div className="grid gap-4 md:grid-cols-2">
        <div className="surface space-y-3">
          <h3 className="font-semibold">{t("Kế hoạch thu mua")} ({plans.length})</h3>
          {plans.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("Chưa có kế hoạch thu mua.")}</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {plans.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 border-b pb-2 last:border-0">
                  <div>
                    <p className="font-medium">{p.title}</p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {p.period_start} → {p.period_end} · {formatKg(Number(p.target_kg), 0)} kg · {formatVND(Number(p.budget_limit_vnd))} · {p.status}
                    </p>
                  </div>
                  {canPlan && (p.status === "draft" || p.status === "pending_approval") && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={pending}
                      onClick={() =>
                        start(async () => {
                          const r = await approveProcurementPlan(p.id, slug);
                          setMsg(r.ok ? { kind: "success", text: t("Đã duyệt kế hoạch.") } : { kind: "error", text: r.error });
                          if (r.ok) router.refresh();
                        })
                      }
                    >
                      {t("Duyệt kế hoạch")}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {canPlan && (
            <details className="pt-2 text-sm">
              <summary className="cursor-pointer font-medium text-primary">{t("Tạo kế hoạch thu mua")}</summary>
              <form
                className="mt-2 space-y-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  start(async () => {
                    const today = new Date().toISOString().slice(0, 10);
                    const end = new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10);
                    const r = await createProcurementPlan({
                      orgId,
                      slug,
                      title: planTitle,
                      periodType,
                      periodStart: today,
                      periodEnd: end,
                      targetKg: Number(targetKg),
                      budgetLimitVnd: Number(budgetVnd),
                    });
                    setMsg(r.ok ? { kind: "success", text: t("Đã tạo kế hoạch thu mua.") } : { kind: "error", text: r.error });
                    if (r.ok) {
                      setPlanTitle("");
                      router.refresh();
                    }
                  });
                }}
              >
                <Input placeholder={t("Tên kế hoạch")} value={planTitle} onChange={(e) => setPlanTitle(e.target.value)} required minLength={3} />
                <div className="grid grid-cols-3 gap-2">
                  <Select aria-label={t("Chu kỳ")} value={periodType} onChange={(e) => setPeriodType(e.target.value as typeof periodType)}>
                    <option value="monthly">{t("Hàng tháng")}</option>
                    <option value="quarterly">{t("Hàng quý")}</option>
                  </Select>
                  <Input type="number" min={1} aria-label="kg" value={targetKg} onChange={(e) => setTargetKg(e.target.value)} required />
                  <Input type="number" min={0} step={100000} aria-label="VND" value={budgetVnd} onChange={(e) => setBudgetVnd(e.target.value)} required />
                </div>
                <Button type="submit" size="sm" disabled={pending}>{t("Lưu")}</Button>
              </form>
            </details>
          )}
        </div>

        <div className="surface space-y-3">
          <h3 className="font-semibold">{t("Hợp đồng cung ứng")} ({contracts.length})</h3>
          {contracts.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("Chưa có hợp đồng cung ứng.")}</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {contracts.map((c) => (
                <li key={c.id} className="border-b pb-2 last:border-0">
                  <p className="font-medium">{c.title} (v{c.version})</p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {formatKg(Number(c.total_quantity_kg), 0)} kg × {formatVND(Number(c.agreed_unit_price_vnd))} = {formatVND(Number(c.total_value_vnd))} · {c.status}
                  </p>
                </li>
              ))}
            </ul>
          )}
          {canPlan && (
            <details className="pt-2 text-sm">
              <summary className="cursor-pointer font-medium text-primary">{t("Tạo hợp đồng nháp")}</summary>
              <form
                className="mt-2 space-y-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  start(async () => {
                    const r = await createSupplyContract({
                      buyerOrgId: orgId,
                      slug,
                      title: contractTitle,
                      totalQuantityKg: Number(contractKg),
                      agreedUnitPriceVnd: Number(contractPrice),
                    });
                    setMsg(r.ok ? { kind: "success", text: t("Đã tạo hợp đồng nháp.") } : { kind: "error", text: r.error });
                    if (r.ok) {
                      setContractTitle("");
                      router.refresh();
                    }
                  });
                }}
              >
                <Input placeholder={t("Tên hợp đồng")} value={contractTitle} onChange={(e) => setContractTitle(e.target.value)} required minLength={3} />
                <div className="grid grid-cols-2 gap-2">
                  <Input type="number" min={1} aria-label="kg" value={contractKg} onChange={(e) => setContractKg(e.target.value)} required />
                  <Input type="number" min={1} step={100} aria-label="VND/kg" value={contractPrice} onChange={(e) => setContractPrice(e.target.value)} required />
                </div>
                <Button type="submit" size="sm" disabled={pending}>{t("Lưu")}</Button>
              </form>
            </details>
          )}
        </div>
      </div>

      {canVerify && (
        <details className="surface text-sm">
          <summary className="cursor-pointer font-semibold">{t("Nộp hồ sơ xác minh pháp nhân (riêng tư)")}</summary>
          <form
            className="mt-3 flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                const r = await submitOrgVerificationDocs({ orgId, slug, documentRef: docRef });
                setMsg(r.ok ? { kind: "success", text: t("Đã gửi hồ sơ xác minh.") } : { kind: "error", text: r.error });
                if (r.ok) {
                  setDocRef("");
                  router.refresh();
                }
              });
            }}
          >
            <div className="flex-1 space-y-1">
              <Label htmlFor={`verif-doc-${orgId}`}>{t("Mã tham chiếu hồ sơ / giấy phép (chỉ nội bộ xem)")}</Label>
              <Input id={`verif-doc-${orgId}`} value={docRef} onChange={(e) => setDocRef(e.target.value)} required minLength={4} maxLength={200} />
            </div>
            <Button type="submit" size="sm" disabled={pending}>{t("Gửi duyệt")}</Button>
          </form>
        </details>
      )}
    </section>
  );
}
