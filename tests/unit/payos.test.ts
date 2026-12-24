import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import { payosProvider } from "@/lib/payments/payos";
import { processPaymentWebhook } from "@/lib/payments/process";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({
  hasServiceRole: () => true,
  createAdminClient: () => ({ rpc }),
}));

// Synthetic signed fixture, independent of payosSignString. No network calls.
const data = { reference: "fixture-1", orderCode: 321, currency: "VND", code: "00", amount: 150000 };
const signature = createHmac("sha256","fixture-key")
  .update("amount=150000&code=00&currency=VND&orderCode=321&reference=fixture-1").digest("hex");
const payload = { code:"00", success:true, data, signature };
const webhook = (body: unknown) => processPaymentWebhook("payos", JSON.stringify(body), new Headers());

describe("PayOS webhook contract (offline)", () => {
  beforeEach(() => {
    vi.stubEnv("PAYMENT_PROVIDER","payos");
    vi.stubEnv("PAYOS_CLIENT_ID","fixture");
    vi.stubEnv("PAYOS_API_KEY","fixture");
    vi.stubEnv("PAYOS_CHECKSUM_KEY","fixture-key");
    rpc.mockReset();
  });
  afterEach(() => { vi.unstubAllEnvs(); });
  it("sends only the verified receipt to the transactional RPC, acknowledges retries", async () => {
    rpc.mockResolvedValueOnce({data:"applied"}).mockResolvedValueOnce({data:"duplicate"});
    expect((await webhook(payload)).status).toBe(200);
    expect((await webhook(payload)).status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("record_payment", {
      p_provider:"payos", p_order_ref:"321", p_reference:"fixture-1", p_amount:150000,
    });
  });
  it("rejects altered data, malformed signatures and missing fields before DB access", async () => {
    for (const body of [{...payload,signature:""}, {...payload,signature:"0".repeat(64)},
        ...[{amount:42},{amount:null},{currency:"USD"},{orderCode:222},{reference:""}]
          .map(change => ({...payload,data:{...data,...change}}))]) {
      expect((await webhook(body)).status).toBe(401);
    }
    expect(payosProvider.verifyWebhook("{",new Headers()).valid).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });
  it("does not record a negative acknowledgement", async () => {
    expect((await webhook({...payload,success:false})).status).toBe(200);
    expect(rpc).not.toHaveBeenCalled();
  });
  it("does not acknowledge a failed write or conflicting receipt", async () => {
    rpc.mockResolvedValueOnce({error:{code:"test"}}).mockResolvedValueOnce({data:"conflict"})
      .mockResolvedValueOnce({data:"amount_mismatch"});
    expect((await webhook(payload)).status).toBe(500);
    expect((await webhook(payload)).status).toBe(409);
    expect((await webhook(payload)).status).toBe(400);
  });
});
