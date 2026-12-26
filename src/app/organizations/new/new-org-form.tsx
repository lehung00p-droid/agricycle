"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, Select, Textarea } from "@/components/ui/form";
import { useI18n } from "@/lib/i18n/client";
import { createOrganization } from "@/modules/organizations/actions";
import { ORG_TYPES } from "@/modules/organizations/types";

export function NewOrgForm() {
  const { t } = useI18n();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [slug, setSlug] = useState("");

  const typeLabel: Record<(typeof ORG_TYPES)[number], string> = {
    cooperative: t("Hợp tác xã"),
    agribusiness: t("Doanh nghiệp nông nghiệp"),
    processing_plant: t("Nhà máy chế biến"),
    buyer_enterprise: t("Doanh nghiệp thu mua"),
    supplier_enterprise: t("Nhà cung cấp"),
    logistics_partner: t("Đơn vị vận chuyển"),
  };

  const toSlug = (s: string) =>
    s
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 80);

  return (
    <form
      className="surface max-w-2xl space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        setError("");
        const fd = new FormData(e.currentTarget);
        start(async () => {
          const res = await createOrganization({
            name: String(fd.get("name") ?? ""),
            slug: String(fd.get("slug") ?? ""),
            orgType: String(fd.get("orgType") ?? "cooperative"),
            taxCode: String(fd.get("taxCode") ?? ""),
            region: String(fd.get("region") ?? ""),
            description: String(fd.get("description") ?? ""),
          });
          if (!res.ok) {
            setError(res.error);
            return;
          }
          router.push(`/organizations/${res.data!.slug}`);
          router.refresh();
        });
      }}
    >
      <div className="space-y-2">
        <Label htmlFor="org-name">{t("Tên tổ chức")}</Label>
        <Input id="org-name" name="name" required maxLength={120} onChange={(e) => { if (!slug) setSlug(toSlug(e.target.value)); }} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="org-slug">Slug URL</Label>
          <Input id="org-slug" name="slug" required maxLength={80} value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase())} placeholder="htx-lua-xanh" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="org-type">{t("Loại hình tổ chức")}</Label>
          <Select id="org-type" name="orgType" defaultValue="cooperative">
            {ORG_TYPES.map((k) => (
              <option key={k} value={k}>
                {typeLabel[k]}
              </option>
            ))}
          </Select>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="org-tax">{t("Mã số thuế")}</Label>
          <Input id="org-tax" name="taxCode" maxLength={40} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="org-region">{t("Khu vực")}</Label>
          <Input id="org-region" name="region" maxLength={100} />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="org-desc">{t("Mô tả")}</Label>
        <Textarea id="org-desc" name="description" maxLength={2000} />
      </div>
      {error && <Alert kind="error">{error}</Alert>}
      <button type="submit" className="ac-btn" disabled={pending}>
        {pending ? t("Đang lưu...") : t("Tạo tổ chức")}
      </button>
    </form>
  );
}
