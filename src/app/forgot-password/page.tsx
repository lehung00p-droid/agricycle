"use client";
import {useI18n} from "@/lib/i18n/client";

import { useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { forgotSchema, firstError } from "@/lib/validation";
import { AuthShell } from "@/components/auth-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert } from "@/components/ui/form";

export default function ForgotPasswordPage() {
  const {t:tr}=useI18n();

  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = forgotSchema.safeParse({ email });
    if (!parsed.success) {
      setError(firstError(parsed.error));
      return;
    }
    setLoading(true);
    const supabase = createClient();
    await supabase.auth.resetPasswordForEmail(parsed.data.email, {
      redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
    });
    // Luôn báo đã gửi để không lộ email nào đã đăng ký.
    setSent(true);
    setLoading(false);
  }

  return (
    <AuthShell title={tr("Quên mật khẩu")} description={tr("Nhập email để nhận liên kết đặt lại mật khẩu")}>
      {sent ? (
        <Alert kind="success">
          {tr("Nếu email tồn tại trong hệ thống, chúng tôi đã gửi liên kết đặt lại mật khẩu. Hãy kiểm tra hộp thư (cả mục Spam).")}
        </Alert>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
          <div className="flex flex-col gap-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          {error && <Alert kind="error">{error}</Alert>}
          <Button type="submit" size="lg" disabled={loading}>
            {loading && <Loader2 className="animate-spin" />}
            {tr("Gửi liên kết")}
          </Button>
        </form>
      )}
      <Link href="/login" className="text-center text-sm text-primary hover:underline">{tr("Quay lại đăng nhập")}</Link>
    </AuthShell>
  );
}
