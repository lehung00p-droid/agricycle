import { describe, expect, it } from "vitest";
import { expandRegionSearchTerms, resolveRegionWithStatus } from "@/lib/vietnam-places";
import { aggregateRegionalSupply, resolveUnitKgFactor } from "@/lib/inventory";
import { evaluateAdminMfa } from "@/lib/admin-mfa";
import { classifyRegisterAuthError } from "@/lib/auth-errors";

describe("Phase 1 unit — region resolution, unit inventory, MFA & register error classification", () => {
  it("resolves official/former provinces and flags ambiguous macro-regions", () => {
    expect(resolveRegionWithStatus("Khánh Hòa")).toMatchObject({ code: "KH", status: "canonical" });
    expect(resolveRegionWithStatus("Long An")).toMatchObject({ code: "TN", canonicalName: "Tây Ninh", status: "mapped_from_former" });
    expect(resolveRegionWithStatus("Tiền Giang")).toMatchObject({ code: "DT", canonicalName: "Đồng Tháp", status: "mapped_from_former" });
    expect(resolveRegionWithStatus("Bến Tre")).toMatchObject({ code: "VL", canonicalName: "Vĩnh Long", status: "mapped_from_former" });
    expect(resolveRegionWithStatus("tây nguyên")).toMatchObject({ code: null, status: "ambiguous" });
    expect(resolveRegionWithStatus("Miền Tây")).toMatchObject({ code: null, status: "ambiguous" });
    expect(resolveRegionWithStatus("Xã Cam Lâm, Khánh Hòa")).toMatchObject({ code: "KH", status: "canonical" });

    const expanded = expandRegionSearchTerms("Long An");
    expect(expanded.provinceCode).toBe("TN");
    expect(expanded.terms).toContain("tay ninh");
    expect(expanded.terms).toContain("long an");
  });

  it("never mixes heterogeneous units and reports unconvertible units cleanly", () => {
    expect(resolveUnitKgFactor("kg", {}, null)).toEqual({ kgPerUnit: 1, source: "exact_kg", precision: "exact" });
    expect(resolveUnitKgFactor("tấn", {}, null)).toEqual({ kgPerUnit: 1000, source: "exact_kg", precision: "exact" });
    expect(resolveUnitKgFactor("m³", {}, null)).toEqual({ kgPerUnit: null, source: "unconvertible", precision: "unknown" });

    const summary = aggregateRegionalSupply(
      [
        { id: "1", region: "Long An", stock: 100, unit: "kg" },
        { id: "2", region: "Tây Ninh", stock: 10, unit: "bao", categories: { weight_per_unit_kg: { bao: 25 } } },
        { id: "3", region: "tây nguyên", stock: 5, unit: "m³" },
      ],
      { "1": 20 }
    );

    expect(summary.totalListings).toBe(3);
    expect(summary.totalConvertibleKg).toBe(350); // 100 + 250; m³ excluded
    expect(summary.totalUnconvertibleListings).toBe(1);
    expect(summary.ambiguousRegionListings).toBe(1);

    const tayNinh = summary.rows.find((r) => r.provinceCode === "TN")!;
    expect(tayNinh.byUnit).toEqual({ kg: 100, bao: 10 });
    expect(tayNinh.availableByUnit).toEqual({ kg: 80, bao: 10 });
    expect(tayNinh.convertibleKg).toBe(350);
  });

  it("evaluates Admin MFA policy accurately", () => {
    expect(evaluateAdminMfa("aal1", "aal1", false).satisfied).toBe(true);
    expect(evaluateAdminMfa("aal1", "aal2", true).satisfied).toBe(false);
    expect(evaluateAdminMfa("aal2", "aal2", true).satisfied).toBe(true);
  });

  it("classifies registration errors cleanly without leaking internal messages", () => {
    expect(classifyRegisterAuthError({ status: 429 })).toContain("quá nhanh");
    expect(classifyRegisterAuthError({ code: "user_already_exists" })).toContain("đã được đăng ký");
    expect(classifyRegisterAuthError({ status: 500, message: "535 BadCredentials smtp secret" })).not.toContain("secret");
    expect(classifyRegisterAuthError({ status: 500 })).toContain("email xác minh");
  });
});
