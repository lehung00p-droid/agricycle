"use server";
import {revalidatePath} from "next/cache";
import {z} from "zod";
import {requireSession} from "@/lib/auth";
import {createClient} from "@/lib/supabase/server";
import {logger} from "@/lib/logger";

const command=z.discriminatedUnion("kind",[
 z.object({kind:z.literal("request"),id:z.uuid(),revision:z.number().int().positive(),evidence:z.string().trim().regex(/^[A-Za-z0-9._/-]{4,80}$/)}).strict(),
 z.object({kind:z.literal("approve"),id:z.uuid()}).strict(),
 z.object({kind:z.literal("receive"),id:z.uuid()}).strict(),
]);
export async function decide(input:unknown){
 await requireSession(["admin"],"/admin/reconciliation");
 const parsed=command.safeParse(input);
 if(!parsed.success)return "invalid";
 const c=parsed.data,db=await createClient();
 const {error}=await (c.kind==="request"?db.rpc("request_current_allocation",{p_case:c.id,p_revision:c.revision,p_evidence:c.evidence})
 :c.kind==="approve"?db.rpc("approve_allocation",{p_decision:c.id}):db.rpc("confirm_stock_return",{p_item:c.id}));
 if(error){
   logger.error("reconciliation.decision",error);
   if(error.code==="23505")return "duplicate";
   if(error.message.includes("SECOND_APPROVER_REQUIRED"))return "second";
   return "stale";
 }
 for(const p of ["/admin/reconciliation","/admin","/farmer/orders","/profile/orders","/farmer/listings","/browse"])revalidatePath(p);
 return "ok";
}

const codAdjustSchema = z.object({
 settlementId: z.string().uuid(),
 refundedAmount: z.number().int().min(0).max(100000000000),
 status: z.enum(["settled", "adjusted", "discrepancy"]),
 note: z.string().trim().min(3).max(1000),
});

export async function adminAdjustCodSettlement(input: unknown): Promise<"ok" | "invalid" | "error"> {
 await requireSession(["admin"], "/admin/reconciliation");
 const parsed = codAdjustSchema.safeParse(input);
 if (!parsed.success) return "invalid";
 const db = await createClient();
 const { error } = await db.rpc("admin_adjust_cod_settlement", {
   p_settlement_id: parsed.data.settlementId,
   p_refunded_amount: parsed.data.refundedAmount,
   p_status: parsed.data.status,
   p_note: parsed.data.note,
 });
 if (error) {
   logger.error("reconciliation.cod_adjust", error);
   return "error";
 }
 revalidatePath("/admin/reconciliation");
 revalidatePath("/farmer/orders");
 revalidatePath("/profile/orders");
 return "ok";
}

const disputeResolveSchema = z.object({
 disputeId: z.string().uuid(),
 status: z.enum(["under_review", "awaiting_info", "resolved_buyer", "resolved_seller", "resolved_split", "rejected"]),
 note: z.string().trim().min(5).max(2000),
});

export async function adminResolveOrderDispute(input: unknown): Promise<"ok" | "invalid" | "error"> {
 await requireSession(["admin"], "/admin/reconciliation");
 const parsed = disputeResolveSchema.safeParse(input);
 if (!parsed.success) return "invalid";
 const db = await createClient();
 const { error } = await db.rpc("admin_resolve_order_dispute", {
   p_dispute_id: parsed.data.disputeId,
   p_status: parsed.data.status,
   p_resolution_note: parsed.data.note,
 });
 if (error) {
   logger.error("reconciliation.dispute_resolve", error);
   return "error";
 }
 revalidatePath("/admin/reconciliation");
 revalidatePath("/farmer/orders");
 revalidatePath("/profile/orders");
 return "ok";
}
