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
const data = { reference: "fixture-1", paymentLinkId:"link-1", orderCode: 321, currency: "VND", code: "00", amount: 150000 };
const signature = createHmac("sha256","fixture-key")
  .update("amount=150000&code=00&currency=VND&orderCode=321&paymentLinkId=link-1&reference=fixture-1").digest("hex");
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
    expect(rpc).toHaveBeenCalledWith("record_verified_payment", {
      p_provider:"payos", p_link_id:"link-1", p_order_ref:"321", p_reference:"fixture-1", p_amount:150000,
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

describe("PayOS intent I/O (offline)",()=>{
  beforeEach(()=>{
    for(const k of ["PAYOS_CLIENT_ID","PAYOS_API_KEY","PAYOS_CHECKSUM_KEY"]) vi.stubEnv(k,"fixture-key");
    vi.stubEnv("PAYMENT_PROVIDER","none");
    rpc.mockReset();
  });
  afterEach(()=>{ vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
  const response = (d:Record<string,unknown>)=>{
    const value = Object.keys(d).sort().map(k=>k+"="+(typeof d[k]==="object"?JSON.stringify(d[k]):d[k])).join("&");
    return Response.json({code:"00",data:d,signature:createHmac("sha256","fixture-key").update(value).digest("hex")});
  };
  it("continues receiving old signed webhooks when new checkout is disabled",async()=>{
    rpc.mockResolvedValueOnce({data:"review"});
    expect((await webhook(payload)).status).toBe(200);
    expect(rpc).toHaveBeenCalledOnce();
  });
  it("sends the DB version code and deadline and fails closed on uncertain creation",async()=>{
    const input={id:"uuid",orderCode:456,expiredAt:2000000000,amount:50000,description:"Order",returnUrl:"https://example.test",cancelUrl:"https://example.test"};
    const send=vi.fn().mockResolvedValueOnce(response({orderCode:456,paymentLinkId:"L",status:"PENDING",amount:50000,checkoutUrl:"https://pay.payos.vn/web/L"}))
      .mockRejectedValueOnce(new Error("timeout"));
    vi.stubGlobal("fetch",send);
    expect((await payosProvider.createPayment(input)).linkId).toBe("L");
    expect(JSON.parse(send.mock.calls[0][1].body)).toMatchObject({orderCode:456,expiredAt:2000000000});
    await expect(payosProvider.createPayment(input)).rejects.toThrow("timeout");
    expect(send).toHaveBeenCalledTimes(2);
  });
  it("looks up before cancel, refuses a paid link and tolerates a lost cancellation response",async()=>{
    const {retirePayOSLink}=await import("@/lib/payments/payos");
    const base={orderCode:123,id:"L",status:"PENDING",amount:150000,amountPaid:0,transactions:[]};
    const send=vi.fn().mockResolvedValueOnce(response({...base,amountPaid:50000}))
      .mockResolvedValueOnce(response(base)).mockRejectedValueOnce(new Error("timeout"))
      .mockResolvedValueOnce(response({...base,status:"CANCELLED"}));
    vi.stubGlobal("fetch",send);
    await expect(retirePayOSLink("123","L",150000)).rejects.toThrow("reconciliation");
    await expect(retirePayOSLink("123","L",150000)).rejects.toThrow("timeout");
    expect(await retirePayOSLink("123","L",150000)).toBe("L");
    expect(send.mock.calls.map(c=>c[1].method)).toEqual(["GET","GET","POST","GET"]);
  });
});
