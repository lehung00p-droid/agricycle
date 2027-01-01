import {i18n} from "@/lib/i18n/server";

import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { shortId } from "@/lib/format";
import { PAYMENT_LABEL, PAYMENT_STATUS_LABEL, STATUS_LABEL } from "@/lib/order-status";
import { StatusBadge } from "@/components/status-badge";
import { EmptyState } from "@/components/ui/form";
import { cn } from "@/lib/utils";
import { ItemActions, type ShipmentSummary, type ReceiptSummary, type CodSummary } from "./item-actions";
import type { OrderStatus } from "@/lib/types";

export async function generateMetadata(){
  const {t:tr}=await i18n();
return { title: tr("Đơn hàng cần xử lý") };}

const FILTERS: (OrderStatus | "all")[] = ["all", "pending", "confirmed", "shipping", "completed", "cancelled"];

type Row = {
  id: string;
  title: string;
  price: number;
  quantity: number;
  unit: string | null;
  status: OrderStatus;
  created_at: string;
  order_id: string;
  orders: { full_name: string | null; phone: string | null; address: string | null; note: string | null; payment_method: string; payment_status: string; reconciliation_hold: boolean; delivery_method: string | null };
};

export default async function FarmerOrdersPage({ searchParams: searchParamsPromise }: { searchParams: Promise<{ status?: string; page?: string }> }) {
  const {t:tr,label,formatDateTime,formatVND}=await i18n();

  const searchParams = await searchParamsPromise;
  const session = await requireSession(["farmer", "admin"], "/farmer/orders");
  const supabase = await createClient();
  const filter = FILTERS.includes(searchParams.status as OrderStatus) ? (searchParams.status as OrderStatus) : "all";
  const page = Math.max(1, Number(searchParams.page) || 1);
  const size = 15;

  let q = supabase
    .from("order_items")
    .select("id, title, price, quantity, unit, status, created_at, order_id, orders!inner(full_name, phone, address, note, payment_method, payment_status, reconciliation_hold, delivery_method)", { count: "exact" })
    .eq("farmer_id", session.user.id)
    .order("created_at", { ascending: false })
    .range((page - 1) * size, page * size - 1);
  if (filter !== "all") q = q.eq("status", filter);
  const { data, count } = await q;
  const rows = (data ?? []) as unknown as Row[];
  const itemIds = rows.map((r) => r.id);
  const shipmentByItem = new Map<string, ShipmentSummary>();
  const receiptByItem = new Map<string, ReceiptSummary>();
  const codByItem = new Map<string, CodSummary>();
  if (itemIds.length > 0) {
    const [{ data: shipRows }, { data: recRows }, { data: codRows }] = await Promise.all([
      supabase
        .from("shipments")
        .select("order_item_id, carrier_name, tracking_code, vehicle_class, estimated_distance_km, estimated_cost_vnd, status")
        .in("order_item_id", itemIds),
      supabase
        .from("delivery_receipts")
        .select("order_item_id, ordered_qty, delivered_qty, accepted_qty, rejected_qty, weighbridge_kg, quality_note, status, stock_return_confirmed_at")
        .in("order_item_id", itemIds),
      supabase
        .from("cod_settlements")
        .select("order_item_id, expected_amount, collected_amount, discrepancy_amount, status, receipt_ref")
        .in("order_item_id", itemIds),
    ]);
    for (const s of (shipRows ?? []) as (ShipmentSummary & { order_item_id: string })[]) {
      shipmentByItem.set(s.order_item_id, {
        carrier_name: s.carrier_name,
        tracking_code: s.tracking_code,
        vehicle_class: s.vehicle_class,
        estimated_distance_km: s.estimated_distance_km,
        estimated_cost_vnd: s.estimated_cost_vnd,
        status: s.status,
      });
    }
    for (const rec of (recRows ?? []) as (ReceiptSummary & { order_item_id: string })[]) {
      receiptByItem.set(rec.order_item_id, {
        ordered_qty: Number(rec.ordered_qty),
        delivered_qty: Number(rec.delivered_qty),
        accepted_qty: rec.accepted_qty == null ? null : Number(rec.accepted_qty),
        rejected_qty: Number(rec.rejected_qty),
        weighbridge_kg: rec.weighbridge_kg == null ? null : Number(rec.weighbridge_kg),
        quality_note: rec.quality_note,
        status: rec.status,
        stock_return_confirmed_at: rec.stock_return_confirmed_at,
      });
    }
    for (const c of (codRows ?? []) as (CodSummary & { order_item_id: string })[]) {
      codByItem.set(c.order_item_id, {
        expected_amount: Number(c.expected_amount),
        collected_amount: Number(c.collected_amount),
        discrepancy_amount: Number(c.discrepancy_amount),
        status: c.status,
        receipt_ref: c.receipt_ref,
      });
    }
  }
  const pages = Math.max(1, Math.ceil((count ?? 0) / size));
  const href = (s: string, p = 1) => `/farmer/orders?status=${s}&page=${p}`;

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <h1 className="text-2xl font-bold">{tr("Đơn hàng cần xử lý")}</h1>
      <nav className="flex flex-wrap gap-2" aria-label={tr("Lọc theo trạng thái")}>
        {FILTERS.map((f) => (
          <Link
            key={f}
            href={href(f)}
            className={cn("rounded-full border px-3 py-1 text-sm", f === filter ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}
          >
            {f === "all" ? tr("Tất cả") : STATUS_LABEL[f]}
          </Link>
        ))}
      </nav>

      {rows.length === 0 ? (
        <EmptyState title={tr("Chưa có đơn hàng nào")} />
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => {
            const o = r.orders;
            const online = o.payment_method !== "cod";
            return (
              <li key={r.id} className="space-y-2 rounded-xl border p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">{r.title} × {r.quantity} {label(String(r.unit ?? ""))}</p>
                    <p className="text-xs text-muted-foreground">{tr("Đơn #")}{shortId(r.order_id)} · {formatDateTime(r.created_at)}</p>
                  </div>
                  <div className="text-right">
                    <StatusBadge status={r.status} />
                    <p className="mt-1 font-bold text-primary">{formatVND(Number(r.price) * Number(r.quantity))}</p>
                  </div>
                </div>
                <div className="text-sm">
                  <p>{o.full_name} · {o.phone}</p>
                  <p className="text-muted-foreground">{o.delivery_method === "pickup" ? tr("Nhận tại chỗ") : o.address}</p>
                  {o.note && <p className="italic text-muted-foreground">{tr("Ghi chú:")} {o.note}</p>}
                  <p className="text-xs text-muted-foreground">
                    {PAYMENT_LABEL[o.payment_method] ?? o.payment_method} · {label(String(PAYMENT_STATUS_LABEL[o.payment_status] ?? ""))}
                  </p>
                </div>
                <ItemActions
                  itemId={r.id}
                  quantity={r.quantity}
                  status={r.status}
                  isCod={!online}
                  blockedByPayment={online && (o.reconciliation_hold || o.payment_status !== "paid")}
                  shipment={shipmentByItem.get(r.id) ?? null}
                  receipt={receiptByItem.get(r.id) ?? null}
                  cod={codByItem.get(r.id) ?? null}
                />
              </li>
            );
          })}
        </ul>
      )}

      {pages > 1 && (
        <nav className="flex justify-center gap-4 text-sm" aria-label={tr("Phân trang")}>
          {page > 1 && <Link href={href(filter, page - 1)}>{tr("← Trước")}</Link>}
          <span className="text-muted-foreground">{tr("Trang")} {page}/{pages}</span>
          {page < pages && <Link href={href(filter, page + 1)}>{tr("Sau →")}</Link>}
        </nav>
      )}
    </div>
  );
}
