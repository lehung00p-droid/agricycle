"use client";
import {useI18n} from "@/lib/i18n/client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { markAllRead } from "./actions";
import { Button } from "@/components/ui/button";

export function MarkAllRead() {
  const {t:tr}=useI18n();

  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button size="sm" variant="outline" disabled={pending} onClick={() => start(async () => { await markAllRead(); router.refresh(); })}>
      {tr("Đánh dấu đã đọc")}
    </Button>
  );
}
