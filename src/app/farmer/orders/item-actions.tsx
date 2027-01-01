"use client";
import {useI18n} from "@/lib/i18n/client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setItemStatus, submitDeliveryReceipt, recordCodCollection, confirmReceiptStockReturn } from "./actions";
import { upsertShipment } from "@/modules/logistics/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/form";
import { farmerCanCancel, nextFarmerStatus } from "@/lib/order-status";
import type { OrderStatus } from "@/lib/types";

export interface ShipmentSummary {
  carrier_name: string | null;
  tracking_code: string | null;
  vehicle_class: "motorbike" | "van_1t" | "truck_2_5t" | "truck_8t" | "container_20t";
  estimated_distance_km: number | null;
  estimated_cost_vnd: number | null;
  status: "scheduled" | "picked_up" | "in_transit" | "delivered" | "exception";
}

export interface ReceiptSummary {
  ordered_qty: number;
  delivered_qty: number;
  accepted_qty: number | null;
  rejected_qty: number;
  weighbridge_kg: number | null;
  quality_note: string | null;
  status: string;
  stock_return_confirmed_at: string | null;
}

export interface CodSummary {
  expected_amount: number;
  collected_amount: number;
  discrepancy_amount: number;
  status: string;
  receipt_ref: string | null;
}

const VEHICLE_OPTIONS = [
  { value: "motorbike", label: "Xe máy" },
  { value: "van_1t", label: "Xe tải nhỏ 1 tấn" },
  { value: "truck_2_5t", label: "Xe tải 2,5 tấn" },
  { value: "truck_8t", label: "Xe tải 8 tấn" },
  { value: "container_20t", label: "Container 20 tấn" },
] as const satisfies readonly { value: ShipmentSummary["vehicle_class"]; label: string }[];

const SHIPMENT_STATUS_OPTIONS = [
  { value: "scheduled", label: "Đã lên lịch" },
  { value: "picked_up", label: "Đã lấy hàng" },
  { value: "in_transit", label: "Đang vận chuyển" },
  { value: "delivered", label: "Đã giao" },
  { value: "exception", label: "Sự cố giao hàng" },
] as const satisfies readonly { value: ShipmentSummary["status"]; label: string }[];

export function ItemActions({
  itemId,
  quantity,
  status,
  isCod,
  blockedByPayment,
  shipment,
  receipt,
  cod,
}: {
  itemId: string;
  quantity: number;
  status: OrderStatus;
  isCod?: boolean;
  blockedByPayment: boolean;
  shipment?: ShipmentSummary | null;
  receipt?: ReceiptSummary | null;
  cod?: CodSummary | null;
}) {
  const { label, t: tr, formatVND } = useI18n();

  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [shipMsg, setShipMsg] = useState<string | null>(null);
  const [carrierName, setCarrierName] = useState(shipment?.carrier_name ?? "");
  const [trackingCode, setTrackingCode] = useState(shipment?.tracking_code ?? "");
  const [vehicleClass, setVehicleClass] = useState<ShipmentSummary["vehicle_class"]>(shipment?.vehicle_class ?? "truck_2_5t");
  const [distanceKm, setDistanceKm] = useState(shipment?.estimated_distance_km == null ? "" : String(shipment.estimated_distance_km));
  const [costVnd, setCostVnd] = useState(shipment?.estimated_cost_vnd == null ? "" : String(shipment.estimated_cost_vnd));
  const [shipStatus, setShipStatus] = useState<ShipmentSummary["status"]>(shipment?.status ?? "scheduled");
  const [deliveredQty, setDeliveredQty] = useState(String(receipt?.delivered_qty ?? quantity));
  const [weighbridgeKg, setWeighbridgeKg] = useState(receipt?.weighbridge_kg == null ? "" : String(receipt.weighbridge_kg));
  const [qualityNote, setQualityNote] = useState(receipt?.quality_note ?? "");
  const [receiptMsg, setReceiptMsg] = useState<string | null>(null);
  const [collectedAmt, setCollectedAmt] = useState(String(cod?.collected_amount ?? cod?.expected_amount ?? 0));
  const [receiptRef, setReceiptRef] = useState(cod?.receipt_ref ?? "");
  const [codMsg, setCodMsg] = useState<string | null>(null);
  const maxReturn = receipt ? Math.max(0, receipt.ordered_qty - (receipt.accepted_qty ?? 0)) : 0;
  const [returnQty, setReturnQty] = useState(String(maxReturn || 1));
  const canReturnStock = Boolean(
    receipt &&
      (receipt.status === "partial_accepted" || receipt.status === "rejected") &&
      !receipt.stock_return_confirmed_at &&
      maxReturn > 0
  );

  const next = nextFarmerStatus(status);
  const canManageShipment = status === "confirmed" || status === "shipping" || status === "completed";

  function go(to: string, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    start(async () => {
      setError(null);
      const r = await setItemStatus({ itemId, status: to });
      if (!r.ok) setError(r.error);
      else router.refresh();
    });
  }

  function saveShipment(e: React.FormEvent) {
    e.preventDefault();
    start(async () => {
      setError(null);
      setShipMsg(null);
      const res = await upsertShipment({
        orderItemId: itemId,
        carrierName,
        trackingCode,
        vehicleClass,
        estimatedDistanceKm: distanceKm === "" ? null : Number(distanceKm),
        distanceMethod: "haversine_straight_line",
        estimatedCostVnd: costVnd === "" ? null : Number(costVnd),
        status: shipStatus,
      });
      if (!res.ok) setError(res.error);
      else {
        setShipMsg(tr("Đã cập nhật vận đơn."));
        router.refresh();
      }
    });
  }

  if (!next && !farmerCanCancel(status) && !canManageShipment) return null;
  return (
    <div className="space-y-2">
      {(next || farmerCanCancel(status)) && (
        <div className="flex flex-wrap gap-2">
          {next && (
            <Button size="sm" disabled={pending || blockedByPayment} onClick={() => go(next.to)}>
              {label(String(next.label ?? ""))}
            </Button>
          )}
          {farmerCanCancel(status) && (
            <Button
              size="sm"
              variant="destructive"
              disabled={pending}
              onClick={() =>
                go(
                  "cancelled",
                  status === "shipping"
                    ? tr("Hủy giao hàng? Chỉ nhập kho khi nhận lại hàng.")
                    : tr("Hủy sản phẩm này và hoàn tồn kho?")
                )
              }
            >
              {tr("Hủy")}
            </Button>
          )}
        </div>
      )}
      {canManageShipment && (
        <details className="rounded-lg border p-3 text-sm">
          <summary className="cursor-pointer font-medium">
            {tr("Cập nhật vận đơn")}
            {shipment?.tracking_code ? ` · ${shipment.tracking_code}` : ""}
          </summary>
          <form onSubmit={saveShipment} className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor={`carrier-${itemId}`}>{tr("Đơn vị vận chuyển")}</Label>
              <Input id={`carrier-${itemId}`} value={carrierName} onChange={(e) => setCarrierName(e.target.value)} maxLength={120} />
            </div>
            <div className="space-y-1">
              <Label htmlFor={`tracking-${itemId}`}>{tr("Mã vận đơn")}</Label>
              <Input id={`tracking-${itemId}`} value={trackingCode} onChange={(e) => setTrackingCode(e.target.value)} maxLength={80} />
            </div>
            <div className="space-y-1">
              <Label htmlFor={`vehicle-${itemId}`}>{tr("Loại xe")}</Label>
              <Select id={`vehicle-${itemId}`} value={vehicleClass} onChange={(e) => setVehicleClass(e.target.value as ShipmentSummary["vehicle_class"])}>
                {VEHICLE_OPTIONS.map((v) => (
                  <option key={v.value} value={v.value}>{tr(v.label)}</option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor={`ship-status-${itemId}`}>{tr("Trạng thái vận đơn")}</Label>
              <Select id={`ship-status-${itemId}`} value={shipStatus} onChange={(e) => setShipStatus(e.target.value as ShipmentSummary["status"])}>
                {SHIPMENT_STATUS_OPTIONS.map((s) => (
                  <option key={s.value} value={s.value}>{tr(s.label)}</option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor={`dist-${itemId}`}>{tr("Quãng đường ước tính (km)")}</Label>
              <Input id={`dist-${itemId}`} type="number" min={0} step="0.1" value={distanceKm} onChange={(e) => setDistanceKm(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor={`cost-${itemId}`}>{tr("Cước ước tính (VND)")}</Label>
              <Input id={`cost-${itemId}`} type="number" min={0} step={1000} value={costVnd} onChange={(e) => setCostVnd(e.target.value)} />
            </div>
            <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
              <Button type="submit" size="sm" disabled={pending}>
                {pending ? tr("Đang lưu...") : tr("Lưu vận đơn")}
              </Button>
              {shipMsg && <span className="text-xs text-primary">{shipMsg}</span>}
            </div>
          </form>
        </details>
      )}
      {canManageShipment && (status === "confirmed" || status === "shipping") && (
        <details className="rounded-lg border p-3 text-sm">
          <summary className="cursor-pointer font-medium">
            {tr("Phiếu cân & giao nhận")}
            {receipt ? ` · ${receipt.delivered_qty}/${receipt.ordered_qty}` : ""}
          </summary>
          <form
            className="mt-3 grid gap-3 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                setError(null);
                setReceiptMsg(null);
                const res = await submitDeliveryReceipt({
                  itemId,
                  deliveredQty: Number(deliveredQty),
                  weighbridgeKg: weighbridgeKg === "" ? null : Number(weighbridgeKg),
                  qualityNote,
                });
                if (!res.ok) setError(res.error);
                else {
                  setReceiptMsg(tr("Đã gửi phiếu cân giao hàng."));
                  router.refresh();
                }
              });
            }}
          >
            <div className="space-y-1">
              <Label htmlFor={`deliv-${itemId}`}>{tr("Số lượng thực giao")}</Label>
              <Input id={`deliv-${itemId}`} type="number" min={0} max={quantity} value={deliveredQty} onChange={(e) => setDeliveredQty(e.target.value)} required />
            </div>
            <div className="space-y-1">
              <Label htmlFor={`wb-${itemId}`}>{tr("Khối lượng cân thực tế (kg)")}</Label>
              <Input id={`wb-${itemId}`} type="number" min={0} step="0.1" value={weighbridgeKg} onChange={(e) => setWeighbridgeKg(e.target.value)} />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor={`qnote-${itemId}`}>{tr("Ghi chú chất lượng / tình trạng")}</Label>
              <Input id={`qnote-${itemId}`} value={qualityNote} onChange={(e) => setQualityNote(e.target.value)} maxLength={1000} />
            </div>
            <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
              <Button type="submit" size="sm" disabled={pending}>{tr("Gửi phiếu cân")}</Button>
              {receiptMsg && <span className="text-xs text-primary">{receiptMsg}</span>}
            </div>
          </form>
        </details>
      )}
      {canReturnStock && (
        <form
          className="flex flex-wrap items-end gap-2 rounded-lg border border-amber-300 bg-amber-50/50 p-3 text-sm dark:bg-amber-950/20"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              setError(null);
              const res = await confirmReceiptStockReturn({ itemId, returnQty: Number(returnQty) });
              if (!res.ok) setError(res.error);
              else router.refresh();
            });
          }}
        >
          <div className="space-y-1">
            <Label htmlFor={`ret-${itemId}`}>{tr("Số lượng nhập lại kho")} (≤ {maxReturn})</Label>
            <Input id={`ret-${itemId}`} type="number" min={1} max={maxReturn} className="w-28" value={returnQty} onChange={(e) => setReturnQty(e.target.value)} required />
          </div>
          <Button type="submit" size="sm" variant="outline" disabled={pending}>{tr("Xác nhận nhập lại kho")}</Button>
        </form>
      )}
      {isCod && (status === "shipping" || status === "completed") && (
        <details className="rounded-lg border p-3 text-sm">
          <summary className="cursor-pointer font-medium">
            {tr("Thu tiền COD")}
            {cod ? ` · ${formatVND(Number(cod.collected_amount))} / ${formatVND(Number(cod.expected_amount))}` : ""}
          </summary>
          <form
            className="mt-3 grid gap-3 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                setError(null);
                setCodMsg(null);
                const res = await recordCodCollection({
                  itemId,
                  collectedAmount: Number(collectedAmt),
                  receiptRef,
                });
                if (!res.ok) setError(res.error);
                else {
                  setCodMsg(tr("Đã ghi nhận thu COD."));
                  router.refresh();
                }
              });
            }}
          >
            <div className="space-y-1">
              <Label htmlFor={`cod-amt-${itemId}`}>{tr("Số tiền đã thu (VND)")}</Label>
              <Input id={`cod-amt-${itemId}`} type="number" min={0} step={1000} value={collectedAmt} onChange={(e) => setCollectedAmt(e.target.value)} required />
            </div>
            <div className="space-y-1">
              <Label htmlFor={`cod-ref-${itemId}`}>{tr("Mã biên nhận / ghi chú")}</Label>
              <Input id={`cod-ref-${itemId}`} value={receiptRef} onChange={(e) => setReceiptRef(e.target.value)} maxLength={120} />
            </div>
            <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
              <Button type="submit" size="sm" disabled={pending}>{tr("Xác nhận thu COD")}</Button>
              {cod && cod.discrepancy_amount !== 0 && (
                <span className="text-xs font-medium text-amber-700">{tr("Chênh lệch")}: {formatVND(Number(cod.discrepancy_amount))}</span>
              )}
              {codMsg && <span className="text-xs text-primary">{codMsg}</span>}
            </div>
          </form>
        </details>
      )}
      {blockedByPayment && <p className="text-xs text-amber-700">{tr("Chờ thanh toán hoặc đối soát trước khi tiếp tục.")}</p>}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
