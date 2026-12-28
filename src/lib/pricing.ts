export interface BulkTier {
  min_qty: number;
  unit_price: number;
}

export interface QuoteInputLine {
  listingId: string;
  basePrice: number;
  bulkTiers?: BulkTier[] | null;
  quantity: number;
  stock: number;
  minOrderQty?: number | null;
  available: boolean;
}

export interface QuotedLine {
  listingId: string;
  basePrice: number;
  unitPrice: number;
  lineTotal: number;
  discountPerUnit: number;
  minOrderQty: number;
  belowMoq: boolean;
  overStock: boolean;
  unavailable: boolean;
}

export interface CartQuote {
  lines: QuotedLine[];
  subtotal: number;
  shippingFee: number;
  total: number;
  blocked: boolean;
}

/**
 * Mirrors SQL public.effective_unit_price(base_price, bulk_tiers, qty) using integer VND math.
 * Returns the lowest valid tier unit_price whose min_qty <= qty and unit_price <= basePrice.
 */
export function effectiveUnitPrice(
  basePrice: number,
  bulkTiers: BulkTier[] | null | undefined,
  qty: number
): number {
  const base = Math.round(Number(basePrice));
  if (!Number.isFinite(base) || base <= 0) return 0;
  const q = Math.floor(Number(qty));
  if (!Number.isFinite(q) || q <= 0 || !Array.isArray(bulkTiers) || bulkTiers.length === 0) {
    return base;
  }
  let best = base;
  for (const tier of bulkTiers) {
    const minQty = Math.floor(Number(tier?.min_qty));
    const unitPrice = Math.round(Number(tier?.unit_price));
    if (
      Number.isFinite(minQty) &&
      minQty > 0 &&
      minQty <= q &&
      Number.isFinite(unitPrice) &&
      unitPrice > 0 &&
      unitPrice <= base &&
      unitPrice < best
    ) {
      best = unitPrice;
    }
  }
  return best;
}

export function normalizeBulkTiers(raw: unknown): BulkTier[] {
  if (!Array.isArray(raw)) return [];
  const out: BulkTier[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const minQty = Math.floor(Number((item as { min_qty?: unknown }).min_qty));
    const unitPrice = Math.round(Number((item as { unit_price?: unknown }).unit_price));
    if (Number.isFinite(minQty) && minQty >= 2 && Number.isFinite(unitPrice) && unitPrice > 0) {
      out.push({ min_qty: minQty, unit_price: unitPrice });
    }
  }
  return out.sort((a, b) => a.min_qty - b.min_qty);
}

/**
 * Shared integer-VND quote engine mirroring place_order subtotal + shipping fee rules.
 */
export function quoteCartLines(
  items: QuoteInputLine[],
  opts: { deliveryMethod: "ship" | "pickup"; flatFee: number; freeOver: number }
): CartQuote {
  const lines: QuotedLine[] = items.map((item) => {
    const qty = Math.max(0, Math.floor(Number(item.quantity) || 0));
    const basePrice = Math.round(Number(item.basePrice) || 0);
    const minOrderQty = Math.max(1, Math.floor(Number(item.minOrderQty ?? 1) || 1));
    const unitPrice = effectiveUnitPrice(basePrice, item.bulkTiers, qty);
    const lineTotal = unitPrice * qty;
    const unavailable = !item.available;
    const overStock = item.available && qty > item.stock;
    const belowMoq = item.available && qty < minOrderQty;
    return {
      listingId: item.listingId,
      basePrice,
      unitPrice,
      lineTotal,
      discountPerUnit: Math.max(0, basePrice - unitPrice),
      minOrderQty,
      belowMoq,
      overStock,
      unavailable,
    };
  });

  const subtotal = lines.reduce((sum, l) => sum + l.lineTotal, 0);
  const flatFee = Math.max(0, Math.round(Number(opts.flatFee) || 0));
  const freeOver = Math.max(0, Math.round(Number(opts.freeOver) || 0));
  const shippingFee =
    opts.deliveryMethod === "pickup" ? 0 : freeOver > 0 && subtotal >= freeOver ? 0 : flatFee;

  return {
    lines,
    subtotal,
    shippingFee,
    total: subtotal + shippingFee,
    blocked: lines.some((l) => l.unavailable || l.overStock || l.belowMoq),
  };
}
