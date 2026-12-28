import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth";
import { getCategories } from "@/lib/queries";
import { i18n } from "@/lib/i18n/server";
import { StateBadge } from "@/components/ui/data";
import { EmptyState } from "@/components/ui/form";
import type { BuyerDemand } from "@/modules/rfq/types";
import { DemandForm } from "./demand-form";

export async function generateMetadata() {
  const { t } = await i18n();
  return { title: t("Bảng nhu cầu thu mua") };
}

export default async function DemandsPage() {
  const [{ t, formatVND, formatKg, formatDate }, session, categories, supabase] = await Promise.all([
    i18n(),
    getSession(),
    getCategories(),
    createClient(),
  ]);
  const { data } = await supabase
    .from("buyer_demands")
    .select("id, buyer_id, buyer_org_id, category_id, title, description, quantity_kg, max_moisture_pct, target_price_per_kg, delivery_region, needed_by, status, created_at, categories(name)")
    .eq("status", "open")
    .order("created_at", { ascending: false })
    .limit(50);

  const demands = (data ?? []) as unknown as BuyerDemand[];

  return (
    <div className="space-y-6">
      <div className="split-row">
        <div>
          <p className="eyebrow">{t("Hệ sinh thái B2B")}</p>
          <h1>{t("Bảng nhu cầu thu mua")}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/sourcing" className="ac-btn">
            {t("Ghép cung cầu & Gom hàng")}
          </Link>
          <Link href="/rfq" className="ac-btn quiet">
            {t("Quản lý RFQ")}
          </Link>
        </div>
      </div>

      {session ? (
        <DemandForm categories={categories} />
      ) : (
        <p className="surface text-sm">
          <Link href="/login?next=/demands" className="font-semibold text-primary underline">
            {t("Đăng nhập")}
          </Link>{" "}
          {t("để đăng nhu cầu thu mua của doanh nghiệp.")}
        </p>
      )}

      {demands.length === 0 ? (
        <EmptyState title={t("Chưa có nhu cầu thu mua nào")} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {demands.map((d) => (
            <article key={d.id} className="surface space-y-2">
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-semibold">{d.title}</h2>
                <StateBadge tone="success">{t("Đang mở")}</StateBadge>
              </div>
              <p className="text-sm text-muted-foreground">
                {d.categories?.name ? `${d.categories.name} · ` : ""}
                {formatKg(Number(d.quantity_kg), 0)} kg
                {d.max_moisture_pct != null ? ` · ${t("Độ ẩm")} ≤ ${d.max_moisture_pct}%` : ""}
              </p>
              <p className="text-sm font-medium text-primary">
                {d.target_price_per_kg ? `${formatVND(Number(d.target_price_per_kg))} / kg` : t("Thương lượng")}
                {d.delivery_region ? ` · ${d.delivery_region}` : ""}
              </p>
              {d.description && <p className="text-sm">{d.description}</p>}
              {d.needed_by && (
                <p className="text-xs text-muted-foreground">
                  {t("Hạn giao hàng")}: {formatDate(d.needed_by)}
                </p>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
