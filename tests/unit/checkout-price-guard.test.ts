import { beforeEach, describe, expect, it, vi } from "vitest";

const LISTING_ID = "11111111-1111-4111-8111-111111111111";
const USER_ID = "22222222-2222-4222-8222-222222222222";
const ORDER_ID = "33333333-3333-4333-8333-333333333333";

const mocks = vi.hoisted(() => ({
  listingPrice: 2000,
  listingStock: 500,
  listingStatus: "active",
  listingBulkTiers: [{ min_qty: 100, unit_price: 1500 }] as { min_qty: number; unit_price: number }[],
  existingIdempotencyOrderId: null as string | null,
  hasServiceRole: true,
  rpcCalls: [] as { fn: string; params: unknown }[],
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      getUser: async () => ({ data: { user: { id: USER_ID } } }),
    },
    from: (table: string) => {
      if (table === "listings") {
        return {
          select: () => ({
            in: async () => ({
              data: [
                {
                  id: LISTING_ID,
                  title: "Rơm khô",
                  price: mocks.listingPrice,
                  stock: mocks.listingStock,
                  unit: "kg",
                  status: mocks.listingStatus,
                  min_order_qty: 1,
                  bulk_tiers: mocks.listingBulkTiers,
                },
              ],
            }),
          }),
        };
      }
      if (table === "settings") {
        return {
          select: () => ({
            in: async () => ({
              data: [
                { key: "shipping.flat_fee", value: "0" },
                { key: "shipping.free_over", value: "0" },
              ],
            }),
          }),
        };
      }
      if (table === "orders") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: { total_amount: 150_000 } }),
            }),
          }),
        };
      }
      if (table === "order_items") {
        return {
          select: () => ({
            eq: async () => ({ data: [] }),
          }),
        };
      }
      return { select: () => ({ eq: async () => ({ data: [] }) }) };
    },
    rpc: async (fn: string, params: unknown) => {
      mocks.rpcCalls.push({ fn, params });
      return { data: ORDER_ID, error: null };
    },
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  hasServiceRole: () => mocks.hasServiceRole,
  createAdminClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: mocks.existingIdempotencyOrderId
                ? { order_id: mocks.existingIdempotencyOrderId }
                : null,
            }),
          }),
        }),
      }),
    }),
  }),
}));

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => ({ ok: true }),
}));

vi.mock("@/lib/email", () => ({
  emailUser: async () => {},
  templates: {
    orderPlacedBuyer: () => ({ subject: "ok", html: "ok" }),
    orderPlacedFarmer: () => ({ subject: "ok", html: "ok" }),
  },
}));

vi.mock("@/lib/payments", () => ({
  enabledOnlineMethod: () => null,
  getProvider: () => null,
}));

vi.mock("@/lib/payments/intents", () => ({
  issuePayOSLink: async () => null,
}));

import { placeOrder } from "@/app/checkout/actions";

const basePayload = {
  fullName: "Nguyễn Văn Mua",
  phone: "0901234567",
  address: "15 Nguyễn Huệ, Cam Lâm, Khánh Hòa",
  note: "",
  deliveryMethod: "ship" as const,
  paymentMethod: "cod" as const,
  idempotencyKey: "11111111-aaaa-4bbb-8ccc-222222222222",
  expectedTotal: 150_000,
  items: [{ listingId: LISTING_ID, quantity: 100 }],
};

describe("Checkout price-drift guard with idempotencyKey", () => {
  beforeEach(() => {
    mocks.listingPrice = 2000;
    mocks.listingStock = 500;
    mocks.listingStatus = "active";
    mocks.listingBulkTiers = [{ min_qty: 100, unit_price: 1500 }];
    mocks.existingIdempotencyOrderId = null;
    mocks.hasServiceRole = true;
    mocks.rpcCalls = [];
  });

  it("rejects a new order with idempotencyKey when live price changed after quote", async () => {
    // Seller raised bulk tier price from 1,500 -> 1,800 (live total becomes 180,000 vs expected 150,000)
    mocks.listingBulkTiers = [{ min_qty: 100, unit_price: 1800 }];

    const res = await placeOrder(basePayload);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toContain("180.000");
    }
    expect(mocks.rpcCalls).toHaveLength(0);
  });

  it("allows a new order with idempotencyKey when live total matches expectedTotal", async () => {
    const res = await placeOrder(basePayload);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data?.orderId).toBe(ORDER_ID);
    }
    expect(mocks.rpcCalls).toHaveLength(1);
    expect(mocks.rpcCalls[0]?.fn).toBe("place_order");
  });

  it("allows a lost-response retry for an already-committed idempotencyKey even if price later drifted", async () => {
    mocks.existingIdempotencyOrderId = ORDER_ID;
    mocks.listingBulkTiers = [{ min_qty: 100, unit_price: 1900 }];

    const res = await placeOrder(basePayload);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data?.orderId).toBe(ORDER_ID);
    }
    expect(mocks.rpcCalls).toHaveLength(1);
  });

  it("rejects a new order with idempotencyKey if stock became insufficient before submit", async () => {
    mocks.listingStock = 10;

    const res = await placeOrder(basePayload);
    expect(res.ok).toBe(false);
    expect(mocks.rpcCalls).toHaveLength(0);
  });
});
