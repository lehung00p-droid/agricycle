"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Leaf, Sprout, Factory, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Role = "farmer" | "buyer";

const ROLES: { value: Role; label: string; hint: string; icon: typeof Sprout }[] = [
  { value: "farmer", label: "Nông dân", hint: "Bán phụ phẩm nông nghiệp", icon: Sprout },
  { value: "buyer", label: "Xưởng thu mua", hint: "Thu mua phụ phẩm", icon: Factory },
];

export default function RegisterPage() {
  const router = useRouter();
  const [role, setRole] = useState<Role>("farmer");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage(null);

    if (password.length < 6) {
      setMessage({ type: "error", text: "Mật khẩu phải có ít nhất 6 ký tự." });
      return;
    }

    setLoading(true);
    const supabase = createClient();

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName.trim(), phone: phone.trim(), role } },
    });

    if (error || !data.user) {
      setLoading(false);
      setMessage({ type: "error", text: error?.message ?? "Không thể tạo tài khoản." });
      return;
    }

    // Hồ sơ trong public.users do trigger trên auth.users tự tạo (xem supabase/setup.sql).
    if (data.session) {
      setMessage({ type: "success", text: "Đăng ký thành công! Đang chuyển đến trang chủ..." });
      router.push("/dashboard");
      router.refresh();
      return;
    }

    setLoading(false);
    setMessage({
      type: "success",
      text: "Đăng ký thành công! Vui lòng kiểm tra email để xác nhận tài khoản, sau đó đăng nhập.",
    });
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/40 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="items-center text-center">
          <div className="mb-1 flex size-10 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Leaf className="size-5" />
          </div>
          <CardTitle className="text-xl">Tạo tài khoản AgriCycle</CardTitle>
          <CardDescription>Sàn giao dịch phụ phẩm nông nghiệp</CardDescription>
        </CardHeader>

        <form onSubmit={handleSubmit}>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label>Bạn là</Label>
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Vai trò">
                {ROLES.map(({ value, label, hint, icon: Icon }) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={role === value}
                    onClick={() => setRole(value)}
                    className={cn(
                      "flex flex-col items-start gap-1 rounded-lg border p-3 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                      role === value
                        ? "border-primary bg-primary/5 ring-1 ring-primary"
                        : "hover:bg-muted"
                    )}
                  >
                    <Icon className="size-5" />
                    <span className="text-sm font-medium">{label}</span>
                    <span className="text-xs text-muted-foreground">{hint}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="full_name">Họ tên</Label>
              <Input
                id="full_name"
                required
                autoComplete="name"
                placeholder="Nguyễn Văn A"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="phone">Số điện thoại</Label>
              <Input
                id="phone"
                type="tel"
                autoComplete="tel"
                placeholder="0901234567"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                required
                autoComplete="email"
                placeholder="ban@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="password">Mật khẩu</Label>
              <Input
                id="password"
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                placeholder="Ít nhất 6 ký tự"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            {message && (
              <p
                role="alert"
                className={cn(
                  "rounded-lg px-3 py-2 text-sm",
                  message.type === "success"
                    ? "bg-green-50 text-green-800 dark:bg-green-950 dark:text-green-200"
                    : "bg-destructive/10 text-destructive"
                )}
              >
                {message.text}
              </p>
            )}
          </CardContent>

          <CardFooter className="mt-4 flex-col gap-3">
            <Button type="submit" size="lg" className="w-full" disabled={loading}>
              {loading && <Loader2 className="animate-spin" />}
              Đăng ký
            </Button>
            <p className="text-sm text-muted-foreground">
              Đã có tài khoản?{" "}
              <Link href="/login" className="font-medium text-primary hover:underline">
                Đăng nhập
              </Link>
            </p>
          </CardFooter>
        </form>
      </Card>
    </main>
  );
}
