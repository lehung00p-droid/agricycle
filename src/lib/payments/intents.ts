import "server-only";
import { logger } from "@/lib/logger";
import { getSiteUrl } from "@/lib/env";
import { shortId } from "@/lib/format";
import { createAdminClient } from "@/lib/supabase/admin";
import { payosProvider, retirePayOSLink } from "./payos";

// Internal only. Caller must have verified order ownership or be a trusted worker.
// A durable cancel_pending row survives a crash. No network call holds a DB lock.
export async function retireSupersededLinks(orderId: string) {
  const client = createAdminClient();
  const {data, error} = await client.from("payment_intents").select("code, link_id, amount")
    .eq("order_id",orderId).eq("state","cancel_pending");
  if (error) throw new Error("Intent lookup failed");
  for (const row of data ?? []) {
    const id = await retirePayOSLink(row.code,row.link_id,Number(row.amount));
    const result = await client.rpc("finish_payment_intent", {
      p_code:row.code, p_link:id, p_cancelled:true,
    });
    if (result.error || !result.data) throw new Error("Cancellation not committed");
  }
}

// Only called after a successful cancellation RPC. Failure leaves the durable row for retry.
export async function tryRetireAfterCancel(orderId:string) {
  if (!process.env.PAYOS_CHECKSUM_KEY) return;
  try {
    await retireSupersededLinks(orderId);
  } catch {
    logger.error("payment.cancel.pending");
  }
}

export async function issuePayOSLink(orderId: string) {
  await retireSupersededLinks(orderId);
  const client = createAdminClient();
  const {data:intent,error} = await client.rpc("claim_payment_intent",{p_id:orderId});
  if (error || !intent?.code) return null;
  const url = `${getSiteUrl()}/profile/orders/${orderId}`;
  const pay = await payosProvider.createPayment({
    id:orderId, orderCode:Number(intent.code), amount:Number(intent.amount),
    expiredAt:Math.floor(Date.parse(intent.expires_at)/1000),
    description:`AgriCycle ${shortId(orderId)}`, returnUrl:url, cancelUrl:url,
  });
  const result = await client.rpc("finish_payment_intent",{
    p_code:intent.code, p_link:pay.linkId, p_cancelled:false,
  });
  // Never expose a link if a competing cancellation won or the response was lost.
  if (result.error || result.data !== true) return null;
  return pay;
}
