"use client";
import {useI18n} from "@/lib/i18n/client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { resolveReport, saveCategory, setListingStatus, setUserLocked } from "./actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/form";
import type { ActionResult } from "@/lib/action-result";

function useRun() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<ActionResult>, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    start(async () => {
      const r = await fn();
      if (!r.ok) setError(r.error);
      else { setError(null); router.refresh(); }
    });
  };
  return { pending, error, run };
}

export function UserLockButton({ userId, locked }: { userId: string; locked: boolean }) {
  const {t:tr}=useI18n();

  const { pending, error, run } = useRun();
  return (
    <div>
      <Button size="sm" variant={locked ? "outline" : "destructive"} disabled={pending} onClick={() => run(() => setUserLocked(userId, !locked), locked ? undefined : tr("Khóa tài khoản này?"))}>
        {locked ? tr("Mở khóa") : tr("Khóa")}
      </Button>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

export function ListingBlockButton({ listingId, blocked }: { listingId: string; blocked: boolean }) {
  const {t:tr}=useI18n();

  const { pending, error, run } = useRun();
  return (
    <div>
      <Button size="sm" variant={blocked ? "outline" : "destructive"} disabled={pending} onClick={() => run(() => setListingStatus(listingId, blocked ? "active" : "blocked"), blocked ? undefined : tr("Chặn tin đăng này?"))}>
        {blocked ? tr("Bỏ chặn") : tr("Chặn tin")}
      </Button>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

export function ReportButtons({ reportId, hasListing }: { reportId: string; hasListing: boolean }) {
  const {t:tr}=useI18n();

  const { pending, error, run } = useRun();
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap gap-2">
        {hasListing && (
          <Button size="sm" variant="destructive" disabled={pending} onClick={() => run(() => resolveReport(reportId, "resolved", true), tr("Chặn tin bị báo cáo và đóng báo cáo?"))}>
            {tr("Chặn tin & đóng")}
          </Button>
        )}
        <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => resolveReport(reportId, "resolved"))}>{tr("Đã xử lý")}</Button>
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => resolveReport(reportId, "dismissed"))}>{tr("Bỏ qua")}</Button>
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

export type CategoryRow = { id: string; name: string; slug: string; description: string | null; co2e_factor_kg_per_kg: number; weight_per_unit_kg: Record<string, number>; is_active: boolean };

export function CategoryForm({ category }: { category?: CategoryRow }) {
  const {t:tr}=useI18n();

  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [f, setF] = useState({
    name: category?.name ?? "",
    slug: category?.slug ?? "",
    description: category?.description ?? "",
    co2eFactor: String(category?.co2e_factor_kg_per_kg ?? "0.2"),
    weights: JSON.stringify(category?.weight_per_unit_kg ?? { kg: 1, "tấn": 1000 }),
    isActive: category?.is_active ?? true,
  });
  return (
    <form
      className="grid gap-2 rounded-lg border p-3 md:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        let weights: unknown;
        try { weights = JSON.parse(f.weights); } catch { setOk(false); setMsg(tr("Quy đổi đơn vị phải là JSON, ví dụ {\"kg\":1,\"tấn\":1000}")); return; }
        start(async () => {
          const r = await saveCategory({ ...f, weights }, category?.id);
          setOk(r.ok);
          setMsg(r.ok ? tr("Đã lưu.") : r.error);
          if (r.ok) router.refresh();
        });
      }}
    >
      <Input aria-label={tr("Tên")} placeholder={tr("Tên")} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required />
      <Input aria-label="Slug" placeholder="slug-khong-dau" value={f.slug} onChange={(e) => setF({ ...f, slug: e.target.value })} required />
      <Input aria-label={tr("Hệ số CO₂e")} placeholder={tr("Hệ số kg CO₂e/kg")} inputMode="decimal" value={f.co2eFactor} onChange={(e) => setF({ ...f, co2eFactor: e.target.value })} required />
      <Input aria-label={tr("Mô tả")} placeholder={tr("Mô tả")} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
      <Input className="md:col-span-2" aria-label={tr("Quy đổi đơn vị (JSON)")} value={f.weights} onChange={(e) => setF({ ...f, weights: e.target.value })} />
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.isActive} onChange={(e) => setF({ ...f, isActive: e.target.checked })} /> {tr("Đang hoạt động")}</label>
      <Button type="submit" size="sm" disabled={pending}>{category ? tr("Cập nhật") : tr("Thêm danh mục")}</Button>
      {msg && <div className="md:col-span-2"><Alert kind={ok ? "success" : "error"}>{msg}</Alert></div>}
    </form>
  );
}
