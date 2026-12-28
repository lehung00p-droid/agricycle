"use client";

import { useI18n } from "@/lib/i18n/client";
import type { PriceBoardTrendRow } from "@/modules/prices/types";

export function PriceTrendChart({ series }: { series: PriceBoardTrendRow[] }) {
  const { t, formatVND } = useI18n();
  const points = series.filter((p) => p.ask_median !== null || p.tx_median !== null);

  if (points.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        {t("Chưa đủ mẫu thống kê theo tháng (cần tối thiểu 2 mẫu/tháng để hiển thị giá trung vị).")}
      </p>
    );
  }

  const maxVal = Math.max(
    1,
    ...points.flatMap((p) => [Number(p.ask_median ?? 0), Number(p.tx_median ?? 0)])
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block size-3 rounded-sm bg-muted-foreground/45" aria-hidden />
          {t("Trung vị giá chào bán (đ/kg)")}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block size-3 rounded-sm bg-primary" aria-hidden />
          {t("Trung vị giá giao dịch hoàn thành (đ/kg)")}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {points.map((p) => {
          const askH = p.ask_median ? Math.max(6, Math.round((p.ask_median / maxVal) * 100)) : 0;
          const txH = p.tx_median ? Math.max(6, Math.round((p.tx_median / maxVal) * 100)) : 0;
          return (
            <div key={p.month} className="space-y-2 rounded-xl border bg-background p-3">
              <div className="flex h-28 items-end justify-center gap-2">
                {p.ask_median !== null && (
                  <div
                    className="w-6 rounded-t bg-muted-foreground/45"
                    style={{ height: `${askH}%` }}
                    title={`${t("Giá chào bán")}: ${formatVND(p.ask_median)}/kg`}
                  />
                )}
                {p.tx_median !== null && (
                  <div
                    className="w-6 rounded-t bg-primary"
                    style={{ height: `${txH}%` }}
                    title={`${t("Giá giao dịch thành công")}: ${formatVND(p.tx_median)}/kg`}
                  />
                )}
              </div>
              <p className="text-center font-mono text-xs font-semibold">{p.month}</p>
              <div className="space-y-0.5 text-center text-[11px] text-muted-foreground tabular-nums">
                <p>{t("Chào")}: {p.ask_median !== null ? formatVND(p.ask_median) : "—"}</p>
                <p className="font-semibold text-primary">{t("Khớp")}: {p.tx_median !== null ? formatVND(p.tx_median) : "—"}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
