export type FeePayer = "seller" | "buyer" | "split";
export type DataScope = "pilot" | "demo" | "production";

export interface FeeCalculationInput {
  grossVnd: number;
  rateBps: number;
  waiverPct?: number;
  refundedVnd?: number;
  feeVersion: string;
  payer: FeePayer;
  liveChargingEnabled?: boolean;
}

export interface FeeCalculationResult {
  feeVersion: string;
  payer: FeePayer;
  grossVnd: number;
  refundedVnd: number;
  netGrossVnd: number;
  rateBps: number;
  waiverPct: number;
  calculatedFeeVnd: number;
  waivedVnd: number;
  netFeeVnd: number;
  chargedLive: boolean;
}

export function calculateCommercialFee(input: FeeCalculationInput): FeeCalculationResult {
  const {
    grossVnd,
    rateBps,
    waiverPct = 0,
    refundedVnd = 0,
    feeVersion,
    payer,
    liveChargingEnabled = false,
  } = input;

  if (!Number.isFinite(grossVnd) || grossVnd < 0) {
    throw new Error("grossVnd must be a finite non-negative number");
  }
  if (!Number.isFinite(refundedVnd) || refundedVnd < 0) {
    throw new Error("refundedVnd must be a finite non-negative number");
  }
  if (!Number.isFinite(rateBps) || rateBps < 0 || rateBps > 3000) {
    throw new Error("rateBps must be between 0 and 3000");
  }
  if (!Number.isFinite(waiverPct) || waiverPct < 0 || waiverPct > 100) {
    throw new Error("waiverPct must be between 0 and 100");
  }
  if (!feeVersion.trim()) {
    throw new Error("feeVersion is required");
  }

  const roundedGross = Math.round(grossVnd);
  const clampedRefund = Math.min(roundedGross, Math.round(refundedVnd));
  const netGrossVnd = Math.max(0, roundedGross - clampedRefund);
  const calculatedFeeVnd = Math.round((netGrossVnd * rateBps) / 10000);
  const waivedVnd = Math.round((calculatedFeeVnd * waiverPct) / 100);
  const netFeeVnd = Math.max(0, calculatedFeeVnd - waivedVnd);
  const chargedLive = Boolean(liveChargingEnabled) && netFeeVnd > 0;

  return {
    feeVersion: feeVersion.trim(),
    payer,
    grossVnd: roundedGross,
    refundedVnd: clampedRefund,
    netGrossVnd,
    rateBps,
    waiverPct,
    calculatedFeeVnd,
    waivedVnd,
    netFeeVnd,
    chargedLive,
  };
}

export interface KpiOrderRecord {
  orderId: string;
  scope: DataScope;
  status: "pending" | "confirmed" | "shipping" | "completed" | "cancelled";
  buyerId: string;
  sellerId: string;
  netTotalVnd: number;
  netFeeVnd: number;
  chargedLive: boolean;
  hasEsgEvidence?: boolean;
  promisedAt?: string | null;
  deliveredAt?: string | null;
}

export interface OperationalKpiReport {
  scope: DataScope;
  totalOrders: number;
  completedOrders: number;
  cancelledOrders: number;
  activeBuyerCount: number;
  activeSellerCount: number;
  repeatBuyerCount: number;
  repeatBuyerRate: number | null;
  fillRate: number | null;
  gmvVnd: number;
  estimatedRevenueVnd: number;
  liveRevenueVnd: number;
  onTimeDeliveryRate: number | null;
  onTimeSampleSize: number;
  esgCoveredOrders: number;
  esgCoverageRate: number | null;
  cacVnd: number | null;
  contributionMarginVnd: number | null;
  warnings: string[];
}

export function computeOperationalKpis(
  records: KpiOrderRecord[],
  scope: DataScope,
  opts?: { marketingSpendVnd?: number | null; directVariableCostVnd?: number | null }
): OperationalKpiReport {
  const warnings: string[] = [];
  const seenIds = new Set<string>();
  const scoped: KpiOrderRecord[] = [];
  let droppedDuplicates = 0;

  for (const r of records) {
    if (r.scope !== scope) continue;
    if (seenIds.has(r.orderId)) {
      droppedDuplicates += 1;
      continue;
    }
    seenIds.add(r.orderId);
    scoped.push(r);
  }

  if (droppedDuplicates > 0) {
    warnings.push(`deduplicated_${droppedDuplicates}_orders`);
  }

  const totalOrders = scoped.length;
  const completed = scoped.filter((r) => r.status === "completed");
  const cancelled = scoped.filter((r) => r.status === "cancelled");
  const nonCancelled = scoped.filter((r) => r.status !== "cancelled");

  const buyerCounts = new Map<string, number>();
  const sellerSet = new Set<string>();
  for (const r of nonCancelled) {
    buyerCounts.set(r.buyerId, (buyerCounts.get(r.buyerId) ?? 0) + 1);
    sellerSet.add(r.sellerId);
  }

  const activeBuyerCount = buyerCounts.size;
  const activeSellerCount = sellerSet.size;
  const repeatBuyerCount = Array.from(buyerCounts.values()).filter((c) => c >= 2).length;
  const repeatBuyerRate = activeBuyerCount > 0 ? repeatBuyerCount / activeBuyerCount : null;
  const fillRate = totalOrders > 0 ? completed.length / totalOrders : null;

  let gmvVnd = 0;
  let estimatedRevenueVnd = 0;
  let liveRevenueVnd = 0;
  let esgCoveredOrders = 0;
  let onTimeSampleSize = 0;
  let onTimeHits = 0;

  for (const r of completed) {
    gmvVnd += Math.round(r.netTotalVnd);
    estimatedRevenueVnd += Math.round(r.netFeeVnd);
    if (r.chargedLive) {
      liveRevenueVnd += Math.round(r.netFeeVnd);
    }
    if (r.hasEsgEvidence) {
      esgCoveredOrders += 1;
    }
    if (r.promisedAt && r.deliveredAt) {
      const promised = Date.parse(r.promisedAt);
      const delivered = Date.parse(r.deliveredAt);
      if (Number.isFinite(promised) && Number.isFinite(delivered)) {
        onTimeSampleSize += 1;
        if (delivered <= promised) onTimeHits += 1;
      }
    }
  }

  const onTimeDeliveryRate = onTimeSampleSize > 0 ? onTimeHits / onTimeSampleSize : null;
  if (completed.length > 0 && onTimeSampleSize === 0) {
    warnings.push("missing_delivery_timestamps");
  }

  const esgCoverageRate = completed.length > 0 ? esgCoveredOrders / completed.length : null;
  const cacVnd =
    opts?.marketingSpendVnd != null && Number.isFinite(opts.marketingSpendVnd) && activeBuyerCount > 0
      ? Math.round(opts.marketingSpendVnd / activeBuyerCount)
      : null;
  const contributionMarginVnd =
    opts?.directVariableCostVnd != null && Number.isFinite(opts.directVariableCostVnd)
      ? liveRevenueVnd - Math.round(opts.directVariableCostVnd)
      : null;

  return {
    scope,
    totalOrders,
    completedOrders: completed.length,
    cancelledOrders: cancelled.length,
    activeBuyerCount,
    activeSellerCount,
    repeatBuyerCount,
    repeatBuyerRate,
    fillRate,
    gmvVnd,
    estimatedRevenueVnd,
    liveRevenueVnd,
    onTimeDeliveryRate,
    onTimeSampleSize,
    esgCoveredOrders,
    esgCoverageRate,
    cacVnd,
    contributionMarginVnd,
    warnings,
  };
}
