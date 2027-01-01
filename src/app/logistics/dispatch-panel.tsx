"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ClipboardCheck, Truck, Warehouse } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Alert, Select } from "@/components/ui/form";
import { useI18n } from "@/lib/i18n/client";
import { useToast } from "@/components/ui/toast";
import {
  bookHubAppointmentAction,
  createCarrierProfileAction,
  recordHubStockMovementAction,
  recordTripPodAction,
  registerCarrierVehicleAction,
} from "@/modules/logistics/dispatch-actions";

interface HubSummary {
  id: string;
  name: string;
  capacityKg: number | null;
  currentStockKg: number;
}

interface CarrierSummary {
  id: string;
  name: string;
}

interface TripSummary {
  id: string;
  tripCode: string;
  status: string;
}

export function DispatchPanel({
  hubs,
  carriers,
  trips,
}: {
  hubs: HubSummary[];
  carriers: CarrierSummary[];
  trips: TripSummary[];
}) {
  const { t } = useI18n();
  const toast = useToast();
  const router = useRouter();
  const [tab, setTab] = useState<"carrier" | "hub" | "pod">("carrier");
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [podKey, setPodKey] = useState(() => `pod-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

  return (
    <section className="surface space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Truck className="size-5 text-primary" aria-hidden />
          <h2 className="text-xl font-semibold">{t("Điều phối vận tải & Kho tập kết")}</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant={tab === "carrier" ? "default" : "outline"} size="sm" onClick={() => { setTab("carrier"); setError(""); }}>
            <Truck className="size-4" aria-hidden />
            {t("Đối tác & Xe")}
          </Button>
          <Button type="button" variant={tab === "hub" ? "default" : "outline"} size="sm" onClick={() => { setTab("hub"); setError(""); }}>
            <Warehouse className="size-4" aria-hidden />
            {t("Nhập/Xuất kho & Lịch hẹn")}
          </Button>
          <Button type="button" variant={tab === "pod" ? "default" : "outline"} size="sm" onClick={() => { setTab("pod"); setError(""); }}>
            <ClipboardCheck className="size-4" aria-hidden />
            {t("Ghi nhận POD")}
          </Button>
        </div>
      </div>

      {error && <Alert kind="error">{error}</Alert>}

      {tab === "carrier" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <form
            className="space-y-3 rounded-xl border p-4"
            onSubmit={(e) => {
              e.preventDefault();
              setError("");
              const fd = new FormData(e.currentTarget);
              const regions = String(fd.get("regions") ?? "")
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean);
              start(async () => {
                const res = await createCarrierProfileAction({
                  name: String(fd.get("name") ?? ""),
                  serviceRegions: regions,
                  operatingHours: String(fd.get("hours") ?? ""),
                });
                if (!res.ok) {
                  setError(res.error);
                  return;
                }
                toast(t("Đã tạo hồ sơ đơn vị vận tải."));
                (e.target as HTMLFormElement).reset();
                router.refresh();
              });
            }}
          >
            <h3 className="font-semibold">{t("Tạo hồ sơ đối tác vận tải")}</h3>
            <div className="space-y-1">
              <Label htmlFor="car-name">{t("Tên đơn vị vận tải")}</Label>
              <Input id="car-name" name="name" required minLength={2} maxLength={120} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="car-reg">{t("Khu vực phục vụ (cách nhau dấu phẩy)")}</Label>
              <Input id="car-reg" name="regions" placeholder="Khánh Hòa, Tây Ninh" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="car-hours">{t("Giờ hoạt động")}</Label>
              <Input id="car-hours" name="hours" placeholder="06:00 - 18:00" />
            </div>
            <Button type="submit" disabled={pending}>{t("Lưu đơn vị vận tải")}</Button>
          </form>

          <form
            className="space-y-3 rounded-xl border p-4"
            onSubmit={(e) => {
              e.preventDefault();
              setError("");
              const fd = new FormData(e.currentTarget);
              start(async () => {
                const res = await registerCarrierVehicleAction({
                  carrierId: String(fd.get("carrierId") ?? ""),
                  plateCode: String(fd.get("plateCode") ?? ""),
                  vehicleClass: String(fd.get("vehicleClass") ?? "truck_2_5t"),
                  maxPayloadKg: fd.get("maxPayloadKg"),
                  maxVolumeM3: fd.get("maxVolumeM3"),
                });
                if (!res.ok) {
                  setError(res.error);
                  return;
                }
                toast(t("Đã đăng ký phương tiện."));
                (e.target as HTMLFormElement).reset();
                router.refresh();
              });
            }}
          >
            <h3 className="font-semibold">{t("Đăng ký xe vận tải")}</h3>
            {carriers.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("Hãy tạo đơn vị vận tải trước khi đăng ký xe.")}</p>
            ) : (
              <>
                <div className="space-y-1">
                  <Label htmlFor="veh-carrier">{t("Đơn vị vận tải")}</Label>
                  <Select id="veh-carrier" name="carrierId" required>
                    {carriers.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </Select>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="veh-plate">{t("Biển số xe")}</Label>
                    <Input id="veh-plate" name="plateCode" required placeholder="79C-12345" />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="veh-cls">{t("Loại xe")}</Label>
                    <Select id="veh-cls" name="vehicleClass" defaultValue="truck_2_5t">
                      <option value="motorbike">{t("Xe máy (≤100 kg)")}</option>
                      <option value="van_1t">{t("Xe tải nhẹ 1 tấn")}</option>
                      <option value="truck_2_5t">{t("Xe tải 2,5 tấn")}</option>
                      <option value="truck_8t">{t("Xe tải 8 tấn")}</option>
                      <option value="container_20t">{t("Container 20 tấn")}</option>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="veh-pay">{t("Tải trọng tối đa (kg)")}</Label>
                    <Input id="veh-pay" name="maxPayloadKg" type="number" min={1} required defaultValue={2000} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="veh-vol">{t("Dung tích thùng (m³)")}</Label>
                    <Input id="veh-vol" name="maxVolumeM3" type="number" min={0.1} step="0.1" required defaultValue={8} />
                  </div>
                </div>
                <Button type="submit" disabled={pending}>{t("Đăng ký xe")}</Button>
              </>
            )}
          </form>
        </div>
      )}

      {tab === "hub" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <form
            className="space-y-3 rounded-xl border p-4"
            onSubmit={(e) => {
              e.preventDefault();
              setError("");
              const fd = new FormData(e.currentTarget);
              start(async () => {
                const res = await recordHubStockMovementAction({
                  hubId: String(fd.get("hubId") ?? ""),
                  direction: String(fd.get("direction") ?? "in"),
                  quantityKg: fd.get("quantityKg"),
                  batchCode: String(fd.get("batchCode") ?? ""),
                  note: String(fd.get("note") ?? ""),
                });
                if (!res.ok) {
                  setError(res.error);
                  return;
                }
                toast(t("Đã cập nhật sổ tồn kho điểm tập kết."));
                (e.target as HTMLFormElement).reset();
                router.refresh();
              });
            }}
          >
            <h3 className="font-semibold">{t("Nhập / Xuất tồn kho điểm tập kết")}</h3>
            {hubs.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("Chưa có điểm tập kết nào")}</p>
            ) : (
              <>
                <div className="space-y-1">
                  <Label htmlFor="mv-hub">{t("Điểm tập kết")}</Label>
                  <Select id="mv-hub" name="hubId" required>
                    {hubs.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name} ({h.currentStockKg}{h.capacityKg ? ` / ${h.capacityKg}` : ""} kg)
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="mv-dir">{t("Loại giao dịch")}</Label>
                    <Select id="mv-dir" name="direction" defaultValue="in">
                      <option value="in">{t("Nhập kho")}</option>
                      <option value="out">{t("Xuất kho")}</option>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="mv-qty">{t("Khối lượng (kg)")}</Label>
                    <Input id="mv-qty" name="quantityKg" type="number" min={1} step="0.1" required />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="mv-batch">{t("Mã lô QR (tùy chọn)")}</Label>
                  <Input id="mv-batch" name="batchCode" placeholder="AGC-20270104-ABCDEF" />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="mv-note">{t("Ghi chú")}</Label>
                  <Input id="mv-note" name="note" maxLength={400} />
                </div>
                <Button type="submit" disabled={pending}>{t("Ghi sổ kho")}</Button>
              </>
            )}
          </form>

          <form
            className="space-y-3 rounded-xl border p-4"
            onSubmit={(e) => {
              e.preventDefault();
              setError("");
              const fd = new FormData(e.currentTarget);
              start(async () => {
                const res = await bookHubAppointmentAction({
                  hubId: String(fd.get("hubId") ?? ""),
                  direction: String(fd.get("direction") ?? "dropoff"),
                  expectedKg: fd.get("expectedKg"),
                  scheduledStart: String(fd.get("start") ?? ""),
                  scheduledEnd: String(fd.get("end") ?? ""),
                  note: String(fd.get("note") ?? ""),
                });
                if (!res.ok) {
                  setError(res.error);
                  return;
                }
                toast(t("Đã đặt lịch hẹn tại điểm tập kết."));
                (e.target as HTMLFormElement).reset();
                router.refresh();
              });
            }}
          >
            <h3 className="font-semibold">{t("Đặt lịch hẹn giao / nhận")}</h3>
            {hubs.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("Chưa có điểm tập kết nào")}</p>
            ) : (
              <>
                <div className="space-y-1">
                  <Label htmlFor="ap-hub">{t("Điểm tập kết")}</Label>
                  <Select id="ap-hub" name="hubId" required>
                    {hubs.map((h) => (
                      <option key={h.id} value={h.id}>{h.name}</option>
                    ))}
                  </Select>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="ap-dir">{t("Mục đích")}</Label>
                    <Select id="ap-dir" name="direction" defaultValue="dropoff">
                      <option value="dropoff">{t("Giao phụ phẩm vào kho")}</option>
                      <option value="pickup">{t("Nhận phụ phẩm xuất kho")}</option>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="ap-kg">{t("Khối lượng dự kiến (kg)")}</Label>
                    <Input id="ap-kg" name="expectedKg" type="number" min={1} required />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="ap-start">{t("Bắt đầu")}</Label>
                    <Input id="ap-start" name="start" type="datetime-local" required />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="ap-end">{t("Kết thúc")}</Label>
                    <Input id="ap-end" name="end" type="datetime-local" required />
                  </div>
                </div>
                <Button type="submit" disabled={pending}>{t("Đặt lịch hẹn")}</Button>
              </>
            )}
          </form>
        </div>
      )}

      {tab === "pod" && (
        <form
          className="space-y-3 rounded-xl border p-4"
          onSubmit={(e) => {
            e.preventDefault();
            setError("");
            const fd = new FormData(e.currentTarget);
            start(async () => {
              const res = await recordTripPodAction({
                tripId: String(fd.get("tripId") ?? ""),
                idempotencyKey: podKey,
                weighbridgeKg: fd.get("weighbridgeKg"),
                acceptedKg: fd.get("acceptedKg"),
                rejectedKg: fd.get("rejectedKg") || 0,
                actualDistanceKm: fd.get("actualDistanceKm") || null,
                distanceSource: String(fd.get("distanceSource") ?? "odometer_verified"),
                qrCodeRef: String(fd.get("qrCodeRef") ?? ""),
                note: String(fd.get("note") ?? ""),
              });
              if (!res.ok) {
                setError(res.error);
                return;
              }
              toast(t("Đã ghi nhận bằng chứng giao nhận (POD)."));
              setPodKey(`pod-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
              (e.target as HTMLFormElement).reset();
              router.refresh();
            });
          }}
        >
          <h3 className="font-semibold">{t("Ghi nhận bằng chứng giao nhận (POD, chống trùng khi thử lại)")}</h3>
          {trips.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("Chưa có chuyến vận chuyển nào được gán cho tài khoản của bạn.")}</p>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div className="space-y-1">
                  <Label htmlFor="pod-trip">{t("Chuyến vận chuyển")}</Label>
                  <Select id="pod-trip" name="tripId" required>
                    {trips.map((tr) => (
                      <option key={tr.id} value={tr.id}>{tr.tripCode} ({tr.status})</option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="pod-weigh">{t("Phiếu cân tổng (kg)")}</Label>
                  <Input id="pod-weigh" name="weighbridgeKg" type="number" min={0} step="0.1" required />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="pod-acc">{t("Khối lượng chấp nhận (kg)")}</Label>
                  <Input id="pod-acc" name="acceptedKg" type="number" min={0} step="0.1" required />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="pod-rej">{t("Khối lượng từ chối (kg)")}</Label>
                  <Input id="pod-rej" name="rejectedKg" type="number" min={0} step="0.1" defaultValue={0} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="pod-dist">{t("Cự ly thực tế (km)")}</Label>
                  <Input id="pod-dist" name="actualDistanceKm" type="number" min={0} step="0.1" />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="pod-src">{t("Nguồn cự ly")}</Label>
                  <Select id="pod-src" name="distanceSource" defaultValue="odometer_verified">
                    <option value="odometer_verified">{t("Đồng hồ công-tơ-mét")}</option>
                    <option value="road_provider">{t("Tuyến đường bộ từ provider")}</option>
                  </Select>
                </div>
              </div>
              <p className="text-xs text-muted-foreground tabular-nums">
                {t("Mã chống trùng lần gửi hiện tại")}: {podKey}
              </p>
              <Button type="submit" disabled={pending}>{t("Xác nhận lưu POD")}</Button>
            </>
          )}
        </form>
      )}
    </section>
  );
}
