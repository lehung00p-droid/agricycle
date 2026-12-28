export interface FarmerEconomicsInput {
  quantityKg: number;
  sellingPricePerKgVnd: number;
  collectionCostVnd: number;
  transportCostVnd: number;
  packagingHandlingCostVnd: number;
  avoidedDisposalCostVnd?: number;
}

export interface FarmerEconomicsResult {
  revenueVnd: number;
  totalCostVnd: number;
  netProfitVnd: number;
  profitPerKgVnd: number;
  marginPct: number;
  avoidedDisposalCostVnd: number;
  totalBenefitWithDisposalVnd: number;
}

export interface BuyerEconomicsInput {
  quantityKg: number;
  materialUnitPricePerKgVnd: number;
  logisticsCostVnd: number;
  handlingProcessingCostVnd: number;
  /** Strictly user-supplied baseline reference price (VND/kg). Never fabricated. */
  referencePricePerKgVnd?: number | null;
}

export interface BuyerEconomicsResult {
  materialCostVnd: number;
  logisticsCostVnd: number;
  handlingCostVnd: number;
  totalProcurementCostVnd: number;
  avgCostPerKgVnd: number;
  referenceTotalVnd: number | null;
  savingsVnd: number | null;
  savingsPct: number | null;
}

const cleanNonNeg = (v: number | undefined | null) =>
  typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0;

export function calculateFarmerEconomics(input: FarmerEconomicsInput): FarmerEconomicsResult {
  const qty = cleanNonNeg(input.quantityKg);
  const price = cleanNonNeg(input.sellingPricePerKgVnd);
  const collection = cleanNonNeg(input.collectionCostVnd);
  const transport = cleanNonNeg(input.transportCostVnd);
  const packaging = cleanNonNeg(input.packagingHandlingCostVnd);
  const avoided = cleanNonNeg(input.avoidedDisposalCostVnd);

  const revenueVnd = Math.round(qty * price);
  const totalCostVnd = Math.round(collection + transport + packaging);
  const netProfitVnd = revenueVnd - totalCostVnd;
  const profitPerKgVnd = qty > 0 ? Math.round(netProfitVnd / qty) : 0;
  const marginPct = revenueVnd > 0 ? Math.round((netProfitVnd / revenueVnd) * 1000) / 10 : 0;

  return {
    revenueVnd,
    totalCostVnd,
    netProfitVnd,
    profitPerKgVnd,
    marginPct,
    avoidedDisposalCostVnd: Math.round(avoided),
    totalBenefitWithDisposalVnd: netProfitVnd + Math.round(avoided),
  };
}

export function calculateBuyerEconomics(input: BuyerEconomicsInput): BuyerEconomicsResult {
  const qty = cleanNonNeg(input.quantityKg);
  const unitPrice = cleanNonNeg(input.materialUnitPricePerKgVnd);
  const logistics = cleanNonNeg(input.logisticsCostVnd);
  const handling = cleanNonNeg(input.handlingProcessingCostVnd);
  const refPrice = cleanNonNeg(input.referencePricePerKgVnd);

  const materialCostVnd = Math.round(qty * unitPrice);
  const logisticsCostVnd = Math.round(logistics);
  const handlingCostVnd = Math.round(handling);
  const totalProcurementCostVnd = materialCostVnd + logisticsCostVnd + handlingCostVnd;
  const avgCostPerKgVnd = qty > 0 ? Math.round(totalProcurementCostVnd / qty) : 0;

  if (refPrice <= 0 || qty <= 0) {
    return {
      materialCostVnd,
      logisticsCostVnd,
      handlingCostVnd,
      totalProcurementCostVnd,
      avgCostPerKgVnd,
      referenceTotalVnd: null,
      savingsVnd: null,
      savingsPct: null,
    };
  }

  const referenceTotalVnd = Math.round(qty * refPrice);
  const savingsVnd = referenceTotalVnd - totalProcurementCostVnd;
  const savingsPct = Math.round((savingsVnd / referenceTotalVnd) * 1000) / 10;

  return {
    materialCostVnd,
    logisticsCostVnd,
    handlingCostVnd,
    totalProcurementCostVnd,
    avgCostPerKgVnd,
    referenceTotalVnd,
    savingsVnd,
    savingsPct,
  };
}
