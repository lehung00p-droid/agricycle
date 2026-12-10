"use client";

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
        console.error("[register] Supabase auth error:", err);
        // Chế độ gỡ lỗi: hiển thị nguyên văn thông báo từ Supabase.
        setError(err.message);
        return;
      }
      sessionStorage.setItem("agricycle:pending-email", v.email);
      if (data.session) {
        router.push("/dashboard");
        router.refresh();
      } else {
        router.push("/auth/verify");
      }
    } catch (error) {
      console.error("[register] Unexpected error:", error);
      setError(error instanceof Error ? error.message : "Không thể kết nối máy chủ. Vui lòng thử lại sau.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell title="Tạo tài khoản AgriCycle" description="Miễn phí, mất chưa đến một phút">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
        <div className="flex flex-col gap-2">
          <Label htmlFor="role">Bạn là</Label>
          <Select id="role" value={role} onChange={(e) => setRole(e.target.value as "buyer" | "farmer")}>
            <option value="buyer">Người mua (thu mua phụ phẩm)</option>
            <option value="farmer">Nông dân (bán phụ phẩm)</option>
          </Select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="fullName">Họ tên</Label>
          <Input id="fullName" autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} required placeholder="Nguyễn Văn A" />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="phone">Số điện thoại</Label>
          <Input id="phone" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required placeholder="0987654321" />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="email@gmail.com" />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="password">Mật khẩu</Label>
          <Input id="password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} />
          <p className="text-xs text-muted-foreground">Tối thiểu 8 ký tự, gồm chữ và số.</p>
        </div>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1 size-4" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>
            Tôi đồng ý với <Link href="/terms" className="text-primary underline" target="_blank">Điều khoản sử dụng</Link> và{" "}
            <Link href="/privacy" className="text-primary underline" target="_blank">Chính sách bảo mật</Link>.
          </span>
        </label>
        {error && <Alert kind="error">{error}</Alert>}
        <Button type="submit" size="lg" disabled={loading}>
          {loading && <Loader2 className="animate-spin" />}
          Đăng ký
        </Button>
      </form>
      <p className="text-center text-sm text-muted-foreground">
        Đã có tài khoản? <Link href="/login" className="font-medium text-primary hover:underline">Đăng nhập</Link>
      </p>
    </AuthShell>
  );
}
