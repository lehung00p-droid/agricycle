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
            {p.reuse_pathway && (
              <>
                <dt>{t("Hướng tái sử dụng")}</dt>
                <dd>{p.reuse_pathway}</dd>
              </>
            )}
            {Number(p.estimated_co2e_kg) > 0 && (
              <>
                <dt>{t("CO₂e ước tính giảm")}</dt>
                <dd>{formatKg(Number(p.estimated_co2e_kg), 2)} kg</dd>
              </>
            )}
          </dl>
        </div>
      </div>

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
