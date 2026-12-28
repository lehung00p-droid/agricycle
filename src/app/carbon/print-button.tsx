"use client";

import { Printer } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";

export function PrintReportButton() {
  const { t } = useI18n();
  return (
    <button
      type="button"
      className="ac-btn quiet no-print"
      onClick={() => window.print()}
    >
      <Printer className="size-4" aria-hidden />
      {t("In / Lưu PDF")}
    </button>
  );
}
