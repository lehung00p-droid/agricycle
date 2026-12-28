"use client";

import { useMemo, useState } from "react";
import { useI18n } from "@/lib/i18n/client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert } from "@/components/ui/form";
import {
  calculateBuyerEconomics,
  calculateFarmerEconomics,
} from "@/modules/economics/calculator";

export function EconomicsClient() {
  const { t, formatVND } = useI18n();
  const [tab, setTab] = useState<"farmer" | "buyer">("farmer");

  // Farmer state
  const [fQty, setFQty] = useState("5000");
  const [fPrice, setFPrice] = useState("2000");
  const [fCollection, setFCollection] = useState("1500000");
  const [fTransport, setFTransport] = useState("1200000");
  const [fPackaging, setFPackaging] = useState("500000");
  const [fAvoided, setFAvoided] = useState("0");

  // Buyer state
  const [bQty, setBQty] = useState("10000");
  const [bUnitPrice, setBUnitPrice] = useState("1800");
  const [bLogistics, setBLogistics] = useState("2500000");
  const [bHandling, setBHandling] = useState("800000");
  const [bRefPrice, setBRefPrice] = useState("");

  const farmerRes = useMemo(
    () =>
      calculateFarmerEconomics({
        quantityKg: Number(fQty),
        sellingPricePerKgVnd: Number(fPrice),
        collectionCostVnd: Number(fCollection),
        transportCostVnd: Number(fTransport),
        packagingHandlingCostVnd: Number(fPackaging),
        avoidedDisposalCostVnd: Number(fAvoided),
      }),
    [fQty, fPrice, fCollection, fTransport, fPackaging, fAvoided]
  );

  const buyerRes = useMemo(
    () =>
      calculateBuyerEconomics({
        quantityKg: Number(bQty),
        materialUnitPricePerKgVnd: Number(bUnitPrice),
        logisticsCostVnd: Number(bLogistics),
        handlingProcessingCostVnd: Number(bHandling),
        referencePricePerKgVnd: bRefPrice.trim() === "" ? null : Number(bRefPrice),
      }),
    [bQty, bUnitPrice, bLogistics, bHandling, bRefPrice]
  );

  const buyerTotal = Math.max(1, buyerRes.totalProcurementCostVnd);
  const matPct = Math.round((buyerRes.materialCostVnd / buyerTotal) * 100);
  const logPct = Math.round((buyerRes.logisticsCostVnd / buyerTotal) * 100);

  return (
    <div className="space-y-6">
      <div className="ac-tabs" role="tablist" aria-label={t("Chọn đối tượng tính toán")}>
        <button type="button" role="tab" aria-selected={tab === "farmer"} onClick={() => setTab("farmer")}>
          {t("Hiệu quả cho Nông dân / HTX")}
        </button>
        <button type="button" role="tab" aria-selected={tab === "buyer"} onClick={() => setTab("buyer")}>
          {t("Hiệu quả cho Doanh nghiệp thu mua")}
        </button>
      </div>

      <Alert kind="info">
        {t("Mọi con số so sánh và giá tham chiếu đều do bạn tự nhập. Hệ thống không tự tạo giá đối thủ hay cam kết lợi nhuận.")}
      </Alert>

      {tab === "farmer" ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="surface space-y-4">
            <h2 className="text-lg font-semibold">{t("Thông số đầu vào (Nông dân / HTX)")}</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="ec-f-qty">{t("Khối lượng bán (kg)")}</Label>
                <Input id="ec-f-qty" type="number" min={1} value={fQty} onChange={(e) => setFQty(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="ec-f-price">{t("Giá bán (đ/kg)")}</Label>
                <Input id="ec-f-price" type="number" min={0} value={fPrice} onChange={(e) => setFPrice(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="ec-f-col">{t("Chi phí thu gom (VND)")}</Label>
                <Input id="ec-f-col" type="number" min={0} value={fCollection} onChange={(e) => setFCollection(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="ec-f-trans">{t("Chi phí vận chuyển (VND)")}</Label>
                <Input id="ec-f-trans" type="number" min={0} value={fTransport} onChange={(e) => setFTransport(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="ec-f-pack">{t("Đóng gói & bốc xếp (VND)")}</Label>
                <Input id="ec-f-pack" type="number" min={0} value={fPackaging} onChange={(e) => setFPackaging(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="ec-f-avoid">{t("Chi phí xử lý tránh được (VND, tùy chọn)")}</Label>
                <Input id="ec-f-avoid" type="number" min={0} value={fAvoided} onChange={(e) => setFAvoided(e.target.value)} />
              </div>
            </div>
          </div>

          <div className="surface space-y-4">
            <h2 className="text-lg font-semibold">{t("Kết quả dự kiến")}</h2>
            <div className="grid grid-cols-2 gap-3 tabular-nums">
              <div className="rounded-xl border p-3">
                <p className="text-xs text-muted-foreground">{t("Doanh thu bán phụ phẩm")}</p>
                <strong className="mt-1 block text-xl text-primary">{formatVND(farmerRes.revenueVnd)}</strong>
              </div>
              <div className="rounded-xl border p-3">
                <p className="text-xs text-muted-foreground">{t("Lợi nhuận ròng dự kiến")}</p>
                <strong className={`mt-1 block text-xl ${farmerRes.netProfitVnd >= 0 ? "text-primary" : "text-destructive"}`}>
                  {formatVND(farmerRes.netProfitVnd)}
                </strong>
              </div>
            </div>
            <dl className="ledger">
              <dt>{t("Tổng chi phí")}</dt>
              <dd>{formatVND(farmerRes.totalCostVnd)}</dd>
              <dt>{t("Lợi nhuận bình quân / kg")}</dt>
              <dd>{formatVND(farmerRes.profitPerKgVnd)} / kg</dd>
              <dt>{t("Biên lợi nhuận")}</dt>
              <dd>{farmerRes.marginPct}%</dd>
              {farmerRes.avoidedDisposalCostVnd > 0 && (
                <>
                  <dt>{t("Tổng lợi ích (gồm phí xử lý tránh được)")}</dt>
                  <dd className="text-primary">{formatVND(farmerRes.totalBenefitWithDisposalVnd)}</dd>
                </>
              )}
            </dl>
          </div>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="surface space-y-4">
            <h2 className="text-lg font-semibold">{t("Thông số thu mua (Doanh nghiệp)")}</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="ec-b-qty">{t("Khối lượng thu mua (kg)")}</Label>
                <Input id="ec-b-qty" type="number" min={1} value={bQty} onChange={(e) => setBQty(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="ec-b-price">{t("Đơn giá nguyên liệu (đ/kg)")}</Label>
                <Input id="ec-b-price" type="number" min={0} value={bUnitPrice} onChange={(e) => setBUnitPrice(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="ec-b-log">{t("Chi phí Logistics (VND)")}</Label>
                <Input id="ec-b-log" type="number" min={0} value={bLogistics} onChange={(e) => setBLogistics(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="ec-b-hand">{t("Bốc xếp / sơ chế (VND)")}</Label>
                <Input id="ec-b-hand" type="number" min={0} value={bHandling} onChange={(e) => setBHandling(e.target.value)} />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="ec-b-ref">{t("Đơn giá phương án tham chiếu do bạn nhập (đ/kg, tùy chọn)")}</Label>
                <Input id="ec-b-ref" type="number" min={1} value={bRefPrice} onChange={(e) => setBRefPrice(e.target.value)} placeholder={t("VD: 2400 (để trống nếu chưa có)")} />
              </div>
            </div>
          </div>

          <div className="surface space-y-4">
            <h2 className="text-lg font-semibold">{t("Cơ cấu chi phí & Mức tiết kiệm")}</h2>
            <div className="grid grid-cols-2 gap-3 tabular-nums">
              <div className="rounded-xl border p-3">
                <p className="text-xs text-muted-foreground">{t("Tổng chi phí thu mua")}</p>
                <strong className="mt-1 block text-xl text-primary">{formatVND(buyerRes.totalProcurementCostVnd)}</strong>
              </div>
              <div className="rounded-xl border p-3">
                <p className="text-xs text-muted-foreground">{t("Chi phí bình quân / kg")}</p>
                <strong className="mt-1 block text-xl">{formatVND(buyerRes.avgCostPerKgVnd)} / kg</strong>
              </div>
            </div>

            <div className="space-y-1.5 text-xs">
              <p className="text-muted-foreground tabular-nums">
                {t("Nguyên liệu")}: {matPct}% · Logistics: {logPct}% · {t("Khác")}: {Math.max(0, 100 - matPct - logPct)}%
              </p>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${matPct}%` }} />
              </div>
            </div>

            <dl className="ledger">
              <dt>{t("Chi phí nguyên liệu")}</dt>
              <dd>{formatVND(buyerRes.materialCostVnd)}</dd>
              <dt>{t("Chi phí Logistics")}</dt>
              <dd>{formatVND(buyerRes.logisticsCostVnd)}</dd>
              <dt>{t("Bốc xếp / sơ chế")}</dt>
              <dd>{formatVND(buyerRes.handlingCostVnd)}</dd>
              {buyerRes.savingsVnd !== null && buyerRes.referenceTotalVnd !== null ? (
                <>
                  <dt>{t("Tổng theo phương án tham chiếu")}</dt>
                  <dd>{formatVND(buyerRes.referenceTotalVnd)}</dd>
                  <dt className="font-semibold text-foreground">{t("Mức tiết kiệm so với tham chiếu")}</dt>
                  <dd className={buyerRes.savingsVnd >= 0 ? "text-primary" : "text-destructive"}>
                    {buyerRes.savingsVnd >= 0 ? "+" : ""}{formatVND(buyerRes.savingsVnd)} ({buyerRes.savingsPct}%)
                  </dd>
                </>
              ) : (
                <>
                  <dt>{t("Mức tiết kiệm so với tham chiếu")}</dt>
                  <dd className="text-muted-foreground">{t("Chưa nhập giá tham chiếu")}</dd>
                </>
              )}
            </dl>
          </div>
        </div>
      )}
    </div>
  );
}
