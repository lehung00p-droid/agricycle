"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { markAllRead } from "./actions";
import { Button } from "@/components/ui/button";

export function MarkAllRead() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button size="sm" variant="outline" disabled={pending} onClick={() => start(async () => { await markAllRead(); router.refresh(); })}>
      Đánh dấu đã đọc
    </Button>
  );
}
