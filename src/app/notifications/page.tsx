import {i18n} from "@/lib/i18n/server";

import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

import { EmptyState } from "@/components/ui/form";
import { cn } from "@/lib/utils";
import { MarkAllRead } from "./mark-read";

export async function generateMetadata(){
  const {t:tr}=await i18n();
return { title: tr("Thông báo") };}

export default async function NotificationsPage() {
  const {t:tr,formatDateTime}=await i18n();

  const session = await requireSession(undefined, "/notifications");
  const supabase = await createClient();
  const { data } = await supabase
    .from("notifications")
    .select("id, title, body, link, read_at, created_at")
    .eq("user_id", session.user.id)
    .order("created_at", { ascending: false })
    .limit(50);
  const items = data ?? [];
  const unread = items.filter((n) => !n.read_at).length;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{tr("Thông báo")}</h1>
        {unread > 0 && <MarkAllRead />}
      </div>
      {items.length === 0 ? (
        <EmptyState title={tr("Chưa có thông báo nào")} />
      ) : (
        <ul className="divide-y rounded-xl border">
          {items.map((n) => {
            const inner = (
              <div className={cn("px-4 py-3", !n.read_at && "bg-primary/5")}>
                <p className={cn("text-sm", !n.read_at && "font-semibold")}>{n.title as string}</p>
                {n.body && <p className="text-sm text-muted-foreground">{n.body as string}</p>}
                <p className="mt-1 text-xs text-muted-foreground">{formatDateTime(n.created_at as string)}</p>
              </div>
            );
            const link = n.link as string | null;
            return (
              <li key={n.id as string}>
                {link && link.startsWith("/") && !link.startsWith("//") ? <Link href={link} className="block hover:bg-muted/40">{inner}</Link> : inner}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
