"use client";
import {useI18n} from "@/lib/i18n/client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { resetSchema, firstError } from "@/lib/validation";
import { AuthShell } from "@/components/auth-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert } from "@/components/ui/form";

export default function ResetPasswordPage() {
  const {t:tr}=useI18n();

  const router = useRouter();
  const [hasSession, setHasSession] = useState<boolean | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    createClient()
      .auth.getUser()
      .then(({ data }) => setHasSession(Boolean(data.user)));
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = resetSchema.safeParse({ password, confirm });
    if (!parsed.success) {
      setError(firstError(parsed.error));
      return;
    }
    setLoading(true);
    const { error: err } = await createClient().auth.updateUser({ password: parsed.data.password });
    setLoading(false);
    if (err) {
      setError(tr("Không thể đặt lại mật khẩu. Liên kết có thể đã hết hạn, hãy yêu cầu liên kết mới."));
      return;
    }
    router.push("/dashboard");
    router.refresh();
  }

  if (hasSession === false) {
    return (
      <AuthShell title={tr("Liên kết không hợp lệ")}>
        <Alert kind="error">{tr("Liên kết đặt lại mật khẩu đã hết hạn hoặc không hợp lệ.")}</Alert>
        <Link href="/forgot-password" className="text-center text-sm text-primary hover:underline">{tr("Yêu cầu liên kết mới")}</Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell title={tr("Đặt lại mật khẩu")} description={tr("Chọn mật khẩu mới cho tài khoản của bạn")}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
        <div className="flex flex-col gap-2">
          <Label htmlFor="password">{tr("Mật khẩu mới")}</Label>
          <Input id="password" type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          <p className="text-xs text-muted-foreground">{tr("Tối thiểu 8 ký tự, gồm chữ và số.")}</p>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="confirm">{tr("Nhập lại mật khẩu")}</Label>
          <Input id="confirm" type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </div>
        {error && <Alert kind="error">{error}</Alert>}
        <Button type="submit" size="lg" disabled={loading || hasSession === null}>
          {loading && <Loader2 className="animate-spin" />}
          {tr("Cập nhật mật khẩu")}
        </Button>
      </form>
    </AuthShell>
  );
}
