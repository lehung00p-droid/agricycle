"use client";
import {useI18n} from "@/lib/i18n/client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { registerSchema, firstError } from "@/lib/validation";
import { AuthShell } from "@/components/auth-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, Select } from "@/components/ui/form";

export function RegisterForm() {
  const {t:tr}=useI18n();

  const router = useRouter();
  const [role, setRole] = useState<"buyer" | "farmer">("buyer");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = registerSchema.safeParse({ role, fullName, phone, email, password, consent });
    if (!parsed.success) {
      setError(firstError(parsed.error));
      return;
    }
    setLoading(true);
    try {
      const supabase = createClient();
      const v = parsed.data;
      const { data, error: err } = await supabase.auth.signUp({
        email: v.email,
        password: v.password,
        options: {
          data: { full_name: v.fullName, phone: v.phone, role: v.role, consent: "true" },
          emailRedirectTo: `${window.location.origin}/auth/callback?next=/dashboard`,
        },
      });
      if (err) {
        setError(tr("Không thể xác thực. Kiểm tra thông tin và thử lại."));
        return;
      }
      sessionStorage.setItem("agricycle:pending-email", v.email);
      if (data.session) {
        router.push("/dashboard");
        router.refresh();
      } else {
        router.push("/auth/verify");
      }
    } catch {
      setError(tr("Không thể kết nối máy chủ. Vui lòng thử lại sau."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell title={tr("Tạo tài khoản AgriCycle")} description={tr("Miễn phí, mất chưa đến một phút")}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
        <div className="flex flex-col gap-2">
          <Label htmlFor="role">{tr("Bạn là")}</Label>
          <Select id="role" value={role} onChange={(e) => setRole(e.target.value as "buyer" | "farmer")}>
            <option value="buyer">{tr("Người mua (thu mua phụ phẩm)")}</option>
            <option value="farmer">{tr("Nông dân (bán phụ phẩm)")}</option>
          </Select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="fullName">{tr("Họ tên")}</Label>
          <Input id="fullName" autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} required placeholder={tr("Nguyễn Văn A")} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="phone">{tr("Số điện thoại")}</Label>
          <Input id="phone" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required placeholder="0987654321" />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="email@gmail.com" />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="password">{tr("Mật khẩu")}</Label>
          <Input id="password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} />
          <p className="text-xs text-muted-foreground">{tr("Tối thiểu 8 ký tự, gồm chữ và số.")}</p>
        </div>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1 size-4" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>
            {tr("Tôi đồng ý với")} <Link href="/terms" className="text-primary underline" target="_blank">{tr("Điều khoản sử dụng")}</Link> {tr("và")}{" "}
            <Link href="/privacy" className="text-primary underline" target="_blank">{tr("Chính sách bảo mật")}</Link>.
          </span>
        </label>
        {error && <Alert kind="error">{error}</Alert>}
        <Button type="submit" size="lg" disabled={loading}>
          {loading && <Loader2 className="animate-spin" />}
          {tr("Đăng ký")}
        </Button>
      </form>
      <p className="text-center text-sm text-muted-foreground">
        {tr("Đã có tài khoản?")} <Link href="/login" className="font-medium text-primary hover:underline">{tr("Đăng nhập")}</Link>
      </p>
    </AuthShell>
  );
}
