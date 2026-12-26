import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getCategories } from "@/lib/queries";
import { getSiteUrl } from "@/lib/env";
import { i18n } from "@/lib/i18n/server";
import { StateBadge } from "@/components/ui/data";
import { EmptyState } from "@/components/ui/form";
import { generateQrSvg } from "@/modules/passport/qr";
import { AppendEventForm, NewBatchForm } from "./batch-manager";

export async function generateMetadata() {
  const { t } = await i18n();
  return { title: t("Lô nguyên liệu & QR Passport") };
}

export default async function FarmerBatchesPage() {
  const session = await requireSession(["farmer", "admin"], "/farmer/batches");
  const [{ t, formatDate, formatKg }, categories, supabase] = await Promise.all([i18n(), getCategories(), createClient()]);
  const { data } = await supabase
    .from("material_batches")
    .select("id, batch_code, origin_region, harvest_date, quantity_kg, moisture_pct, reuse_pathway, status")
    .eq("farmer_id", session.user.id)
    .order("created_at", { ascending: false })
    .limit(30);
  const batches = data ?? [];
  const siteUrl = getSiteUrl();

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow">{t("Truy xuất nguồn gốc")}</p>
        <h1>{t("Lô nguyên liệu & QR Passport")}</h1>
      </div>

      <NewBatchForm categories={categories} />

      {batches.length === 0 ? (
        <EmptyState title={t("Chưa có lô nguyên liệu nào")} />
      ) : (
        <div className="space-y-4">
          {batches.map((b) => {
            const url = `${siteUrl}/passport/${b.batch_code}`;
            const svg = generateQrSvg(url, 128);
            const dataUri = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
            return (
              <div key={String(b.id)} className="surface grid gap-4 md:grid-cols-[140px_1fr]">
                <div className="flex flex-col items-center gap-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={dataUri} alt={`QR ${b.batch_code}`} width={128} height={128} className="rounded-lg border bg-white p-1" />
                  <a href={dataUri} download={`${b.batch_code}.svg`} className="text-xs font-medium text-primary underline">
                    {t("Tải QR SVG")}
                  </a>
                </div>
                <div className="space-y-3">
                  <div className="split-row">
                    <div>
                      <code className="font-mono text-sm font-bold">{String(b.batch_code)}</code>
                      <p className="text-sm text-muted-foreground">
                        {String(b.origin_region)} · {formatDate(String(b.harvest_date))} · {formatKg(Number(b.quantity_kg), 0)} kg
                      </p>
                    </div>
                    <StateBadge tone="success">{String(b.status)}</StateBadge>
                  </div>
                  <AppendEventForm batchId={String(b.id)} />
                  <Link href={`/passport/${b.batch_code}`} className="text-link">
                    {t("Mở hộ chiếu công khai")}
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
