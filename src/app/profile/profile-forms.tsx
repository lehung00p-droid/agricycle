"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { changePassword, deleteAddress, deleteMyAccount, saveAddress, updateProfile } from "./actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert } from "@/components/ui/form";

type Msg = { kind: "success" | "error"; text: string } | null;

export function ProfileForm({ fullName, phone, hide }: { fullName: string; phone: string; hide: boolean }) {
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
          setMsg(r.ok ? { kind: "success", text: "Đã lưu hồ sơ." } : { kind: "error", text: r.error });
        });
      }}
    >
      <div className="space-y-1"><Label htmlFor="pf-name">Họ tên</Label><Input id="pf-name" value={name} onChange={(e) => setName(e.target.value)} required /></div>
      <div className="space-y-1"><Label htmlFor="pf-phone">Số điện thoại</Label><Input id="pf-phone" value={ph} onChange={(e) => setPh(e.target.value)} inputMode="tel" required /></div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={h} onChange={(e) => setH(e.target.checked)} /> Ẩn tên tôi trên bảng xếp hạng (hiển thị &quot;Ẩn danh&quot;)
      </label>
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      <Button type="submit" disabled={pending}>{pending ? "Đang lưu…" : "Lưu hồ sơ"}</Button>
    </form>
  );
}

export function PasswordForm() {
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
          setMsg(r.ok ? { kind: "success", text: "Đã đổi mật khẩu." } : { kind: "error", text: r.error });
          if (r.ok) setPw("");
        });
      }}
    >
      <div className="space-y-1">
        <Label htmlFor="pw-new">Mật khẩu mới</Label>
        <Input id="pw-new" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} required />
      </div>
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      <Button type="submit" variant="outline" disabled={pending}>Đổi mật khẩu</Button>
    </form>
  );
}

export type AddressRow = { id: string; full_name: string; phone: string; address_line: string; province: string | null; is_default: boolean };

export function AddressManager({ addresses }: { addresses: AddressRow[] }) {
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
      {addresses.length === 0 && <p className="text-sm text-muted-foreground">Chưa có địa chỉ nào.</p>}
      <ul className="space-y-2">
        {addresses.map((a) => (
          <li key={a.id} className="flex flex-wrap items-start justify-between gap-2 rounded-lg border p-3 text-sm">
            <div>
              <p className="font-medium">{a.full_name} · {a.phone} {a.is_default && <span className="ml-1 rounded bg-primary/10 px-1.5 py-0.5 text-xs text-primary">Mặc định</span>}</p>
              <p className="text-muted-foreground">{a.address_line}{a.province ? `, ${a.province}` : ""}</p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => open(a)}>Sửa</Button>
              <Button
                size="sm"
                variant="destructive"
                disabled={pending}
                onClick={() => {
                  if (!window.confirm("Xóa địa chỉ này?")) return;
                  start(async () => {
                    const r = await deleteAddress(a.id);
                    if (!r.ok) setMsg({ kind: "error", text: r.error });
                    else router.refresh();
                  });
                }}
              >
                Xóa
              </Button>
            </div>
          </li>
        ))}
      </ul>
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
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
          <Input aria-label="Họ tên người nhận" placeholder="Họ tên người nhận" value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} required />
          <Input aria-label="Số điện thoại" placeholder="Số điện thoại" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} required />
          <Input aria-label="Địa chỉ" placeholder="Số nhà, đường, phường/xã, quận/huyện" value={f.addressLine} onChange={(e) => setF({ ...f, addressLine: e.target.value })} required />
          <Input aria-label="Tỉnh/Thành" placeholder="Tỉnh/Thành phố" value={f.province} onChange={(e) => setF({ ...f, province: e.target.value })} />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.isDefault} onChange={(e) => setF({ ...f, isDefault: e.target.checked })} /> Đặt làm mặc định</label>
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={pending}>Lưu địa chỉ</Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(null)}>Hủy</Button>
          </div>
        </form>
      ) : (
        <Button size="sm" variant="outline" onClick={() => open("new")}>+ Thêm địa chỉ</Button>
      )}
    </div>
  );
}

export function DeleteAccount() {
  const router = useRouter();
  const [msg, setMsg] = useState<Msg>(null);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-2">
      <p className="text-sm text-muted-foreground">
        Tài khoản sẽ bị khóa. Tên, số điện thoại, liên kết ảnh đại diện, địa chỉ và ghi chú giao hàng của bạn sẽ được xóa khỏi hồ sơ và đơn mua. Lịch sử giao dịch được giữ để đối soát. Thao tác này chưa xóa danh tính đăng nhập hoặc tệp đã tải lên. Hành động này không thể hoàn tác.
      </p>
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      <Button
        variant="destructive"
        disabled={pending}
        onClick={() => {
          if (!window.confirm("Bạn chắc chắn muốn xóa tài khoản? Không thể hoàn tác.")) return;
          start(async () => {
            const r = await deleteMyAccount();
            if (!r.ok) setMsg({ kind: "error", text: r.error });
            else router.push("/");
          });
        }}
      >
        Xóa tài khoản
      </Button>
    </div>
  );
}
