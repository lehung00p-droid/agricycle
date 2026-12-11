import { describe, it, expect } from "vitest";
import { distanceKm, locateListing } from "../../src/lib/geo";

describe("geo", () => {
  it("ưu tiên tọa độ đã lưu", () => {
    expect(locateListing({ id: "a", region: "Cần Thơ", lat: 11, lng: 107 })).toEqual({ lat: 11, lng: 107, estimated: false });
  });

  it("ước lượng quanh tâm tỉnh, ổn định theo id", () => {
    const l = locateListing({ id: "x1", region: "Đồng Tháp" });
    expect(l.estimated).toBe(true);
    expect(distanceKm(l, { lat: 10.4938, lng: 105.6882 })).toBeLessThan(15);
    expect(locateListing({ id: "x1", region: "Đồng Tháp" })).toEqual(l);
    expect(locateListing({ id: "x2", region: "Đồng Tháp" })).not.toEqual(l);
  });

  it("khu vực lạ hoặc trống thì rơi vào Nam Bộ", () => {
    for (const region of [null, "Nơi nào đó"]) {
      const l = locateListing({ id: "z", region });
      expect(l.lat).toBeGreaterThan(9.4);
      expect(l.lat).toBeLessThan(11);
      expect(l.lng).toBeGreaterThan(105);
      expect(l.lng).toBeLessThan(107);
    }
  });

  it("tính khoảng cách Cần Thơ - TP.HCM khoảng 120-130 km", () => {
    const d = distanceKm({ lat: 10.0452, lng: 105.7469 }, { lat: 10.7769, lng: 106.7009 });
    expect(d).toBeGreaterThan(120);
    expect(d).toBeLessThan(140);
  });
});
