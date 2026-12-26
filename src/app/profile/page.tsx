import {i18n} from "@/lib/i18n/server";

import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { AddressManager, DeleteAccount, PasswordForm, ProfileForm, type AddressRow } from "./profile-forms";

export async function generateMetadata(){
  const {t:tr}=await i18n();
return { title: tr("Tài khoản của tôi") };}

const ROLE_LABEL: Record<string, string> = { buyer: "Người mua", farmer: "Nông dân", admin: "Quản trị viên" };

export default async function ProfilePage() {
  const {t:tr}=await i18n();

  const session = await requireSession(undefined, "/profile");
  const supabase = await createClient();
  const [{ data: profile }, { data: addresses }] = await Promise.all([
    supabase.from("users").select("full_name, phone, role, hide_on_leaderboard").eq("id", session.user.id).maybeSingle(),
    supabase.from("addresses").select("id, full_name, phone, address_line, province, is_default").eq("user_id", session.user.id).order("is_default", { ascending: false }).order("created_at"),
  ]);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{tr("Tài khoản của tôi")}</h1>
        <Link href="/profile/orders" className={buttonVariants({ variant: "outline" })}>{tr("Đơn hàng của tôi")}</Link>
      </div>
      <p className="text-sm text-muted-foreground">
        {session.user.email} · {ROLE_LABEL[(profile?.role as string) ?? "buyer"]}
      </p>
      <Card>
        <CardHeader><CardTitle className="text-base">{tr("Hồ sơ")}</CardTitle></CardHeader>
        <CardContent>
          <ProfileForm fullName={(profile?.full_name as string) ?? ""} phone={(profile?.phone as string) ?? ""} hide={Boolean(profile?.hide_on_leaderboard)} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="text-base">{tr("Địa chỉ giao hàng")}</CardTitle></CardHeader>
        <CardContent><AddressManager addresses={(addresses ?? []) as AddressRow[]} /></CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="text-base">{tr("Đổi mật khẩu")}</CardTitle></CardHeader>
        <CardContent><PasswordForm /></CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="text-base text-destructive">{tr("Xóa tài khoản")}</CardTitle></CardHeader>
        <CardContent><DeleteAccount /></CardContent>
      </Card>
    </div>
  );
}
