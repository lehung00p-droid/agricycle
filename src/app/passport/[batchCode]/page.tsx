import { notFound } from "next/navigation";
import { ShieldCheck, ShieldAlert } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getSiteUrl } from "@/lib/env";
import { i18n } from "@/lib/i18n/server";
import { StateBadge } from "@/components/ui/data";
import { generateQrSvg } from "@/modules/passport/qr";

interface PassportPayload {
  batch_code: string;
  category_name: string | null;
  harvest_date: string;
  origin_region: string;
  quantity_kg: number;
  moisture_pct: number | null;
  quality_grade: string | null;
  reuse_pathway: string | null;
  status: string;
  estimated_co2e_kg: number;
  chain_valid: boolean;
  privileged: boolean;
  events: {
    seq: number;
    event_type: string;
    location_region: string | null;
    occurred_at: string;
    hash_short: string;
    details: Record<string, unknown>;
  }[];
  mass_balance?: {
    input_kg: number;
    dispatched_kg: number;
    delivered_kg: number;
    remaining_kg: number;
    over_allocated_kg: number;
    balance_ok: boolean;
  };
  shipments?: {
    carrier_name: string | null;
    tracking_code: string | null;
    vehicle_class: string;
    estimated_distance_km: number | null;
    status: string;
    quote_type: string;
    actual_quote_vnd: number | null;
  }[];
}

export async function generateMetadata({ params }: { params: Promise<{ batchCode: string }> }) {
  const { batchCode } = await params;
  return { title: `Passport ${batchCode}` };
}

export default async function MaterialPassportPage({ params }: { params: Promise<{ batchCode: string }> }) {
  const { batchCode } = await params;
  const [{ t, formatDate, formatDateTime, formatKg }, supabase] = await Promise.all([i18n(), createClient()]);

  const { data } = await supabase.rpc("get_material_passport", { p_batch_code: batchCode });
  if (!data) notFound();
  const p = data as PassportPayload;
  const qrUri = `data:image/svg+xml;utf8,${encodeURIComponent(generateQrSvg(`${getSiteUrl()}/passport/${p.batch_code}`, 168))}`;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="surface grid gap-6 sm:grid-cols-[180px_1fr]">
        <div className="flex flex-col items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qrUri} alt={`QR ${p.batch_code}`} width={168} height={168} className="rounded-xl border bg-white p-2" />
          <code className="font-mono text-xs">{p.batch_code}</code>
        </div>
        <div className="space-y-3">
          <p className="eyebrow">{t("Hộ chiếu nguyên liệu số")}</p>
          <h1>{p.category_name ?? t("Phụ phẩm nông nghiệp")}</h1>
          <div className="flex flex-wrap gap-2">
            <StateBadge tone={p.chain_valid ? "success" : "danger"}>
              {p.chain_valid ? <ShieldCheck className="size-4" aria-hidden /> : <ShieldAlert className="size-4" aria-hidden />}
              {p.chain_valid ? t("Chuỗi băm toàn vẹn") : t("Cảnh báo sai lệch chuỗi băm")}
            </StateBadge>
            <StateBadge tone="neutral">{p.status}</StateBadge>
          </div>
          <dl className="ledger">
            <dt>{t("Vùng xuất xứ")}</dt>
            <dd>{p.origin_region}</dd>
            <dt>{t("Ngày thu hoạch")}</dt>
            <dd>{formatDate(p.harvest_date)}</dd>
            <dt>{t("Khối lượng (kg)")}</dt>
            <dd>{formatKg(Number(p.quantity_kg), 0)} kg</dd>
            {p.moisture_pct != null && (
              <>
                <dt>{t("Độ ẩm")}</dt>
                <dd>{p.moisture_pct}%</dd>
              </>
            )}
            {p.quality_grade && (
              <>
                <dt>{t("Phân loại chất lượng")}</dt>
                <dd>{p.quality_grade}</dd>
              </>
            )}
            {p.reuse_pathway && (
              <>
                <dt>{t("Hướng tái sử dụng")}</dt>
                <dd>{p.reuse_pathway}</dd>
              </>
            )}
            {Number(p.estimated_co2e_kg) > 0 && (
              <>
                <dt>{t("CO₂e giảm phát thải ước tính")}</dt>
                <dd>{formatKg(Number(p.estimated_co2e_kg), 2)} kg</dd>
              </>
            )}
          </dl>
        </div>
      </div>

      {p.mass_balance && (
        <section className="surface space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-semibold">{t("Cân bằng khối lượng lô nguyên liệu")}</h2>
            <StateBadge tone={p.mass_balance.balance_ok ? "success" : "danger"}>
              {p.mass_balance.balance_ok ? t("Cân bằng hợp lệ") : t("Cảnh báo vượt khối lượng lô gốc")}
            </StateBadge>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 tabular-nums">
            <div className="rounded-xl border p-3">
              <p className="text-xs text-muted-foreground">{t("Đầu vào lô gốc")}</p>
              <strong className="mt-1 block text-lg">{formatKg(Number(p.mass_balance.input_kg), 0)} kg</strong>
            </div>
            <div className="rounded-xl border p-3">
              <p className="text-xs text-muted-foreground">{t("Đã điều phối")}</p>
              <strong className="mt-1 block text-lg">{formatKg(Number(p.mass_balance.dispatched_kg), 0)} kg</strong>
            </div>
            <div className="rounded-xl border p-3">
              <p className="text-xs text-muted-foreground">{t("Đã giao hoàn tất")}</p>
              <strong className="mt-1 block text-lg text-primary">{formatKg(Number(p.mass_balance.delivered_kg), 0)} kg</strong>
            </div>
            <div className="rounded-xl border p-3">
              <p className="text-xs text-muted-foreground">{t("Còn lại")}</p>
              <strong className="mt-1 block text-lg">{formatKg(Number(p.mass_balance.remaining_kg), 0)} kg</strong>
            </div>
          </div>
          <div className="progress-track" aria-hidden>
            <div
              className="progress-fill"
              style={{
                width: `${p.mass_balance.input_kg > 0 ? Math.min(100, Math.round((p.mass_balance.dispatched_kg / p.mass_balance.input_kg) * 100)) : 0}%`,
              }}
            />
          </div>
          {!p.mass_balance.balance_ok && (
            <p className="text-xs text-destructive tabular-nums">
              {t("Khối lượng điều phối vượt lô gốc")} {formatKg(Number(p.mass_balance.over_allocated_kg), 0)} kg.
            </p>
          )}
        </section>
      )}

      {p.privileged && (p.shipments ?? []).length > 0 && (
        <section className="surface space-y-3">
          <h2 className="text-xl font-semibold">{t("Thông tin vận chuyển & giao nhận")}</h2>
          <div className="space-y-2">
            {(p.shipments ?? []).map((s, idx) => (
              <div key={idx} className="review-entry">
                <b>{s.carrier_name || t("Chưa rõ đơn vị vận chuyển")}{s.tracking_code ? ` · ${s.tracking_code}` : ""}</b>
                <span className="font-mono text-xs">{s.status}</span>
                <small>
                  {s.vehicle_class}
                  {s.estimated_distance_km != null ? ` · ${s.estimated_distance_km} km` : ""}
                  {s.quote_type === "carrier_actual_quote" ? ` · ${t("Báo giá vận tải thực tế")}` : ` · ${t("Ước tính đường chim bay")}`}
                </small>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="surface space-y-3">
        <h2 className="text-xl font-semibold">{t("Chuỗi hành trình nguyên liệu")}</h2>
        <div className="space-y-2">
          {p.events.map((ev) => (
            <div key={ev.seq} className="review-entry">
              <b>#{ev.seq} · {ev.event_type}</b>
              <span className="font-mono text-xs">#{ev.hash_short}</span>
              <small>
                {formatDateTime(ev.occurred_at)}
                {ev.location_region ? ` · ${ev.location_region}` : ""}
              </small>
            </div>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          {p.privileged
            ? t("Bạn đang xem chi tiết đầy đủ theo quyền truy cập đã xác thực.")
            : t("Chế độ công khai ẩn thông tin liên hệ và chứng từ giao dịch riêng tư.")}
        </p>
      </section>
    </div>
  );
}
