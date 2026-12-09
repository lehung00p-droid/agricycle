import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { emailUser, templates } from "@/lib/email";
import { STATUS_LABEL } from "@/lib/order-status";
import { shortId } from "@/lib/format";
import { logger } from "@/lib/logger";
import type { OrderStatus } from "@/lib/types";

/** Gửi email báo đổi trạng thái cho bên còn lại. Không bao giờ ném lỗi. */
export async function emailItemStatusChange(supabase: SupabaseClient, itemId: string, actorId: string): Promise<void> {
  try {
    const { data } = await supabase
      .from("order_items")
      .select("id, title, status, farmer_id, order_id, co2e_kg, carbon_counted, orders(buyer_id)")
      .eq("id", itemId)
      .maybeSingle();
    if (!data) return;
    const buyerId = (data.orders as unknown as { buyer_id: string } | null)?.buyer_id;
    const status = data.status as OrderStatus;
    const label = STATUS_LABEL[status];
    const extra =
      status === "completed" && data.carbon_counted && Number(data.co2e_kg) > 0
        ? `${data.title}: ước tính giảm ${Number(data.co2e_kg).toFixed(2)} kg CO₂e.`
        : (data.title as string);
    const mail = templates.statusChanged(shortId(data.order_id as string), label, extra);
    const targets = new Set<string>();
    if (buyerId && buyerId !== actorId) targets.add(buyerId);
    if ((data.farmer_id as string) !== actorId) targets.add(data.farmer_id as string);
    await Promise.all([...targets].map((u) => emailUser(u, mail)));
  } catch (e) {
    logger.error("order.status_email", e);
  }
}
