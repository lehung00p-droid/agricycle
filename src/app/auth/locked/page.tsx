import type { Metadata } from "next";
import { AuthShell } from "@/components/auth-shell";
import { Alert } from "@/components/ui/form";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Tài khoản bị khóa" };

export default function LockedPage() {
  return (
    <AuthShell title="Tài khoản đã bị khóa">
      <Alert kind="error">
        Tài khoản của bạn đang bị khóa hoặc đã được xóa. Nếu bạn cho rằng đây là nhầm lẫn, vui lòng liên hệ quản trị viên.
      </Alert>
      <form action="/auth/signout" method="post">
        <Button type="submit" variant="outline" className="w-full">Đăng xuất</Button>
      </form>
    </AuthShell>
  );
}
