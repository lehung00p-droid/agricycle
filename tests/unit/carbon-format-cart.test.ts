import { describe, it, expect, beforeEach } from "vitest";
import { calcCo2e, unitWeightKg } from "@/lib/carbon";
import { formatVND, normalizeSearch, escapeLike, shortId } from "@/lib/format";

describe("calcCo2e", () => {
  it("quantity × khối lượng đơn vị × hệ số", () => {
    expect(calcCo2e(2, "bao", 0.5, { bao: 20 })).toBe(20);
    expect(calcCo2e(3, "tấn", 0.2)).toBe(600);
    expect(calcCo2e(10, "kg", 0.25)).toBe(2.5);
  });
  it("trả 0 khi thiếu hệ số / đơn vị không rõ / số lượng sai", () => {
    expect(calcCo2e(5, "bó", 0.3)).toBe(0);
    expect(calcCo2e(5, "kg", null)).toBe(0);
    expect(calcCo2e(0, "kg", 1)).toBe(0);
    expect(calcCo2e(-1, "kg", 1)).toBe(0);
    expect(calcCo2e(Number.NaN, "kg", 1)).toBe(0);
  });
  it("làm tròn 4 chữ số như DB", () => {
    expect(calcCo2e(1, "kg", 0.123456)).toBe(0.1235);
  });
  it("unitWeightKg ưu tiên cấu hình danh mục", () => {
    expect(unitWeightKg({ kg: 2 }, "kg")).toBe(2);
    expect(unitWeightKg(null, "tấn")).toBe(1000);
  });
});

describe("format", () => {
  it("formatVND", () => {
    expect(formatVND(1500000)).toMatch(/^1[. ,]500[. ,]000 đ$/);
    expect(formatVND(0)).toBe("0 đ");
  });
  it("normalizeSearch bỏ dấu tiếng Việt", () => {
    expect(normalizeSearch("  Bã Cà  Phê Đắk Lắk ")).toBe("ba ca phe dak lak");
    expect(normalizeSearch("Rơm rạ")).toBe("rom ra");
  });
  it("escapeLike", () => {
    expect(escapeLike("50%_a")).toBe("50\\%\\_a");
    expect(escapeLike("a,b(c)")).toBe("a b c ");
  });
  it("shortId", () => {
    expect(shortId("abcdef12-0000")).toBe("ABCDEF12");
  });
});

describe("cart-store", () => {
  beforeEach(async () => {
    // mô phỏng localStorage cho zustand persist
    const mem = new Map<string, string>();
    (globalThis as unknown as { localStorage: Storage }).localStorage = {
      getItem: (k) => mem.get(k) ?? null,
      setItem: (k, v) => void mem.set(k, v),
      removeItem: (k) => void mem.delete(k),
      clear: () => mem.clear(),
      key: () => null,
      length: 0,
    } as Storage;
    const { useCartStore } = await import("@/lib/cart-store");
    useCartStore.getState().clear();
  });
  const item = { listingId: "a", farmerId: "f", title: "Rơm", price: 1000, unit: "kg", imageUrl: null, stock: 5 };

  it("thêm, gộp cùng sản phẩm, giới hạn theo tồn kho", async () => {
    const { useCartStore, cartTotal, cartCount } = await import("@/lib/cart-store");
    const s = useCartStore.getState();
    s.addItem(item, 2);
    s.addItem(item, 2);
    expect(useCartStore.getState().items[0].quantity).toBe(4);
    s.addItem(item, 10);
    expect(useCartStore.getState().items[0].quantity).toBe(5);
    expect(cartTotal(useCartStore.getState().items)).toBe(5000);
    expect(cartCount(useCartStore.getState().items)).toBe(5);
  });
  it("tăng/giảm/xóa/đặt số lượng", async () => {
    const { useCartStore } = await import("@/lib/cart-store");
    const s = useCartStore.getState();
    s.addItem(item, 1);
    s.increase("a");
    expect(useCartStore.getState().items[0].quantity).toBe(2);
    s.setQuantity("a", 99);
    expect(useCartStore.getState().items[0].quantity).toBe(5);
    s.setQuantity("a", Number.NaN);
    expect(useCartStore.getState().items[0].quantity).toBe(1);
    s.decrease("a");
    expect(useCartStore.getState().items).toHaveLength(0);
    s.addItem(item, 1);
    s.removeItem("a");
    expect(useCartStore.getState().items).toHaveLength(0);
  });
});
