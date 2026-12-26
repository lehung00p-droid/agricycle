import {i18n} from "@/lib/i18n/server";

import { AuthShell } from "@/components/auth-shell";
import { Alert } from "@/components/ui/form";
import { Button } from "@/components/ui/button";

export async function generateMetadata(){
  const {t:tr}=await i18n();
return { title: tr("Tài khoản bị khóa") };}

export default async function LockedPage() {
  const {t:tr}=await i18n();

  return (
    <AuthShell title={tr("Tài khoản đã bị khóa")}>
      <Alert kind="error">
        {tr("Tài khoản của bạn đang bị khóa hoặc đã được xóa. Nếu bạn cho rằng đây là nhầm lẫn, vui lòng liên hệ quản trị viên.")}
      </Alert>
      <form action="/auth/signout" method="post">
        <Button type="submit" variant="outline" className="w-full">{tr("Đăng xuất")}</Button>
      </form>
    </AuthShell>
  );
}
