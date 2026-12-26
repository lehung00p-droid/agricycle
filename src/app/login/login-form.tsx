"use client";
import {useI18n} from "@/lib/i18n/client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { loginSchema, firstError } from "@/lib/validation";
import { safeNext } from "@/lib/route-access";
import { isGoogleAuthEnabled } from "@/lib/env";
import { AuthShell } from "@/components/auth-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert } from "@/components/ui/form";

const QUERY_ERRORS: Record<string, string> = {
  callback: "Liên kết xác thực không hợp lệ hoặc đã hết hạn. Vui lòng thử lại.",
  locked: "Tài khoản của bạn đã bị khóa.",
};

export function LoginForm() {
  const {t:tr}=useI18n();

  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(QUERY_ERRORS[params.get("error") ?? ""] ?? null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError(firstError(parsed.error));
      return;
    }
    setLoading(true);
    try {
      const supabase = createClient();
      const { error: err } = await supabase.auth.signInWithPassword(parsed.data);
      if (err) {
        if (/not confirmed/i.test(err.message)) {
          sessionStorage.setItem("agricycle:pending-email", parsed.data.email);
          router.push("/auth/verify");
          return;
        }
        setError(tr("Không thể xác thực. Kiểm tra thông tin và thử lại."));
        return;
      }
      router.push(next);
      router.refresh();
    } catch {
      setError(tr("Không thể kết nối máy chủ. Vui lòng thử lại sau."));
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogle() {
    const supabase = createClient();
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    });
  }

  return (
    <AuthShell title={tr("Đăng nhập AgriCycle")} description={tr("Chào mừng bạn quay lại")}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
        <div className="flex flex-col gap-2">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" required autoComplete="email" placeholder="ban@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">{tr("Mật khẩu")}</Label>
            <Link href="/forgot-password" className="text-xs text-primary hover:underline">{tr("Quên mật khẩu?")}</Link>
          </div>
          <Input id="password" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        {error && <Alert kind="error">{error}</Alert>}
        <Button type="submit" size="lg" className="w-full" disabled={loading}>
          {loading && <Loader2 className="animate-spin" />}
          {tr("Đăng nhập")}
        </Button>
      </form>
      {isGoogleAuthEnabled() && (
        <Button type="button" variant="outline" size="lg" className="w-full" onClick={handleGoogle}>
          {tr("Tiếp tục với Google")}
        </Button>
      )}
      <p className="text-center text-sm text-muted-foreground">
        {tr("Chưa có tài khoản?")}{" "}
        <Link href="/register" className="font-medium text-primary hover:underline">{tr("Đăng ký")}</Link>
      </p>
    </AuthShell>
  );
}
