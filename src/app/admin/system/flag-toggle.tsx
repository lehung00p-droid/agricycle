"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useI18n } from "@/lib/i18n/client";
import { Button } from "@/components/ui/button";
import { toggleFeatureFlagAction } from "./actions";

export function FlagToggle({ flagKey, enabled }: { flagKey: string; enabled: boolean }) {
  const { t } = useI18n();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function toggle() {
    setBusy(true);
    setErr(null);
    const res = await toggleFeatureFlagAction({ key: flagKey, enabled: !enabled });
    setBusy(false);
    if (!res.ok) setErr(res.error);
    else router.refresh();
  }

  return (
    <div className="space-y-1">
      <Button size="sm" variant={enabled ? "outline" : "default"} disabled={busy} onClick={toggle}>
        {enabled ? t("Tắt") : t("Bật")}
      </Button>
      {err && <p className="text-xs text-destructive">{err}</p>}
    </div>
  );
}
