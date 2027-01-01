import { describe, expect, it } from "vitest";
import { matchesQualityFilter, normalizedPricePerKg, sortListingsByNormalizedPrice } from "@/lib/browse-compare";
import { buildCsvErrorReport, escapeCsvCell, parseAndValidateListingCsv } from "@/modules/organizations/csv";

describe("Phase 3 unit — Normalized price compare, quality filter & CSV dedup/export", () => {
  it("QA-03-02: compares 35,000/bó (8kg) vs 5,000/kg and distinguishes null moisture from 0", () => {
    const bale = { id: "a", price: 35000, unit: "bó", unit_weight_kg_override: 8, moisture_pct: 15 };
    const perKg = { id: "b", price: 5000, unit: "kg", moisture_pct: 0 };
    const unknown = { id: "c", price: 10000, unit: "bao", moisture_pct: null };

    expect(normalizedPricePerKg(bale)).toBe(4375);
    expect(normalizedPricePerKg(perKg)).toBe(5000);
    expect(normalizedPricePerKg(unknown)).toBeNull();

    expect(sortListingsByNormalizedPrice([perKg, unknown, bale], "asc").map((i) => i.id)).toEqual(["a", "b", "c"]);
    expect(matchesQualityFilter(perKg, { maxMoisture: 10 })).toBe(true);
    expect(matchesQualityFilter(unknown, { maxMoisture: 10 })).toBe(false);
    expect(matchesQualityFilter(unknown, { maxMoisture: 10, includeUnknown: true })).toBe(true);
  });

  it("QA-03-05 & QA-03-06: detects duplicate rows, rejects invalid rows, and neutralizes CSV formula injection", () => {
    const csv = [
      "title,price,unit,stock,region,status",
      "Rơm khô hợp lệ,4000,kg,100,Khánh Hòa,active",
      "Rơm khô hợp lệ,4000,kg,100,Khánh Hòa,active",
      "Giá âm,-500,kg,10,Khánh Hòa,active",
      "Sai đơn vị,2000,lit,10,Khánh Hòa,active",
    ].join("\n");

    const preview = parseAndValidateListingCsv(csv, 50);
    expect(preview.validRows.length).toBe(1);
    expect(preview.duplicateCount).toBe(1);
    expect(preview.errors.length).toBe(3);

    expect(escapeCsvCell("=1+1")).toBe("'=1+1");
    expect(escapeCsvCell("+SUM(A1)")).toBe("'+SUM(A1)");
    const report = buildCsvErrorReport([{ line: 2, message: "=CMD()" }]);
    expect(report).toContain("'=CMD()");
  });
});
