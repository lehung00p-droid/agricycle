"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

/** Giao diện lỗi dùng chung cho error.tsx; không lộ chi tiết nội bộ cho người dùng. */
export function ErrorView({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    // ghi log phía client để Sentry (nếu bật) bắt được
    console.error("[app-error]", error.digest ?? "", error.name);
  }, [error]);
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-center">
      <h1 className="text-xl font-bold">Đã có lỗi xảy ra</h1>
      <p className="text-sm text-muted-foreground">Xin lỗi, chúng tôi chưa thể hoàn tất yêu cầu. Vui lòng thử lại.</p>
      {error.digest && <p className="text-xs text-muted-foreground">Mã lỗi: {error.digest}</p>}
      <Button onClick={reset}>Thử lại</Button>
    </div>
  );
}
