import {i18n} from "@/lib/i18n/server";
import { createClient } from "@/lib/supabase/server";

import { UserLockButton } from "../admin-controls";

export async function generateMetadata(){
  const {t:tr}=await i18n();
return { title: tr("Người dùng") };}

export default async function AdminUsers() {
  const {t:tr,formatDate}=await i18n();

  const supabase = await createClient();
  const { data } = await supabase
    .from("users")
    .select("id, full_name, phone, role, is_locked, created_at")
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(100);
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-bold">{tr("Người dùng")}</h1>
      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full text-sm">
          <thead><tr className="border-b bg-muted/50 text-left"><th className="p-2">{tr("Họ tên")}</th><th className="p-2">{tr("SĐT")}</th><th className="p-2">{tr("Vai trò")}</th><th className="p-2">{tr("Ngày tạo")}</th><th className="p-2" /></tr></thead>
          <tbody>
            {(data ?? []).map((u) => (
              <tr key={u.id as string} className="border-b last:border-0">
                <td className="p-2">{(u.full_name as string) || "—"}</td>
                <td className="p-2">{(u.phone as string) || "—"}</td>
                <td className="p-2">{u.role as string}{u.is_locked ? tr("(đã khóa)") : ""}</td>
                <td className="p-2">{formatDate(u.created_at as string)}</td>
                <td className="p-2">{u.role !== "admin" && <UserLockButton userId={u.id as string} locked={Boolean(u.is_locked)} />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
