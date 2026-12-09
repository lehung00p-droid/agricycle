"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { MailCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { AuthShell } from "@/components/auth-shell";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/form";

const COOLDOWN = 60;

export default function VerifyEmailPage() {
  const [email, setEmail] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    setEmail(sessionStorage.getItem("agricycle:pending-email"));
    // Người dùng đã đăng nhập nhưng chưa xác minh: lấy email từ phiên
    createClient()
      .auth.getUser()
      .then(({ data }) => {
        if (data.user?.email) setEmail(data.user.email);
      });
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function resend() {
    if (!email || cooldown > 0) return;
    setMsg(null);
    const { error } = await createClient().auth.resend({
      type: "signup",
      email,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=/dashboard` },
    });
    if (error) {
      setMsg({ kind: "error", text: "Chưa thể gửi lại email. Vui lòng thử lại sau ít phút." });
    } else {
      setMsg({ kind: "success", text: "Đã gửi lại email xác minh." });
    }
    setCooldown(COOLDOWN);
  }

  return (
    <AuthShell title="Xác minh email của bạn" description="Chỉ còn một bước nữa để bắt đầu">
      <div className="flex justify-center text-primary"><MailCheck className="size-10" /></div>
      <p className="text-center text-sm text-muted-foreground">
        Chúng tôi đã gửi liên kết xác minh{email ? <> tới <strong className="text-foreground">{email}</strong></> : " tới email của bạn"}.
        Hãy bấm vào liên kết trong email (kiểm tra cả mục Spam) rồi đăng nhập.
      </p>
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      <Button variant="outline" size="lg" onClick={resend} disabled={!email || cooldown > 0}>
        {cooldown > 0 ? `Gửi lại sau ${cooldown}s` : "Gửi lại email xác minh"}
      </Button>
      <Link href="/login" className="text-center text-sm text-primary hover:underline">Đã xác minh? Đăng nhập</Link>
    </AuthShell>
  );
}
