"use client";
import {useI18n} from "@/lib/i18n/client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

/** Chuông thông báo: đếm chưa đọc + cập nhật tức thời qua Supabase Realtime. */
export function NotificationBell({ userId }: { userId: string }) {
  const {t:tr}=useI18n();

  const [count, setCount] = useState(0);

  useEffect(() => {
    const supabase = createClient();
    let active = true;

    const load = async () => {
      const { count: c } = await supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .is("read_at", null);
      if (active) setCount(c ?? 0);
    };
    load();

    const channel = supabase
      .channel(`notifications:${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
        () => load()
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [userId]);

  return (
    <Link
      href="/notifications"
      aria-label={`${tr("Thông báo")}${count ? `, ${count} ${tr("chưa đọc")}` : ""}`}
      className="relative inline-flex size-9 items-center justify-center rounded-lg hover:bg-muted"
    >
      <Bell className="size-5" />
      {count > 0 && (
        <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-destructive px-1 text-center text-[11px] font-semibold leading-5 text-white">
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}
