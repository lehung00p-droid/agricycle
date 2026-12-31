"use client";
import {useI18n} from "@/lib/i18n/client";
import type { Message } from "@/lib/i18n";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { changePassword, deleteAddress, deleteMyAccount, saveAddress, submitPrivacyRequest, updateProfile } from "./actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, Select, Textarea } from "@/components/ui/form";

type Msg = { kind: "success" | "error"; text: string } | null;

export function ProfileForm({ fullName, phone, hide }: { fullName: string; phone: string; hide: boolean }) {
  const {t:tr,label}=useI18n();

  const [name, setName] = useState(fullName);
  const [ph, setPh] = useState(phone);
  const [h, setH] = useState(hide);
  const [msg, setMsg] = useState<Msg>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await updateProfile({ fullName: name, phone: ph, hideOnLeaderboard: h });
          setMsg(r.ok ? { kind: "success", text: tr("Đã lưu hồ sơ.") } : { kind: "error", text: r.error });
        });
      }}
    >
      <div className="space-y-1"><Label htmlFor="pf-name">{tr("Họ tên")}</Label><Input id="pf-name" value={name} onChange={(e) => setName(e.target.value)} required /></div>
      <div className="space-y-1"><Label htmlFor="pf-phone">{tr("Số điện thoại")}</Label><Input id="pf-phone" value={ph} onChange={(e) => setPh(e.target.value)} inputMode="tel" required /></div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={h} onChange={(e) => setH(e.target.checked)} /> {tr("Ẩn tên tôi trên bảng xếp hạng (hiển thị \"Ẩn danh\")")}
      </label>
      {msg && <Alert kind={msg.kind}>{label(String(msg.text ?? ""))}</Alert>}
      <Button type="submit" disabled={pending}>{pending ? tr("Đang lưu…") : tr("Lưu hồ sơ")}</Button>
    </form>
  );
}

export function PasswordForm() {
  const {t:tr,label}=useI18n();

  const [pw, setPw] = useState("");
  const [msg, setMsg] = useState<Msg>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await changePassword(pw);
          setMsg(r.ok ? { kind: "success", text: tr("Đã đổi mật khẩu.") } : { kind: "error", text: r.error });
          if (r.ok) setPw("");
        });
      }}
    >
      <div className="space-y-1">
        <Label htmlFor="pw-new">{tr("Mật khẩu mới")}</Label>
        <Input id="pw-new" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} required />
      </div>
      {msg && <Alert kind={msg.kind}>{label(String(msg.text ?? ""))}</Alert>}
      <Button type="submit" variant="outline" disabled={pending}>{tr("Đổi mật khẩu")}</Button>
    </form>
  );
}

export type AddressRow = { id: string; full_name: string; phone: string; address_line: string; province: string | null; is_default: boolean };

export function AddressManager({ addresses }: { addresses: AddressRow[] }) {
  const {t:tr,label}=useI18n();

  const router = useRouter();
  const [editing, setEditing] = useState<AddressRow | "new" | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const [pending, start] = useTransition();
  const [f, setF] = useState({ fullName: "", phone: "", addressLine: "", province: "", isDefault: false });

  function open(a: AddressRow | "new") {
    setEditing(a);
    setMsg(null);
    setF(a === "new" ? { fullName: "", phone: "", addressLine: "", province: "", isDefault: addresses.length === 0 } : { fullName: a.full_name, phone: a.phone, addressLine: a.address_line, province: a.province ?? "", isDefault: a.is_default });
  }

  return (
    <div className="space-y-3">
      {addresses.length === 0 && <p className="text-sm text-muted-foreground">{tr("Chưa có địa chỉ nào.")}</p>}
      <ul className="space-y-2">
        {addresses.map((a) => (
          <li key={a.id} className="flex flex-wrap items-start justify-between gap-2 rounded-lg border p-3 text-sm">
            <div>
              <p className="font-medium">{a.full_name} · {a.phone} {a.is_default && <span className="ml-1 rounded bg-primary/10 px-1.5 py-0.5 text-xs text-primary">{tr("Mặc định")}</span>}</p>
              <p className="text-muted-foreground">{a.address_line}{a.province ? `, ${a.province}` : ""}</p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => open(a)}>{tr("Sửa")}</Button>
              <Button
                size="sm"
                variant="destructive"
                disabled={pending}
                onClick={() => {
                  if (!window.confirm(tr("Xóa địa chỉ này?"))) return;
                  start(async () => {
                    const r = await deleteAddress(a.id);
                    if (!r.ok) setMsg({ kind: "error", text: r.error });
                    else router.refresh();
                  });
                }}
              >
                {tr("Xóa")}
              </Button>
            </div>
          </li>
        ))}
      </ul>
      {msg && <Alert kind={msg.kind}>{label(String(msg.text ?? ""))}</Alert>}
      {editing ? (
        <form
          className="space-y-2 rounded-lg border p-3"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const r = await saveAddress(f, editing === "new" ? undefined : editing.id);
              if (!r.ok) setMsg({ kind: "error", text: r.error });
              else {
                setEditing(null);
                router.refresh();
              }
            });
          }}
        >
          <Input aria-label={tr("Họ tên người nhận")} placeholder={tr("Họ tên người nhận")} value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} required />
          <Input aria-label={tr("Số điện thoại")} placeholder={tr("Số điện thoại")} inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} required />
          <Input aria-label={tr("Địa chỉ")} placeholder={tr("Số nhà, đường, phường/xã, quận/huyện")} value={f.addressLine} onChange={(e) => setF({ ...f, addressLine: e.target.value })} required />
          <Input aria-label={tr("Tỉnh/Thành")} placeholder={tr("Tỉnh/Thành phố")} value={f.province} onChange={(e) => setF({ ...f, province: e.target.value })} />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.isDefault} onChange={(e) => setF({ ...f, isDefault: e.target.checked })} /> {tr("Đặt làm mặc định")}</label>
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={pending}>{tr("Lưu địa chỉ")}</Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(null)}>{tr("Hủy")}</Button>
          </div>
        </form>
      ) : (
        <Button size="sm" variant="outline" onClick={() => open("new")}>{tr("+ Thêm địa chỉ")}</Button>
      )}
    </div>
  );
}

export type PrivacyRequestRow = {
  id: string;
  request_type: string;
  status: string;
  details: string | null;
  due_ack_at: string;
  due_complete_at: string;
  created_at: string;
};

const PRIVACY_TYPE_LABELS: Record<string, Message> = {
  access: "Truy cập / xem dữ liệu",
  export: "Xuất bản sao dữ liệu",
  rectify: "Chỉnh sửa dữ liệu",
  restrict: "Hạn chế xử lý",
  object: "Phản đối xử lý",
  delete: "Yêu cầu xóa dữ liệu",
  withdraw_consent: "Rút lại sự đồng ý",
};

export function PrivacyRequestsPanel({
  consentVersion,
  consentAt,
  requests,
}: {
  consentVersion: string | null;
  consentAt: string | null;
  requests: PrivacyRequestRow[];
}) {
  const { t: tr, formatDate } = useI18n();
  const router = useRouter();
  const [reqType, setReqType] = useState("access");
  const [details, setDetails] = useState("");
  const [msg, setMsg] = useState<Msg>(null);
  const [pending, start] = useTransition();

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        {tr("Phiên bản chính sách đã chấp thuận")}:{" "}
        <strong>{consentVersion ?? tr("Chưa ghi nhận phiên bản")}</strong>
        {consentAt ? ` · ${formatDate(consentAt)}` : ""}
      </p>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          setMsg(null);
          start(async () => {
            const r = await submitPrivacyRequest({ requestType: reqType, details });
            if (!r.ok) {
              setMsg({ kind: "error", text: r.error });
              return;
            }
            setDetails("");
            setMsg({ kind: "success", text: tr("Đã gửi yêu cầu quyền dữ liệu. Mốc phản hồi tham khảo: 02 ngày làm việc.") });
            router.refresh();
          });
        }}
      >
        <div className="space-y-1">
          <Label htmlFor="pr-type">{tr("Loại yêu cầu dữ liệu cá nhân")}</Label>
          <Select id="pr-type" value={reqType} onChange={(e) => setReqType(e.target.value)}>
            {Object.entries(PRIVACY_TYPE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>{tr(v)}</option>
            ))}
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="pr-details">{tr("Nội dung chi tiết (tùy chọn)")}</Label>
          <Textarea id="pr-details" value={details} onChange={(e) => setDetails(e.target.value)} maxLength={2000} />
        </div>
        {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
        <Button type="submit" variant="outline" disabled={pending}>
          {pending ? tr("Đang gửi...") : tr("Gửi yêu cầu quyền dữ liệu")}
        </Button>
      </form>
      {requests.length > 0 && (
        <ul className="space-y-2 text-sm">
          {requests.map((r) => (
            <li key={r.id} className="rounded-lg border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong>{tr(PRIVACY_TYPE_LABELS[r.request_type] ?? r.request_type)}</strong>
                <span className="text-xs font-medium text-muted-foreground">{r.status}</span>
              </div>
              {r.details && <p className="mt-1 text-muted-foreground">{r.details}</p>}
              <p className="mt-1 text-xs text-muted-foreground">
                {tr("Gửi lúc")}: {formatDate(r.created_at)} · {tr("Hạn xử lý")}: {formatDate(r.due_complete_at)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function DeleteAccount() {
  const {t:tr,label}=useI18n();

  const router = useRouter();
  const [msg, setMsg] = useState<Msg>(null);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-2">
      <p className="text-sm text-muted-foreground">
        {tr("Tài khoản sẽ bị khóa. Tên, số điện thoại, liên kết ảnh đại diện, địa chỉ và ghi chú giao hàng của bạn sẽ được xóa khỏi hồ sơ và đơn mua. Lịch sử giao dịch được giữ để đối soát. Thao tác này chưa xóa danh tính đăng nhập hoặc tệp đã tải lên. Hành động này không thể hoàn tác.")}
      </p>
      {msg && <Alert kind={msg.kind}>{label(String(msg.text ?? ""))}</Alert>}
      <Button
        variant="destructive"
        disabled={pending}
        onClick={() => {
          if (!window.confirm(tr("Bạn chắc chắn muốn xóa tài khoản? Không thể hoàn tác."))) return;
          start(async () => {
            const r = await deleteMyAccount();
            if (!r.ok) setMsg({ kind: "error", text: r.error });
            else router.push("/");
          });
        }}
      >
        {tr("Xóa tài khoản")}
      </Button>
    </div>
  );
}
