"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useI18n } from "@/lib/i18n/client";
import { Button } from "@/components/ui/button";
import { verifyOrganizationAction } from "./actions";

export function OrgVerifyControls({ orgId, currentStatus }: { orgId: string; currentStatus: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function setStatus(status: "verified" | "rejected") {
    setBusy(true);
    setErr(null);
    const res = await verifyOrganizationAction({ orgId, status });
    setBusy(false);
    if (!res.ok) setErr(res.error);
    else router.refresh();
  }

  return (
    <div className="space-y-1">
      <div className="flex flex-wrap gap-2">
        {currentStatus !== "verified" && (
          <Button size="sm" disabled={busy} onClick={() => setStatus("verified")}>
            {t("Xác minh")}
          </Button>
        )}
        {currentStatus !== "rejected" && (
          <Button size="sm" variant="outline" disabled={busy} onClick={() => setStatus("rejected")}>
            {t("Từ chối")}
          </Button>
        )}
      </div>
      {err && <p className="text-xs text-destructive">{err}</p>}
    </div>
  );
}
