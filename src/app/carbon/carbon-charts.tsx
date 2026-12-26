"use client";

import { useI18n } from "@/lib/i18n/client";
import type { CarbonMonthlyPoint } from "@/modules/carbon/report";

export function MonthlyCarbonChart({ series }: { series: CarbonMonthlyPoint[] }) {
  const { t, formatKg } = useI18n();
  if (series.length === 0) {
    return (
      <p className="rounded-xl border bg-muted/30 p-6 text-center text-sm text-muted-foreground">
        {t("Chưa có dữ liệu chuỗi thời gian CO₂e trong kỳ này.")}
      </p>
    );
  }

  const maxVal = Math.max(1, ...series.map((s) => Math.max(0, Number(s.co2e_kg))));
  const width = 680;
  const height = 210;
  const padL = 44;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  const slot = innerW / series.length;
  const barW = Math.min(44, Math.max(12, slot * 0.58));

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={t("Biểu đồ CO₂e ước tính theo tháng")}
          className="h-auto w-full min-w-[320px]"
        >
          <line x1={padL} y1={padT + innerH} x2={width - padR} y2={padT + innerH} stroke="currentColor" strokeOpacity="0.2" />
          <line x1={padL} y1={padT} x2={padL} y2={padT + innerH} stroke="currentColor" strokeOpacity="0.15" />
          <text x={padL - 6} y={padT + 8} textAnchor="end" fontSize="10" fill="currentColor" fillOpacity="0.6">
            {formatKg(maxVal, 0)}
          </text>
          <text x={padL - 6} y={padT + innerH} textAnchor="end" fontSize="10" fill="currentColor" fillOpacity="0.6">
            0
          </text>
          {series.map((pt, idx) => {
            const val = Math.max(0, Number(pt.co2e_kg));
            const h = (val / maxVal) * innerH;
            const x = padL + idx * slot + (slot - barW) / 2;
            const y = padT + innerH - h;
            return (
              <g key={pt.month}>
                <rect x={x} y={y} width={barW} height={Math.max(2, h)} rx={6} fill="#164d41" />
                <text x={x + barW / 2} y={Math.max(padT + 10, y - 4)} textAnchor="middle" fontSize="10" fill="currentColor" fillOpacity="0.8">
                  {formatKg(val, 0)}
                </text>
                <text x={x + barW / 2} y={height - 12} textAnchor="middle" fontSize="10" fill="currentColor" fillOpacity="0.65">
                  {pt.month.slice(2)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <p className="text-xs text-muted-foreground">
        {t("Đơn vị: kg CO₂e ước tính giảm (chỉ tính phần giao dịch hoàn thành trừ phần hoàn hủy, không đếm đôi).")}
      </p>
    </div>
  );
}
