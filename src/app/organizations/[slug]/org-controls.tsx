"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Upload, UserPlus, CheckCircle2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, Select, Textarea } from "@/components/ui/form";
import { useI18n } from "@/lib/i18n/client";
import { useToast } from "@/components/ui/toast";
import {
  acceptOrgInvite,
  changeOrgMemberRole,
  importCsvListings,
  inviteOrgMember,
  previewCsvListings,
  removeOrgMember,
  requestOrgVerification,
  updateOrganization,
} from "@/modules/organizations/actions";
import { INVITE_ROLES, ORG_ROLES, type OrgRole } from "@/modules/organizations/types";
import type { CsvPreviewResult } from "@/modules/organizations/csv";

const CSV_TEMPLATE = "title,price,unit,stock,region,min_order_qty,moisture_pct,packaging_type,harvest_window,status,bulk_tiers\nVỏ xoài phơi khô cắt nhỏ,4500,kg,120,Khánh Hòa,10,15,Bao PP 15kg,Vụ xoài chính,active,50:3800";

export function OrgEditForm({
  orgId,
  slug,
  initial,
}: {
  orgId: string;
  slug: string;
  initial: { name: string; taxCode: string; region: string; description: string };
}) {
  const { t } = useI18n();
  const toast = useToast();
  const router = useRouter();
  const [name, setName] = useState(initial.name);
  const [taxCode, setTaxCode] = useState(initial.taxCode);
  const [region, setRegion] = useState(initial.region);
  const [description, setDescription] = useState(initial.description);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        setError("");
        start(async () => {
          const res = await updateOrganization({ orgId, name, taxCode, region, description }, slug);
          if (!res.ok) {
            setError(res.error);
            return;
          }
          toast(t("Đã cập nhật hồ sơ tổ chức."));
          router.refresh();
        });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="org-edit-name">{t("Tên tổ chức")}</Label>
          <Input id="org-edit-name" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={120} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="org-edit-tax">{t("Mã số thuế")}</Label>
          <Input id="org-edit-tax" value={taxCode} onChange={(e) => setTaxCode(e.target.value)} maxLength={40} />
        </div>
      </div>
      <div className="space-y-1">
        <Label htmlFor="org-edit-region">{t("Khu vực")}</Label>
        <Input id="org-edit-region" value={region} onChange={(e) => setRegion(e.target.value)} maxLength={100} />
      </div>
      <div className="space-y-1">
        <Label htmlFor="org-edit-desc">{t("Mô tả")}</Label>
        <Textarea id="org-edit-desc" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} />
      </div>
      {error && <Alert kind="error">{error}</Alert>}
      <button type="submit" className="ac-btn" disabled={pending}>
        {pending ? t("Đang lưu...") : t("Lưu thay đổi")}
      </button>
    </form>
  );
}

export function OrgVerificationButton({ orgId, slug }: { orgId: string; slug: string }) {
  const { t } = useI18n();
  const toast = useToast();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className="ac-btn quiet"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await requestOrgVerification(orgId, slug);
          toast(res.ok ? t("Đã gửi yêu cầu xác minh.") : res.error);
          if (res.ok) router.refresh();
        })
      }
    >
      <CheckCircle2 />
      {t("Yêu cầu xác minh")}
    </button>
  );
}

export function OrgInviteForm({ orgId, slug }: { orgId: string; slug: string }) {
  const { t } = useI18n();
  const toast = useToast();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        setError("");
        setToken("");
        const fd = new FormData(e.currentTarget);
        start(async () => {
          const res = await inviteOrgMember(
            { orgId, email: String(fd.get("email") ?? ""), role: String(fd.get("role") ?? "member") },
            slug
          );
          if (!res.ok) {
            setError(res.error);
            return;
          }
          setToken(res.data!.token);
          toast(t("Đã tạo mã mời thành viên."));
          router.refresh();
        });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <Input name="email" type="email" required placeholder="member@example.com" aria-label="Email" />
        <Select name="role" defaultValue="member" aria-label={t("Vai trò")}>
          {INVITE_ROLES.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </Select>
        <button type="submit" className="ac-btn" disabled={pending}>
          <UserPlus />
          {t("Mời thành viên")}
        </button>
      </div>
      {error && <Alert kind="error">{error}</Alert>}
      {token && (
        <Alert kind="success">
          {t("Mã mời (chỉ hiển thị một lần)")}: <code className="break-all font-mono">{token}</code>
        </Alert>
      )}
    </form>
  );
}

export function AcceptInviteForm() {
  const { t } = useI18n();
  const toast = useToast();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <form
      className="flex flex-wrap gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        setError("");
        const token = String(new FormData(e.currentTarget).get("token") ?? "");
        start(async () => {
          const res = await acceptOrgInvite(token);
          if (!res.ok) {
            setError(res.error);
            return;
          }
          toast(t("Đã tham gia tổ chức."));
          router.refresh();
        });
      }}
    >
      <Input name="token" required placeholder={t("Dán mã mời thành viên")} className="flex-1" />
      <button type="submit" className="ac-btn quiet" disabled={pending}>
        {t("Tham gia")}
      </button>
      {error && <p className="w-full text-sm text-destructive">{error}</p>}
    </form>
  );
}

export function MemberRoleControls({
  orgId,
  slug,
  userId,
  currentRole,
}: {
  orgId: string;
  slug: string;
  userId: string;
  currentRole: OrgRole;
}) {
  const { t } = useI18n();
  const toast = useToast();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select
        value={currentRole}
        disabled={pending}
        aria-label={t("Vai trò")}
        className="w-auto"
        onChange={(e) =>
          start(async () => {
            const res = await changeOrgMemberRole({ orgId, userId, role: e.target.value }, slug);
            toast(res.ok ? t("Đã lưu.") : res.error);
            if (res.ok) router.refresh();
          })
        }
      >
        {ORG_ROLES.map((r) => (
          <option key={r} value={r}>
            {r}
          </option>
        ))}
      </Select>
      <button
        type="button"
        className="ac-btn quiet"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await removeOrgMember(orgId, userId, slug);
            toast(res.ok ? t("Đã xóa thành viên.") : res.error);
            if (res.ok) router.refresh();
          })
        }
      >
        {t("Xóa")}
      </button>
    </div>
  );
}

export function BulkCsvImporter({ orgId, slug }: { orgId: string; slug: string }) {
  const { t } = useI18n();
  const toast = useToast();
  const router = useRouter();
  const [csv, setCsv] = useState(CSV_TEMPLATE);
  const [preview, setPreview] = useState<CsvPreviewResult | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="bulk-csv">{t("Dữ liệu CSV (tối đa 50 dòng)")}</Label>
        <Textarea id="bulk-csv" rows={6} className="font-mono text-xs" value={csv} onChange={(e) => setCsv(e.target.value)} />
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="ac-btn quiet"
          disabled={pending}
          onClick={() =>
            start(async () => {
              setError("");
              setPreview(await previewCsvListings(csv));
            })
          }
        >
          {t("Xem trước")}
        </button>
        <button
          type="button"
          className="ac-btn"
          disabled={pending || !preview || preview.errors.length > 0 || preview.validRows.length === 0}
          onClick={() =>
            start(async () => {
              setError("");
              const res = await importCsvListings(orgId, slug, csv);
              if (!res.ok) {
                setError(res.error);
                return;
              }
              toast(`${t("Đã nhập")} ${res.data!.count} ${t("Tin đăng")}`);
              setPreview(null);
              router.refresh();
            })
          }
        >
          <Upload />
          {t("Nhập hàng loạt")}
        </button>
      </div>
      {error && <Alert kind="error">{error}</Alert>}
      {preview && (
        <div className="space-y-2 rounded-xl border p-4 text-sm">
          <p className="font-semibold">
            {preview.validRows.length}/{preview.totalRows} {t("dòng hợp lệ")}
          </p>
          <p className="text-xs text-muted-foreground">
            {t("Sẽ công khai")} {preview.activeCount} {t("tin")} · {t("Lưu ẩn")} {preview.hiddenCount} {t("tin")}
          </p>
          {preview.unsupportedColumns.length > 0 && (
            <Alert kind="error">
              {t("Cột không được hỗ trợ")}: {preview.unsupportedColumns.join(", ")}
            </Alert>
          )}
          {preview.errors.length > 0 && (
            <ul className="list-disc space-y-1 pl-5 text-destructive">
              {preview.errors.map((err, i) => (
                <li key={i}>
                  Line {err.line}: {err.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
