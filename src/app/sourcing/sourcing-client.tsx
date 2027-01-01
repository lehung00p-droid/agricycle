"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Search, Loader2, Layers, Scale, ShoppingCart, Save, AlertTriangle, CheckCircle2 } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { useToast } from "@/components/ui/toast";
import { useCartStore } from "@/lib/cart-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, EmptyState, Select } from "@/components/ui/form";
import { DataTable, StateBadge } from "@/components/ui/data";
import { VietnamPlacePicker, type PlaceValue } from "@/components/domain/vietnam-place-picker";
import {
  runSourcingSearch,
  saveConsolidationPlanAction,
  type SourcingSearchResponse,
} from "@/modules/sourcing/actions";
import type { ConsolidationStrategy } from "@/modules/sourcing/matcher";

const EMPTY_PLACE: PlaceValue = { label: "", province: "", lat: null, lng: null };

export function SourcingClient({
  categories,
  loggedIn,
}: {
  categories: { id: string; name: string }[];
  loggedIn: boolean;
}) {
  const { t, locale, formatVND, formatKg } = useI18n();
  const toast = useToast();
  const addItem = useCartStore((s) => s.addItem);

  const [tab, setTab] = useState<"match" | "aggregate" | "tco">("match");
  const [categoryId, setCategoryId] = useState("");
  const [keyword, setKeyword] = useState("");
  const [targetKg, setTargetKg] = useState("20000");
  const [maxMoisture, setMaxMoisture] = useState("");
  const [targetPrice, setTargetPrice] = useState("");
  const [harvestWindow, setHarvestWindow] = useState("");
  const [destination, setDestination] = useState<PlaceValue>(EMPTY_PLACE);
  const [strategy, setStrategy] = useState<ConsolidationStrategy>("lowest_landed_cost");

  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [savedPlanId, setSavedPlanId] = useState<string | null>(null);
  const [data, setData] = useState<SourcingSearchResponse | null>(null);

  function executeSearch(nextStrategy: ConsolidationStrategy = strategy) {
    setError(null);
    setSavedPlanId(null);
    start(async () => {
      try {
        const res = await runSourcingSearch({
          categoryId,
          keyword,
          targetKg: Number(targetKg),
          maxMoisturePct: maxMoisture,
          targetPricePerKg: targetPrice,
          region: destination.province || destination.label,
          harvestWindow,
          destLat: destination.lat,
          destLng: destination.lng,
          strategy: nextStrategy,
        });
        if (!res.ok) {
          setError(res.error);
          return;
        }
        setData(res.data ?? null);
      } catch {
        setError(t("Không thể tìm nguồn cung lúc này. Vui lòng thử lại."));
      }
    });
  }

  function addPlanToCart() {
    if (!data || data.plan.allocations.length === 0) return;
    for (const a of data.plan.allocations) {
      addItem(
        {
          listingId: a.listingId,
          farmerId: a.farmerId,
          title: a.title,
          price: a.baseUnitPriceVnd,
          unit: a.unit,
          imageUrl: a.imageUrl,
          stock: a.stock,
          minOrderQty: a.minOrderQty,
          bulkTiers: a.bulkTiers,
        },
        a.allocatedQty
      );
    }
    toast(t("Đã thêm toàn bộ phương án gom hàng vào giỏ."));
  }

  function savePlan() {
    if (!data || data.plan.allocations.length === 0) return;
    setError(null);
    start(async () => {
      try {
        const title = `${t("Kế hoạch gom")} ${formatKg(data.plan.targetKg, 0)} kg${keyword ? ` · ${keyword}` : ""}`;
        const res = await saveConsolidationPlanAction({
          title,
          categoryId: categoryId || null,
          targetKg: data.plan.targetKg,
          deliveryRegion: destination.label || destination.province,
          logisticsVnd: data.plan.logisticsVnd,
          handlingVnd: data.plan.handlingVnd + data.plan.stopFeeVnd,
          items: data.plan.allocations.map((a) => ({
            listing_id: a.listingId,
            allocated_qty: a.allocatedQty,
          })),
        });
        if (!res.ok) {
          setError(res.error);
          return;
        }
        setSavedPlanId(res.data?.planId ?? null);
        toast(t("Đã lưu kế hoạch gom hàng."));
      } catch {
        setError(t("Không thể lưu kế hoạch gom hàng. Vui lòng thử lại."));
      }
    });
  }

  return (
    <div className="space-y-6">
      <form
        className="surface space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          executeSearch();
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-1">
            <Label htmlFor="src-cat">{t("Loại phụ phẩm")}</Label>
            <Select id="src-cat" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">{t("Mọi danh mục")}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="src-kw">{t("Từ khóa")}</Label>
            <Input id="src-kw" value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder={t("VD: vỏ xoài, hạt xoài, cành tỉa...")} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="src-target">{t("Khối lượng cần mua (kg)")}</Label>
            <Input id="src-target" type="number" min={1} value={targetKg} onChange={(e) => setTargetKg(e.target.value)} required />
          </div>
          <div className="space-y-1">
            <Label htmlFor="src-moist">{t("Độ ẩm tối đa (%)")}</Label>
            <Input id="src-moist" type="number" min={0} max={100} step="0.5" value={maxMoisture} onChange={(e) => setMaxMoisture(e.target.value)} placeholder="15" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="src-price">{t("Giá mục tiêu (đ/kg)")}</Label>
            <Input id="src-price" type="number" min={1} value={targetPrice} onChange={(e) => setTargetPrice(e.target.value)} placeholder="2000" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="src-season">{t("Mùa vụ / thời gian giao")}</Label>
            <Input id="src-season" value={harvestWindow} onChange={(e) => setHarvestWindow(e.target.value)} placeholder={t("VD: Đông Xuân, tháng 3")} />
          </div>
        </div>

        <VietnamPlacePicker
          idPrefix="sourcing-dest"
          label={t("Điểm giao hàng (tùy chọn, dùng để ước tính cước đường chim bay)")}
          value={destination}
          onChange={setDestination}
        />

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={pending}>
            {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Search className="size-4" aria-hidden />}
            {t("Tìm & ghép nguồn cung")}
          </Button>
        </div>
      </form>

      {error && <Alert kind="error">{error}</Alert>}

      <div className="ac-tabs" role="tablist" aria-label={t("Chế độ phân tích thu mua")}>
        <button type="button" role="tab" aria-selected={tab === "match"} onClick={() => setTab("match")}>
          <Search className="size-4" aria-hidden />
          {t("Ghép nối thông minh")}
        </button>
        <button type="button" role="tab" aria-selected={tab === "aggregate"} onClick={() => setTab("aggregate")}>
          <Layers className="size-4" aria-hidden />
          {t("Gom hàng nhiều nông hộ")}
        </button>
        <button type="button" role="tab" aria-selected={tab === "tco"} onClick={() => setTab("tco")}>
          <Scale className="size-4" aria-hidden />
          {t("So sánh tổng chi phí (TCO)")}
        </button>
      </div>

      {!data ? (
        <EmptyState
          title={t("Nhập nhu cầu thu mua để hệ thống gợi ý nguồn cung")}
          hint={t("Hệ thống chỉ tính toán dựa trên tin đăng thật đang hoạt động trong cơ sở dữ liệu.")}
        />
      ) : tab === "match" ? (
        data.matches.length === 0 ? (
          <EmptyState title={t("Chưa tìm thấy nguồn cung phù hợp")} hint={t("Thử nới lỏng độ ẩm, từ khóa hoặc danh mục.")} />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {data.matches.map((m) => (
              <article key={m.candidate.id} className="surface space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Link href={`/browse/${m.candidate.id}`} className="font-semibold hover:text-primary hover:underline">
                      {m.candidate.title}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {m.candidate.orgName || t("Nông dân")}
                      {m.candidate.region ? ` · ${m.candidate.region}` : ""}
                    </p>
                  </div>
                  <StateBadge tone={m.score >= 70 ? "success" : m.score >= 50 ? "warning" : "neutral"}>
                    {m.score}/100
                  </StateBadge>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
                  <div className="rounded-lg border p-2">
                    <span className="text-muted-foreground">{t("Giá quy đổi")}</span>
                    <strong className="block text-sm text-primary">{formatVND(m.effectivePricePerKgVnd)}/kg</strong>
                  </div>
                  <div className="rounded-lg border p-2">
                    <span className="text-muted-foreground">{t("Sẵn có")}</span>
                    <strong className="block text-sm">{formatKg(m.availableKg, 0)} kg</strong>
                  </div>
                  <div className="rounded-lg border p-2">
                    <span className="text-muted-foreground">{t("Độ ẩm")}</span>
                    <strong className="block text-sm">{m.candidate.moisturePct != null ? `${m.candidate.moisturePct}%` : "—"}</strong>
                  </div>
                </div>
                {m.reasons.length > 0 && (
                  <ul className="space-y-1 text-xs text-muted-foreground">
                    {m.reasons.map((r) => (
                      <li key={r} className="flex items-center gap-1.5">
                        <CheckCircle2 className="size-3.5 shrink-0 text-primary" aria-hidden />
                        {r}
                      </li>
                    ))}
                  </ul>
                )}
                {m.warnings.length > 0 && (
                  <ul className="space-y-1 text-xs text-amber-800">
                    {m.warnings.map((w) => (
                      <li key={w} className="flex items-center gap-1.5">
                        <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
                        {w}
                      </li>
                    ))}
                  </ul>
                )}
                {m.estimatedLogisticsVnd !== null && (
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {t("Cước tham khảo đường chim bay")}: {formatVND(m.estimatedLogisticsVnd)} (~{m.estimatedDistanceKm} km)
                  </p>
                )}
              </article>
            ))}
          </div>
        )
      ) : tab === "aggregate" ? (
        <div className="space-y-4">
          <div className="surface space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold">{t("Phân bổ gom hàng nhiều nông hộ")}</h2>
                <p className="text-sm text-muted-foreground tabular-nums">
                  {t("Đã gom")} <strong>{formatKg(data.plan.allocatedKg, 0)}</strong> / {formatKg(data.plan.targetKg, 0)} kg ({data.plan.coveragePct}%)
                </p>
              </div>
              <Select
                aria-label={t("Chiến lược gom hàng")}
                className="w-auto"
                value={strategy}
                onChange={(e) => {
                  const next = e.target.value as ConsolidationStrategy;
                  setStrategy(next);
                  executeSearch(next);
                }}
              >
                <option value="lowest_landed_cost">{t("Tối ưu tổng chi phí")}</option>
                <option value="lowest_material_cost">{t("Giá nguyên liệu thấp nhất")}</option>
                <option value="fewest_stops">{t("Ít điểm lấy hàng nhất")}</option>
              </Select>
            </div>
            <div className="progress-track" aria-hidden>
              <div className="progress-fill" style={{ width: `${data.plan.coveragePct}%` }} />
            </div>
            {data.plan.shortfallKg > 0 && (
              <Alert kind="warning">
                {t("Còn thiếu")} <strong>{formatKg(data.plan.shortfallKg, 0)} kg</strong> {t("so với mục tiêu do nguồn hàng hiện có chưa đủ.")}
              </Alert>
            )}
            {data.plan.logisticsReason && (
              <p className="text-xs text-muted-foreground">{data.plan.logisticsReason}</p>
            )}
          </div>

          {data.plan.allocations.length === 0 ? (
            <EmptyState title={t("Chưa có phân bổ khả dụng")} />
          ) : (
            <>
              <DataTable
                caption={t("Bảng phân bổ gom hàng")}
                head={[t("Nguồn hàng"), t("Khu vực"), t("Phân bổ"), t("Khối lượng (kg)"), t("Đơn giá áp dụng"), t("Thành tiền")]}
              >
                {data.plan.allocations.map((a) => (
                  <tr key={a.listingId}>
                    <td>
                      <Link href={`/browse/${a.listingId}`} className="font-semibold hover:text-primary hover:underline">
                        {a.title}
                      </Link>
                    </td>
                    <td>{a.region || "—"}</td>
                    <td className="tabular-nums">{a.allocatedQty} {a.unit}</td>
                    <td className="tabular-nums">{formatKg(a.allocatedKg, 0)}</td>
                    <td className="tabular-nums">
                      {formatVND(a.unitPriceVnd)}
                      {a.bulkDiscountVnd > 0 && (
                        <span className="ml-1 text-xs text-primary">(-{formatVND(a.bulkDiscountVnd)})</span>
                      )}
                    </td>
                    <td className="font-semibold text-primary tabular-nums">{formatVND(a.materialNetVnd)}</td>
                  </tr>
                ))}
              </DataTable>

              <div className="surface space-y-3">
                <dl className="ledger">
                  <dt>{t("Tiền nguyên liệu (giá sỉ)")}</dt>
                  <dd>{formatVND(data.plan.materialNetVnd)}</dd>
                  <dt>{t("Tiết kiệm nhờ giá sỉ")}</dt>
                  <dd>{formatVND(data.plan.bulkDiscountVnd)}</dd>
                  <dt>{t("Chi phí vận chuyển (ước tính)")}</dt>
                  <dd>{data.plan.logisticsEstimated && data.plan.logisticsVnd !== null ? formatVND(data.plan.logisticsVnd) : t("Chưa đủ tọa độ")}</dd>
                  <dt>{t("Bốc xếp & phụ phí điểm dừng")}</dt>
                  <dd>{formatVND(data.plan.handlingVnd + data.plan.stopFeeVnd)}</dd>
                  <dt className="font-semibold text-foreground">{t("Tổng chi phí dự kiến")}</dt>
                  <dd className="text-lg text-primary">{formatVND(data.plan.totalTcoVnd)}</dd>
                  <dt>{t("Chi phí bình quân / kg")}</dt>
                  <dd>{formatVND(data.plan.avgCostPerKgVnd)} / kg</dd>
                </dl>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" onClick={addPlanToCart}>
                    <ShoppingCart className="size-4" aria-hidden />
                    {t("Thêm cả phương án vào giỏ hàng")}
                  </Button>
                  {loggedIn ? (
                    <Button type="button" variant="outline" disabled={pending} onClick={savePlan}>
                      <Save className="size-4" aria-hidden />
                      {t("Lưu kế hoạch gom")}
                    </Button>
                  ) : (
                    <Link href="/login?next=/sourcing" className="ac-btn quiet">
                      {t("Đăng nhập để lưu kế hoạch")}
                    </Link>
                  )}
                </div>
                {savedPlanId && (
                  <Alert kind="success">
                    {t("Đã lưu kế hoạch gom hàng")} · <code>#{savedPlanId.slice(0, 8).toUpperCase()}</code>
                  </Alert>
                )}
              </div>
            </>
          )}
        </div>
      ) : (
        data.options.length === 0 ? (
          <EmptyState title={t("Chưa có phương án để so sánh")} />
        ) : (
          <div className="space-y-4">
            <DataTable
              caption={t("So sánh tổng chi phí thu mua (TCO)")}
              head={[
                t("Phương án"),
                t("Số nguồn"),
                t("Đáp ứng"),
                t("Tiền hàng (giá sỉ)"),
                t("Vận chuyển"),
                t("Bốc xếp & dừng"),
                t("Tổng TCO"),
                t("đ/kg"),
              ]}
            >
              {data.options.map((opt, idx) => (
                <tr key={opt.id} className={idx === 0 ? "bg-muted/40" : undefined}>
                  <td>
                    <strong>{locale === "en" ? opt.labelEn : opt.labelVi}</strong>
                    {idx === 0 && <span className="ml-2"><StateBadge tone="success">{t("Thấp nhất")}</StateBadge></span>}
                    {opt.vehicleLabelVi && (
                      <p className="text-xs text-muted-foreground">
                        {opt.vehicleLabelVi} · {opt.trips} {t("chuyến")}
                      </p>
                    )}
                  </td>
                  <td className="tabular-nums">{opt.allocations.length}</td>
                  <td className="tabular-nums">{opt.coveragePct}%</td>
                  <td className="tabular-nums">{formatVND(opt.materialNetVnd)}</td>
                  <td className="tabular-nums">{opt.logisticsEstimated && opt.logisticsVnd !== null ? formatVND(opt.logisticsVnd) : "—"}</td>
                  <td className="tabular-nums">{formatVND(opt.handlingVnd + opt.stopFeeVnd)}</td>
                  <td className="font-semibold text-primary tabular-nums">{formatVND(opt.totalTcoVnd)}</td>
                  <td className="font-semibold tabular-nums">{formatVND(opt.avgCostPerKgVnd)}</td>
                </tr>
              ))}
            </DataTable>
            <p className="text-xs text-muted-foreground">
              {t("Chi phí vận chuyển trong bảng TCO là ước tính đường chim bay tham khảo — không phải báo giá vận tải chính thức.")}
            </p>
          </div>
        )
      )}
    </div>
  );
}
