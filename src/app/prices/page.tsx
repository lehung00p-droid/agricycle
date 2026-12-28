import Link from "next/link";
import { Database, TrendingUp } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getCategories } from "@/lib/queries";
import { i18n } from "@/lib/i18n/server";
import { DataTable, StateBadge } from "@/components/ui/data";
import { Alert, EmptyState, Select } from "@/components/ui/form";
import { buttonVariants } from "@/components/ui/button";
import { VIETNAM_PROVINCES } from "@/lib/vietnam-places";
import type { MarketPriceBoardPayload } from "@/modules/prices/types";
import { PriceTrendChart } from "./price-chart";

export async function generateMetadata() {
  const { t } = await i18n();
  return { title: t("Bảng giá phụ phẩm nông nghiệp") };
}

export default async function PricesPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; region?: string; months?: string }>;
}) {
  const [{ t, formatVND, formatDateTime }, sp, categories, supabase] = await Promise.all([
    i18n(),
    searchParams,
    getCategories(),
    createClient(),
  ]);

  const category = sp.category && /^[0-9a-f-]{36}$/i.test(sp.category) ? sp.category : "";
  const region = (sp.region ?? "").trim().slice(0, 80);
  const months = [3, 6, 12].includes(Number(sp.months)) ? Number(sp.months) : 6;

  const { data, error } = await supabase.rpc("get_market_price_board", {
    p_category_id: category || null,
    p_region: region || null,
    p_months: months,
  });

  const board = (data as MarketPriceBoardPayload | null) ?? null;

  return (
    <div className="space-y-6">
      <div className="split-row">
        <div>
          <p className="eyebrow">{t("Dữ liệu thị trường thật")}</p>
          <h1>{t("Bảng giá phụ phẩm nông nghiệp")}</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            {t("Thống kê giá chào bán và giá giao dịch hoàn thành (quy đổi đ/kg) trực tiếp từ dữ liệu AgriCycle. Không tự tạo giá thị trường khi thiếu mẫu.")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/economics" className="ac-btn quiet">
            {t("Tính hiệu quả kinh tế")}
          </Link>
          <Link href="/sourcing" className="ac-btn quiet">
            {t("Ghép cung cầu & Gom hàng")}
          </Link>
        </div>
      </div>

      <form method="get" action="/prices" className="filter-stack">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Select name="category" defaultValue={category} aria-label={t("Danh mục")}>
            <option value="">{t("Mọi danh mục")}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </Select>
          <Select name="region" defaultValue={region} aria-label={t("Khu vực")}>
            <option value="">{t("Tất cả 34 tỉnh/thành")}</option>
            {VIETNAM_PROVINCES.map((p) => (
              <option key={p.code} value={p.name.replace(/^TP\.\s*/i, "")}>{p.name}</option>
            ))}
          </Select>
          <Select name="months" defaultValue={String(months)} aria-label={t("Kỳ thống kê")}>
            <option value="3">{t("3 tháng gần nhất")}</option>
            <option value="6">{t("6 tháng gần nhất")}</option>
            <option value="12">{t("12 tháng gần nhất")}</option>
          </Select>
          <button type="submit" className={buttonVariants({ size: "lg" })}>{t("Cập nhật bảng giá")}</button>
        </div>
      </form>

      {error ? (
        <Alert kind="info">{t("Bảng giá tự động sẽ sẵn sàng sau khi áp migration Phase 4 lên cơ sở dữ liệu.")}</Alert>
      ) : !board ? (
        <EmptyState title={t("Chưa có dữ liệu bảng giá")} />
      ) : (
        <>
          <div className="surface flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Database className="size-4 text-primary" aria-hidden />
              <strong>{t("Nguồn dữ liệu")}:</strong> {board.data_source}
            </span>
            <span>
              <strong>{t("Cập nhật lúc")}:</strong> {formatDateTime(board.updated_at)} · {t("Tối thiểu 2 mẫu để tính trung vị")}
            </span>
          </div>

          <section className="space-y-3">
            <h2 className="text-xl font-semibold">{t("Giá theo danh mục (đ/kg)")}</h2>
            {board.by_category.length === 0 ? (
              <EmptyState title={t("Chưa có mẫu giá phù hợp bộ lọc")} />
            ) : (
              <DataTable
                caption={t("Bảng giá theo danh mục")}
                head={[
                  t("Danh mục"),
                  t("Giá chào bán (Min / Trung vị / Max)"),
                  t("Mẫu chào"),
                  t("Giá giao dịch thành công (Min / Trung vị / Max)"),
                  t("Mẫu khớp"),
                ]}
              >
                {board.by_category.map((row) => (
                  <tr key={row.category_id ?? row.category_name}>
                    <td><strong>{row.category_name}</strong></td>
                    <td className="tabular-nums">
                      {row.ask_sufficient && row.ask_median !== null
                        ? `${formatVND(Number(row.ask_min))} / ${formatVND(Number(row.ask_median))} / ${formatVND(Number(row.ask_max))}`
                        : <StateBadge tone="neutral">{t("Chưa đủ mẫu (< 2)")}</StateBadge>}
                    </td>
                    <td className="tabular-nums">{row.ask_samples}</td>
                    <td className="font-semibold text-primary tabular-nums">
                      {row.tx_sufficient && row.tx_median !== null
                        ? `${formatVND(Number(row.tx_min))} / ${formatVND(Number(row.tx_median))} / ${formatVND(Number(row.tx_max))}`
                        : <StateBadge tone="neutral">{t("Chưa đủ mẫu (< 2)")}</StateBadge>}
                    </td>
                    <td className="tabular-nums">{row.tx_samples}</td>
                  </tr>
                ))}
              </DataTable>
            )}
          </section>

          <section className="surface space-y-3">
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <TrendingUp className="size-5 text-primary" aria-hidden />
              {t("Biểu đồ giá theo thời gian")}
            </h2>
            <PriceTrendChart series={board.monthly_trend} />
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-semibold">{t("Thống kê theo khu vực")}</h2>
            {board.by_region.length === 0 ? (
              <EmptyState title={t("Chưa có dữ liệu theo khu vực")} />
            ) : (
              <DataTable
                caption={t("Giá trung vị theo khu vực")}
                head={[t("Khu vực"), t("Trung vị chào bán (đ/kg)"), t("Mẫu chào"), t("Trung vị giao dịch (đ/kg)"), t("Mẫu khớp")]}
              >
                {board.by_region.map((r) => (
                  <tr key={r.region}>
                    <td><strong>{r.region}</strong></td>
                    <td className="tabular-nums">{r.ask_median !== null ? formatVND(Number(r.ask_median)) : t("Chưa đủ mẫu (< 2)")}</td>
                    <td className="tabular-nums">{r.ask_samples}</td>
                    <td className="font-semibold text-primary tabular-nums">{r.tx_median !== null ? formatVND(Number(r.tx_median)) : t("Chưa đủ mẫu (< 2)")}</td>
                    <td className="tabular-nums">{r.tx_samples}</td>
                  </tr>
                ))}
              </DataTable>
            )}
          </section>
        </>
      )}
    </div>
  );
}
