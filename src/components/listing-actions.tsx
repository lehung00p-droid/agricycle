"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { setListingStatus } from "@/app/farmer/actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { Alert } from "@/components/ui/form";

export function ListingActions({ id, status }: { id: string; status: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const run = (next: "active" | "hidden" | "deleted") =>
    start(async () => {
      setError(null);
      const res = await setListingStatus(id, next);
      if (!res.ok) setError(res.error);
      else router.refresh();
    });

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Link href={`/farmer/listings/${id}/edit`} className={buttonVariants({ size: "sm", variant: "outline" })}>Sửa</Link>
      {status === "active" && (
        <Button size="sm" variant="outline" disabled={pending} onClick={() => run("hidden")}>Tạm ẩn</Button>
      )}
      {status === "hidden" && (
        <Button size="sm" variant="outline" disabled={pending} onClick={() => run("active")}>Hiện lại</Button>
      )}
      <Button
        size="sm"
        variant="destructive"
        disabled={pending}
        onClick={() => {
          if (window.confirm("Xóa tin đăng này? Tin sẽ bị gỡ khỏi chợ.")) run("deleted");
        }}
      >
        Xóa
      </Button>
      {error && <Alert kind="error">{error}</Alert>}
    </div>
  );
}
