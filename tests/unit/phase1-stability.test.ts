import { describe, expect, it, vi, afterEach } from "vitest";
import { effectiveUnitPrice, quoteCartLines } from "@/lib/pricing";
import { parseAndValidateListingCsv } from "@/modules/organizations/csv";
import { computeTargetDimensions, estimateDataUrlBinaryBytes } from "@/lib/image-compress";
import { GeminiAiProvider } from "@/modules/ai/provider";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Phase 1 unit regressions", () => {
  it("A02: effectiveUnitPrice and quoteCartLines match DB wholesale math", () => {
    const tiers = [
      { min_qty: 50, unit_price: 1800 },
      { min_qty: 100, unit_price: 1500 },
    ];
    expect(effectiveUnitPrice(2000, tiers, 49)).toBe(2000);
    expect(effectiveUnitPrice(2000, tiers, 50)).toBe(1800);
    expect(effectiveUnitPrice(2000, tiers, 99)).toBe(1800);
    expect(effectiveUnitPrice(2000, tiers, 100)).toBe(1500);

    const q100 = quoteCartLines(
      [
        {
          listingId: "l1",
          basePrice: 2000,
          bulkTiers: tiers,
          quantity: 100,
          stock: 500,
          minOrderQty: 10,
          available: true,
        },
      ],
      { deliveryMethod: "ship", flatFee: 30000, freeOver: 500000 }
    );
    expect(q100.subtotal).toBe(150000);
    expect(q100.shippingFee).toBe(30000);
    expect(q100.total).toBe(180000);
    expect(q100.blocked).toBe(false);

    const qFree = quoteCartLines(
      [
        {
          listingId: "l1",
          basePrice: 2000,
          bulkTiers: tiers,
          quantity: 400,
          stock: 500,
          minOrderQty: 10,
          available: true,
        },
      ],
      { deliveryMethod: "ship", flatFee: 30000, freeOver: 500000 }
    );
    expect(qFree.subtotal).toBe(600000);
    expect(qFree.shippingFee).toBe(0);
    expect(qFree.total).toBe(600000);

    const qBelowMoq = quoteCartLines(
      [
        {
          listingId: "l1",
          basePrice: 2000,
          bulkTiers: tiers,
          quantity: 5,
          stock: 500,
          minOrderQty: 10,
          available: true,
        },
      ],
      { deliveryMethod: "pickup", flatFee: 30000, freeOver: 500000 }
    );
    expect(qBelowMoq.lines[0].belowMoq).toBe(true);
    expect(qBelowMoq.blocked).toBe(true);
    expect(qBelowMoq.shippingFee).toBe(0);
  });

  it("A03 & A04: strict CSV status, unsupported columns, MOQ cap and bulk_tiers parsing", () => {
    const valid = parseAndValidateListingCsv(
      [
        "title,price,unit,stock,region,min_order_qty,status,bulk_tiers",
        "Rơm ẩn,2000,kg,500,Cần Thơ,10,HIDDEN,50:1800;100:1500",
        'Trấu bán,1000,kg,300,Khánh Hòa,5,Active,"[{""min_qty"":100,""unit_price"":800}]"',
      ].join("\n")
    );
    expect(valid.errors).toEqual([]);
    expect(valid.unsupportedColumns).toEqual([]);
    expect(valid.activeCount).toBe(1);
    expect(valid.hiddenCount).toBe(1);
    expect(valid.validRows[0].status).toBe("hidden");
    expect(valid.validRows[0].bulk_tiers).toEqual([
      { min_qty: 50, unit_price: 1800 },
      { min_qty: 100, unit_price: 1500 },
    ]);
    expect(valid.validRows[1].status).toBe("active");
    expect(valid.validRows[1].bulk_tiers).toEqual([{ min_qty: 100, unit_price: 800 }]);

    const badStatus = parseAndValidateListingCsv(
      "title,price,unit,stock,status\nRơm lỗi,2000,kg,100,draft"
    );
    expect(badStatus.errors.length).toBe(1);
    expect(badStatus.validRows.length).toBe(0);

    const badCol = parseAndValidateListingCsv(
      "title,price,unit,stock,unknown_col\nRơm lỗi,2000,kg,100,abc"
    );
    expect(badCol.unsupportedColumns).toEqual(["unknown_col"]);
    expect(badCol.errors.length).toBe(1);

    const moqTooHigh = parseAndValidateListingCsv(
      "title,price,unit,stock,min_order_qty\nRơm lỗi,2000,kg,100,100001"
    );
    expect(moqTooHigh.errors.length).toBe(1);
  });

  it("A06: computes resize dimensions, estimates data URL bytes, and forbids moisture inference", async () => {
    expect(computeTargetDimensions(800, 600, 1280)).toEqual({ width: 800, height: 600 });
    expect(computeTargetDimensions(4000, 3000, 1280)).toEqual({ width: 1280, height: 960 });
    expect(computeTargetDimensions(2000, 4000, 1280)).toEqual({ width: 640, height: 1280 });

    const mkDataUrl = (binaryBytes: number) =>
      `data:image/jpeg;base64,${Buffer.alloc(binaryBytes, 1).toString("base64")}`;
    expect(estimateDataUrlBinaryBytes(mkDataUrl(300_000))).toBe(300_000);
    expect(estimateDataUrlBinaryBytes(mkDataUrl(1_000_000))).toBe(1_000_000);
    expect(estimateDataUrlBinaryBytes(mkDataUrl(4_000_000))).toBe(4_000_000);

    let capturedPrompt = "";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body ?? "{}")) as {
          contents: { parts: { text?: string }[] }[];
        };
        capturedPrompt = body.contents[0].parts[0].text ?? "";
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        materialName: "Rơm khô",
                        suggestedCategorySlug: "rom-ra",
                        confidenceNote: "medium",
                        estimatedMoistureRangePct: null,
                        qualityObservations: ["Quan sát sơ bộ từ ảnh"],
                        reusePathways: ["Trồng nấm rơm"],
                        handlingTips: ["Bảo quản nơi khô ráo"],
                        estimatedYieldNote: null,
                      }),
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      })
    );

    const provider = new GeminiAiProvider("test-key", "gemini-2.5-flash");
    const res = await provider.analyzeByproduct({
      description: "Rơm lúa tại Khánh Hòa",
      locale: "vi",
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.verified).toBe(false);
      expect(res.data.estimatedMoistureRangePct).toBeNull();
    }
    expect(capturedPrompt).toContain("Never invent verified lab measurements, moisture percentages");
    expect(capturedPrompt).toContain("Set estimatedMoistureRangePct to null");
  });

  it("isolates persisted cart items across user sessions on shared devices", async () => {
    const backing = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => backing.get(k) ?? null,
      setItem: (k: string, v: string) => { backing.set(k, v); },
      removeItem: (k: string) => { backing.delete(k); },
      clear: () => { backing.clear(); },
      key: () => null,
      length: 0,
    } as Storage);
    vi.resetModules();
    const { useCartStore } = await import("@/lib/cart-store");

    const store = useCartStore.getState();
    store.clear();
    store.syncOwner(null);

    store.addItem(
      {
        listingId: "item-a",
        farmerId: "farmer-1",
        title: "Rơm A",
        price: 2000,
        unit: "kg",
        imageUrl: null,
        stock: 100,
      },
      10
    );
    expect(useCartStore.getState().items).toHaveLength(1);

    // Guest signing in as User A adopts the guest cart
    useCartStore.getState().syncOwner("user-a");
    expect(useCartStore.getState().ownerId).toBe("user-a");
    expect(useCartStore.getState().items).toHaveLength(1);

    // Switching directly to User B clears User A's cart
    useCartStore.getState().syncOwner("user-b");
    expect(useCartStore.getState().ownerId).toBe("user-b");
    expect(useCartStore.getState().items).toHaveLength(0);

    // Adding for User B and signing out clears User B's cart
    useCartStore.getState().addItem(
      {
        listingId: "item-b",
        farmerId: "farmer-2",
        title: "Trấu B",
        price: 1000,
        unit: "kg",
        imageUrl: null,
        stock: 100,
      },
      5
    );
    expect(useCartStore.getState().items).toHaveLength(1);
    useCartStore.getState().syncOwner(null);
    expect(useCartStore.getState().ownerId).toBeNull();
    expect(useCartStore.getState().items).toHaveLength(0);
    vi.unstubAllGlobals();
  });
});
