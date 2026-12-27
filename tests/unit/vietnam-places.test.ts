import { describe, expect, it } from "vitest";
import {
  formatVietnamAddress,
  inVietnamBounds,
  normalizeVi,
  searchBuiltinPlaces,
  VIETNAM_PROVINCES,
} from "@/lib/vietnam-places";

describe("Vietnam places helper", () => {
  it("contains 63 distinct provinces all within Vietnam bounds", () => {
    expect(VIETNAM_PROVINCES).toHaveLength(63);
    const codes = new Set(VIETNAM_PROVINCES.map((p) => p.code));
    expect(codes.size).toBe(63);
    for (const p of VIETNAM_PROVINCES) {
      expect(inVietnamBounds(p.lat, p.lng), `${p.name} out of bounds`).toBe(true);
    }
  });

  it("matches provinces accent-insensitively", () => {
    expect(normalizeVi("Xã Cam Lâm, Khánh Hòa")).toBe("xa cam lam, khanh hoa");
    expect(searchBuiltinPlaces("khanh hoa").map((p) => p.province)).toContain("Khánh Hòa");
    expect(searchBuiltinPlaces("can tho").map((p) => p.province)).toContain("Cần Thơ");
    expect(searchBuiltinPlaces("", "Đắk Lắk").map((p) => p.province)).toEqual(["Đắk Lắk"]);
  });

  it("formats Vietnamese commune/district/province without duplicates", () => {
    expect(
      formatVietnamAddress(
        { village: "Xã Cam Lâm", county: "Huyện Cam Lâm", state: "Khánh Hòa" },
        "Xã Cam Lâm, Huyện Cam Lâm, Khánh Hòa, Việt Nam"
      )
    ).toEqual({
      label: "Xã Cam Lâm, Huyện Cam Lâm, Khánh Hòa",
      province: "Khánh Hòa",
    });

    expect(
      formatVietnamAddress(
        { city: "Cần Thơ", state: "Cần Thơ" },
        "Cần Thơ, Việt Nam"
      )
    ).toEqual({
      label: "Cần Thơ",
      province: "Cần Thơ",
    });
  });
});
