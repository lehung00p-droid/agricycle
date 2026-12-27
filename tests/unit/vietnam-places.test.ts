import { describe, expect, it } from "vitest";
import {
  formatVietnamAddress,
  inVietnamBounds,
  normalizeVi,
  resolveOfficialProvinceName,
  searchBuiltinPlaces,
  VIETNAM_PROVINCES,
} from "@/lib/vietnam-places";

describe("Vietnam 34 post-merger provinces helper", () => {
  it("contains exactly 34 official units (6 centrally governed cities + 28 provinces) within Vietnam bounds", () => {
    expect(VIETNAM_PROVINCES).toHaveLength(34);
    expect(VIETNAM_PROVINCES.filter((p) => p.type === "city")).toHaveLength(6);
    expect(VIETNAM_PROVINCES.filter((p) => p.type === "province")).toHaveLength(28);
    const codes = new Set(VIETNAM_PROVINCES.map((p) => p.code));
    expect(codes.size).toBe(34);
    for (const p of VIETNAM_PROVINCES) {
      expect(inVietnamBounds(p.lat, p.lng), `${p.name} out of bounds`).toBe(true);
    }
  });

  it("maps legacy pre-merger province names into the official 34 units", () => {
    expect(resolveOfficialProvinceName("Ninh Thuận")).toBe("Khánh Hòa");
    expect(resolveOfficialProvinceName("Long An")).toBe("Tây Ninh");
    expect(resolveOfficialProvinceName("Bình Dương")).toBe("TP. Hồ Chí Minh");
    expect(resolveOfficialProvinceName("Sóc Trăng")).toBe("TP. Cần Thơ");
    expect(resolveOfficialProvinceName("Thừa Thiên Huế")).toBe("TP. Huế");
    expect(resolveOfficialProvinceName("Bình Định")).toBe("Gia Lai");
    expect(resolveOfficialProvinceName("Bến Tre")).toBe("Vĩnh Long");
    expect(resolveOfficialProvinceName("Quảng Nam")).toBe("TP. Đà Nẵng");
  });

  it("matches provinces and former names accent-insensitively", () => {
    expect(normalizeVi("Xã Cam Lâm, Khánh Hòa")).toBe("xa cam lam, khanh hoa");
    expect(searchBuiltinPlaces("khanh hoa").map((p) => p.province)).toContain("Khánh Hòa");
    expect(searchBuiltinPlaces("ninh thuan").map((p) => p.province)).toContain("Khánh Hòa");
    expect(searchBuiltinPlaces("can tho").map((p) => p.province)).toContain("TP. Cần Thơ");
    expect(searchBuiltinPlaces("", "Đắk Lắk").map((p) => p.province)).toEqual(["Đắk Lắk"]);
  });

  it("formats Vietnamese 2-tier addresses and normalizes former province tags", () => {
    expect(
      formatVietnamAddress(
        { village: "Xã Cam Lâm", state: "Khánh Hòa" },
        "Xã Cam Lâm, Khánh Hòa, Việt Nam"
      )
    ).toEqual({
      label: "Xã Cam Lâm, Khánh Hòa",
      province: "Khánh Hòa",
    });

    expect(
      formatVietnamAddress(
        { town: "Phan Rang - Tháp Chàm", state: "Ninh Thuận" },
        "Phan Rang - Tháp Chàm, Ninh Thuận, Việt Nam"
      )
    ).toEqual({
      label: "Phan Rang - Tháp Chàm, Khánh Hòa",
      province: "Khánh Hòa",
    });
  });
});
