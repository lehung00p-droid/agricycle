"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, Select } from "@/components/ui/form";
import { useI18n } from "@/lib/i18n/client";
import { useToast } from "@/components/ui/toast";
import { appendCustodyEvent, createMaterialBatch } from "@/modules/passport/actions";
import type { Category } from "@/lib/types";

export function NewBatchForm({ categories }: { categories: Category[] }) {
  const { t } = useI18n();
  const toast = useToast();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <form
      className="surface space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        setError("");
        const fd = new FormData(e.currentTarget);
        start(async () => {
          const res = await createMaterialBatch({
            originRegion: String(fd.get("originRegion") ?? ""),
            harvestDate: String(fd.get("harvestDate") ?? ""),
            quantityKg: fd.get("quantityKg"),
            categoryId: String(fd.get("categoryId") ?? "") || null,
            moisturePct: fd.get("moisturePct"),
            qualityGrade: String(fd.get("qualityGrade") ?? ""),
            reusePathway: String(fd.get("reusePathway") ?? ""),
          });
          if (!res.ok) {
            setError(res.error);
            return;
          }
          toast(`${t("Đã tạo lô nguyên liệu")}: ${res.data!.batchCode}`);
          (e.target as HTMLFormElement).reset();
          router.refresh();
        });
      }}
    >
      <h2 className="text-lg font-semibold">{t("Tạo lô nguyên liệu & hộ chiếu QR")}</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="space-y-1">
          <Label htmlFor="bat-region">{t("Vùng xuất xứ")}</Label>
          <Input id="bat-region" name="originRegion" required />
        </div>
        <div className="space-y-1">
          <Label htmlFor="bat-date">{t("Ngày thu hoạch")}</Label>
          <Input id="bat-date" name="harvestDate" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="bat-qty">{t("Khối lượng (kg)")}</Label>
          <Input id="bat-qty" name="quantityKg" type="number" min={1} step="0.1" required />
        </div>
        <div className="space-y-1">
          <Label htmlFor="bat-cat">{t("Danh mục")}</Label>
          <Select id="bat-cat" name="categoryId">
            <option value="">{t("Mọi danh mục")}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="bat-moist">{t("Độ ẩm")}</Label>
          <Input id="bat-moist" name="moisturePct" type="number" min={0} max={100} step="0.1" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="bat-reuse">{t("Hướng tái sử dụng")}</Label>
          <Input id="bat-reuse" name="reusePathway" placeholder="Biochar / Viên nén sinh khối" />
        </div>
      </div>
      {error && <Alert kind="error">{error}</Alert>}
      <button type="submit" className="ac-btn" disabled={pending}>
        {t("Tạo lô & mã QR")}
      </button>
    </form>
  );
}

export function AppendEventForm({ batchId }: { batchId: string }) {
  const { t } = useI18n();
  const toast = useToast();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <form
      className="flex flex-wrap gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          const res = await appendCustodyEvent({
            batchId,
            eventType: String(fd.get("eventType") ?? "quality_checked"),
            locationRegion: String(fd.get("locationRegion") ?? ""),
            note: String(fd.get("note") ?? ""),
          });
          toast(res.ok ? t("Đã ghi nhận mốc hành trình.") : res.error);
          if (res.ok) router.refresh();
        });
      }}
    >
      <Select name="eventType" className="w-auto" aria-label={t("Mốc sự kiện")}>
        <option value="quality_checked">quality_checked</option>
        <option value="dispatched">dispatched</option>
        <option value="delivered">delivered</option>
        <option value="processed">processed</option>
      </Select>
      <Input name="locationRegion" placeholder={t("Khu vực")} className="w-auto flex-1" />
      <button type="submit" className="ac-btn quiet" disabled={pending}>
        {t("Ghi mốc")}
      </button>
    </form>
  );
}
