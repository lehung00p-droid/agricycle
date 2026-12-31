"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, Select, Textarea } from "@/components/ui/form";
import { useI18n } from "@/lib/i18n/client";
import { createBuyerDemand } from "@/modules/rfq/actions";
import type { Category } from "@/lib/types";

export function DemandForm({ categories }: { categories: Category[] }) {
  const { t } = useI18n();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");

  return (
    <form
      className="surface space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        setError("");
        const fd = new FormData(e.currentTarget);
        start(async () => {
          const res = await createBuyerDemand({
            title: String(fd.get("title") ?? ""),
            categoryId: String(fd.get("categoryId") ?? "") || null,
            quantityKg: fd.get("quantityKg"),
            maxMoisturePct: fd.get("maxMoisturePct"),
            targetPricePerKg: fd.get("targetPricePerKg"),
            deliveryRegion: String(fd.get("deliveryRegion") ?? ""),
            neededBy: String(fd.get("neededBy") ?? ""),
            visibility: String(fd.get("visibility") ?? "public") === "private" ? "private" : "public",
            description: String(fd.get("description") ?? ""),
          });
          if (!res.ok) {
            setError(res.error);
            return;
          }
          (e.target as HTMLFormElement).reset();
          router.refresh();
        });
      }}
    >
      <h2 className="text-lg font-semibold">{t("Đăng nhu cầu thu mua")}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1 sm:col-span-2">
          <Label htmlFor="dem-title">{t("Tên nhu cầu")}</Label>
          <Input id="dem-title" name="title" required maxLength={150} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="dem-cat">{t("Danh mục")}</Label>
          <Select id="dem-cat" name="categoryId">
            <option value="">{t("Mọi danh mục")}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="dem-qty">{t("Khối lượng cần (kg)")}</Label>
          <Input id="dem-qty" name="quantityKg" type="number" min={1} step="any" required />
        </div>
        <div className="space-y-1">
          <Label htmlFor="dem-moisture">{t("Độ ẩm tối đa (%)")}</Label>
          <Input id="dem-moisture" name="maxMoisturePct" type="number" min={0} max={100} step="0.1" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="dem-price">{t("Giá mục tiêu (₫/kg)")}</Label>
          <Input id="dem-price" name="targetPricePerKg" type="number" min={1} step={1} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="dem-region">{t("Khu vực")}</Label>
          <Input id="dem-region" name="deliveryRegion" maxLength={100} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="dem-date">{t("Hạn giao hàng")}</Label>
          <Input id="dem-date" name="neededBy" type="date" />
        </div>
        <div className="space-y-1 sm:col-span-2">
          <Label htmlFor="dem-visibility">{t("Phạm vi hiển thị")}</Label>
          <Select id="dem-visibility" name="visibility" defaultValue="public">
            <option value="public">{t("Công khai (hiện trên chợ và thống kê AI)")}</option>
            <option value="private">{t("Riêng tư (chỉ mình tôi và quản trị viên)")}</option>
          </Select>
        </div>
      </div>
      <div className="space-y-1">
        <Label htmlFor="dem-desc">{t("Mô tả")}</Label>
        <Textarea id="dem-desc" name="description" maxLength={3000} />
      </div>
      {error && <Alert kind="error">{error}</Alert>}
      <button type="submit" className="ac-btn" disabled={pending}>
        {pending ? t("Đang lưu...") : t("Đăng nhu cầu")}
      </button>
    </form>
  );
}
