"use client";
import {useI18n} from "@/lib/i18n/client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setItemStatus } from "./actions";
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
  status,
  blockedByPayment,
  shipment,
}: {
  itemId: string;
  status: OrderStatus;
  blockedByPayment: boolean;
  shipment?: ShipmentSummary | null;
}) {
  const { label, t: tr } = useI18n();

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
      {blockedByPayment && <p className="text-xs text-amber-700">{tr("Chờ thanh toán hoặc đối soát trước khi tiếp tục.")}</p>}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
