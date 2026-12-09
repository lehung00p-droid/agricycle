/**
 * Ước tính giảm phát thải. Công thức khớp với hàm `place_order` trong DB:
 * co2e_kg = quantity × weight_per_unit_kg × co2e_factor (kg CO2e / kg), làm tròn 4 chữ số.
 * DB là nguồn sự thật; hàm này chỉ dùng để HIỂN THỊ ước tính trước khi mua.
 */
export const DEFAULT_UNIT_WEIGHTS: Record<string, number> = { kg: 1, "tấn": 1000 };

export function unitWeightKg(weights: Record<string, number> | null | undefined, unit: string): number {
  const w = weights?.[unit] ?? DEFAULT_UNIT_WEIGHTS[unit];
  return typeof w === "number" && Number.isFinite(w) && w > 0 ? w : 0;
}

export function calcCo2e(
  quantity: number,
  unit: string,
  factorKgPerKg: number | null | undefined,
  weights?: Record<string, number> | null
): number {
  if (!Number.isFinite(quantity) || quantity <= 0) return 0;
  const f = factorKgPerKg ?? 0;
  if (!(f > 0)) return 0;
  return Math.round(quantity * unitWeightKg(weights, unit) * f * 10000) / 10000;
}

/** Thông điệp kèm giải thích để hiển thị: không gọi là "tín chỉ carbon". */
export const CARBON_LABEL = "Ước tính giảm phát thải (kg CO₂e)";
