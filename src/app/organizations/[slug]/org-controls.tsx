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
} from "@/modules/organizations/actions";
import { INVITE_ROLES, ORG_ROLES, type OrgRole } from "@/modules/organizations/types";
import type { CsvPreviewResult } from "@/modules/organizations/csv";

const CSV_TEMPLATE = "title,price,unit,stock,region,min_order_qty,moisture_pct,packaging_type,harvest_window\nRơm cuộn khô,1800,kg,1000,Cần Thơ,50,12.5,Ép kiện 20kg,Đông Xuân";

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
