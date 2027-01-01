import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth";
import { getCategories } from "@/lib/queries";
import { logger } from "@/lib/logger";
import { i18n } from "@/lib/i18n/server";
import { StateBadge } from "@/components/ui/data";
import { Alert, EmptyState } from "@/components/ui/form";
import type { BuyerDemand } from "@/modules/rfq/types";
import { DemandForm } from "./demand-form";

export async function generateMetadata() {
  const { t } = await i18n();
  return { title: t("Bảng nhu cầu thu mua") };
}

function vietnamTodayIso(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export default async function DemandsPage() {
  const [{ t, formatVND, formatKg, formatDate }, session, categories, supabase] = await Promise.all([
    i18n(),
    getSession(),
    getCategories(),
    createClient(),
  ]);
  const todayVn = vietnamTodayIso();

  // Public active scope — MUST match get_market_price_reference().open_demands_count on /ai
  const { data: pubData, error: pubError } = await supabase
    .from("buyer_demands")
    .select("id, buyer_id, buyer_org_id, category_id, title, description, quantity_kg, max_moisture_pct, target_price_per_kg, delivery_region, needed_by, status, created_at, categories(name)")
    .eq("status", "open")
    .eq("visibility", "public")
    .or(`needed_by.is.null,needed_by.gte.${todayVn}`)
    .order("created_at", { ascending: false })
    .limit(50);

  if (pubError) {
    logger.error("demands.load_public", pubError);
  }

  let privateDemands: BuyerDemand[] = [];
  if (session) {
    const { data: mineData, error: mineError } = await supabase
      .from("buyer_demands")
      .select("id, buyer_id, buyer_org_id, category_id, title, description, quantity_kg, max_moisture_pct, target_price_per_kg, delivery_region, needed_by, status, visibility, created_at, categories(name)")
      .eq("buyer_id", session.user.id)
      .order("created_at", { ascending: false })
      .limit(20);
    if (mineError) {
      logger.warn("demands.load_mine", { code: mineError.code });
    } else {
      const publicIds = new Set((pubData ?? []).map((d) => String(d.id)));
      privateDemands = ((mineData ?? []) as unknown as BuyerDemand[]).filter((d) => !publicIds.has(d.id));
    }
  }

  const demands = (pubData ?? []) as unknown as BuyerDemand[];

  return (
    <div className="space-y-6">
      <div className="split-row">
        <div>
          <p className="eyebrow">{t("Hệ sinh thái B2B")}</p>
          <h1>{t("Bảng nhu cầu thu mua")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("Hiển thị nhu cầu công khai còn hạn (cùng phạm vi thống kê với trang Trợ lý AI).")}
          </p>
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

      {pubError ? (
        <Alert kind="error">
          {t("Không tải được danh sách nhu cầu thu mua. Vui lòng thử lại sau.")}
        </Alert>
      ) : demands.length === 0 ? (
        <EmptyState title={t("Chưa có nhu cầu thu mua nào")} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {demands.map((d) => (
            <article key={d.id} className="surface space-y-2">
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-semibold">{d.title}</h2>
                <StateBadge tone="success">{t("Công khai · Đang mở")}</StateBadge>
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

      {privateDemands.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">{t("Nhu cầu riêng tư / hết hạn của bạn")}</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {privateDemands.map((d) => (
              <article key={d.id} className="surface space-y-2 opacity-90">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold">{d.title}</h3>
                  <StateBadge tone="neutral">
                    {d.visibility === "private" ? t("Riêng tư") : d.status}
                  </StateBadge>
                </div>
                <p className="text-sm text-muted-foreground">
                  {formatKg(Number(d.quantity_kg), 0)} kg
                  {d.needed_by ? ` · ${t("Hạn giao hàng")}: ${formatDate(d.needed_by)}` : ""}
                </p>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
