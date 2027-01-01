"use client";
import {useI18n} from "@/lib/i18n/client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createListing, updateListing } from "@/app/farmer/actions";
import Link from "next/link";
import { Plus, Trash2, Sparkles } from "lucide-react";
import { listingSchema, firstError, MAX_ORDER_QTY, UNITS } from "@/lib/validation";
import { ImageUploader, type UploadedImage } from "@/components/image-uploader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, Select, Textarea } from "@/components/ui/form";
import { VietnamPlacePicker } from "@/components/domain/vietnam-place-picker";
import { VoiceListingAssistant } from "@/components/voice-listing-assistant";
import type { Category } from "@/lib/types";

export interface BulkTierDraft {
  min_qty: number | "";
  unit_price: number | "";
}

export interface ListingFormInitial {
  updatedAt?: string;
  id?: string;
  title: string;
  description: string;
  categoryId: string | null;
  price: number | "";
  unit: string;
  stock: number | "";
  region: string;
  lat?: number | "";
  lng?: number | "";
  shareArea?: boolean;
  minOrderQty?: number | "";
  moisturePct?: number | "";
  packagingType?: string;
  harvestWindow?: string;
  bulkTiers?: BulkTierDraft[];
  status: "active" | "hidden";
  images: UploadedImage[];
}

const EMPTY: ListingFormInitial = {
  title: "",
  description: "",
  categoryId: null,
  price: "",
  unit: "kg",
  stock: "",
  region: "",
  minOrderQty: 1,
  moisturePct: "",
  packagingType: "",
  harvestWindow: "",
  bulkTiers: [],
  status: "active",
  images: [],
};

export function ListingForm({
  userId,
  categories,
  initial = EMPTY,
}: {
  userId: string;
  categories: Category[];
  initial?: ListingFormInitial;
}) {
  const {t:tr,label}=useI18n();

  const router = useRouter();
  const [f, setF] = useState(initial);
  const [pickedProvince, setPickedProvince] = useState("");
  const [pickedLabel, setPickedLabel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = <K extends keyof ListingFormInitial>(k: K, v: ListingFormInitial[K]) => setF((s) => ({ ...s, [k]: v }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const payload = {
      title: f.title,
      description: f.description,
      categoryId: f.categoryId || null,
      price: f.price,
      unit: f.unit,
      stock: f.stock,
      region: f.region,
      lat: f.lat === "" ? null : f.lat ?? null,
      lng: f.lng === "" ? null : f.lng ?? null,
      shareArea: f.shareArea ?? false,
      minOrderQty: f.minOrderQty === "" || f.minOrderQty === undefined ? 1 : f.minOrderQty,
      moisturePct: f.moisturePct === "" || f.moisturePct === undefined ? null : f.moisturePct,
      packagingType: f.packagingType ?? "",
      harvestWindow: f.harvestWindow ?? "",
      bulkTiers: (f.bulkTiers ?? [])
        .filter((tier) => tier.min_qty !== "" || tier.unit_price !== "")
        .map((tier) => ({
          min_qty: tier.min_qty === "" ? 0 : tier.min_qty,
          unit_price: tier.unit_price === "" ? 0 : tier.unit_price,
        })),
      status: f.status,
      imagePaths: f.images.map((i) => i.path),
    };
    const parsed = listingSchema.safeParse(payload);
    if (!parsed.success) {
      setError(firstError(parsed.error));
      return;
    }
    start(async () => {
      const res = f.id ? await updateListing(f.id, payload, initial.updatedAt) : await createListing(payload);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      router.push("/farmer/listings");
      router.refresh();
    });
  };

  const cat = categories.find((c) => c.id === f.categoryId);
  const hasB2bValues = Boolean(
    f.id && (
      (f.minOrderQty !== "" && f.minOrderQty !== undefined && Number(f.minOrderQty) > 1) ||
      (f.moisturePct !== "" && f.moisturePct !== undefined) ||
      f.packagingType ||
      f.harvestWindow ||
      (f.bulkTiers?.length ?? 0) > 0
    )
  );

  return (
    <div className="space-y-6">
      {!f.id && (
        <VoiceListingAssistant
          categories={categories.map((c) => ({ id: c.id, name: c.name, slug: c.slug }))}
          onApplyDraft={(draft) => {
            setF((s) => ({
              ...s,
              title: draft.title || s.title,
              description: draft.description || s.description,
              categoryId: draft.categoryId ?? s.categoryId,
              price: draft.price !== "" ? draft.price : s.price,
              unit: draft.unit || s.unit,
              stock: draft.stock !== "" ? draft.stock : s.stock,
              region: draft.region || s.region,
              moisturePct: draft.moisturePct !== "" ? draft.moisturePct : s.moisturePct,
              minOrderQty: draft.minOrderQty !== "" ? draft.minOrderQty : s.minOrderQty,
              packagingType: draft.packagingType || s.packagingType,
              harvestWindow: draft.harvestWindow || s.harvestWindow,
            }));
          }}
        />
      )}
      <form onSubmit={submit} className="mx-auto max-w-2xl space-y-6" noValidate>
      <section className="surface space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="eyebrow">{tr("Bước 1 / 3")}</p>
            <h2 className="mt-1 text-lg font-semibold">{tr("Thông tin sản phẩm & Giá bán")}</h2>
          </div>
          <Link href="/ai" className="text-link text-xs">
            <Sparkles className="size-4" aria-hidden />
            {tr("Cần gợi ý mô tả? Dùng Trợ lý AI")}
          </Link>
        </div>
        <div className="space-y-2">
          <Label htmlFor="title">{tr("Tên sản phẩm")}</Label>
          <Input id="title" value={f.title} onChange={(e) => set("title", e.target.value)} required maxLength={150} placeholder={tr("VD: Vỏ xoài tươi sau gọt sấy dẻo (Cam Hải Tây)")} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="category">{tr("Danh mục")}</Label>
          <Select id="category" value={f.categoryId ?? ""} onChange={(e) => set("categoryId", e.target.value || null)}>
            <option value="">{tr("— Chọn danh mục —")}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </Select>
          {cat && <p className="text-xs text-muted-foreground">{tr("Dùng để ước tính giảm phát thải CO₂e cho người mua.")}</p>}
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="price">{tr("Giá (VND)")}</Label>
            <Input id="price" type="number" min={1} step={1} value={f.price} onChange={(e) => set("price", e.target.value === "" ? "" : Number(e.target.value))} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="unit">{tr("Đơn vị")}</Label>
            <Select id="unit" value={f.unit} onChange={(e) => set("unit", e.target.value)}>
              {UNITS.map((u) => (
                <option key={u} value={u}>{label(String(u ?? ""))}</option>
              ))}
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="stock">{tr("Tồn kho")}</Label>
            <Input id="stock" type="number" min={0} step={1} value={f.stock} onChange={(e) => set("stock", e.target.value === "" ? "" : Number(e.target.value))} required />
          </div>
        </div>
        <div className="space-y-2">
          <Label>{tr("Ảnh sản phẩm")}</Label>
          <ImageUploader userId={userId} value={f.images} onChange={(v) => set("images", v)} />
        </div>
      </section>

      <section className="surface space-y-4">
        <div>
          <p className="eyebrow">{tr("Bước 2 / 3")}</p>
          <h2 className="mt-1 text-lg font-semibold">{tr("Khu vực & Điểm lấy hàng")}</h2>
        </div>
        <div className="space-y-2">
          <Label htmlFor="region">{tr("Khu vực")}</Label>
          <Input id="region" value={f.region} onChange={(e) => { setPickedLabel(""); setPickedProvince(""); setF({...f,region:e.target.value,lat:"",lng:"",shareArea:false}); }} maxLength={100} placeholder={tr("VD: Xã Cam Lâm, Khánh Hòa")} />
        </div>
        <fieldset className="space-y-3">
          <legend className="text-sm font-medium">{tr("Điểm lấy hàng riêng tư (không bắt buộc)")}</legend>
          <p className="text-sm text-muted-foreground">{tr("Chỉ tài khoản của bạn xem được tọa độ này. Đổi khu vực sẽ xóa điểm cũ khi lưu.")}</p>
          <VietnamPlacePicker
            idPrefix="listing-pickup"
            label={tr("Vị trí lấy hàng")}
            value={{
              label: pickedLabel || f.region,
              province: pickedProvince,
              lat: f.lat === "" || f.lat === undefined ? null : Number(f.lat),
              lng: f.lng === "" || f.lng === undefined ? null : Number(f.lng),
            }}
            onChange={(next) => {
              setPickedProvince(next.province);
              setPickedLabel(next.label);
              setF((s) => ({
                ...s,
                lat: next.lat === null ? "" : next.lat,
                lng: next.lng === null ? "" : next.lng,
                region: next.label && (!s.region || s.region === pickedLabel) ? next.label : s.region,
              }));
            }}
          />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.shareArea ?? false} onChange={e=>set("shareArea",e.target.checked)} /> {tr("Công khai khu vực đã làm tròn đến 0,1° trên bản đồ")}</label>
        </fieldset>
      </section>

      <section className="surface space-y-4">
        <div>
          <p className="eyebrow">{tr("Bước 3 / 3")}</p>
          <h2 className="mt-1 text-lg font-semibold">{tr("Mô tả & Tùy chọn bán sỉ B2B")}</h2>
        </div>
        <div className="space-y-2">
          <Label htmlFor="description">{tr("Mô tả")}</Label>
          <Textarea id="description" value={f.description} onChange={(e) => set("description", e.target.value)} maxLength={5000} placeholder={tr("Chất lượng, cách đóng gói, nguồn gốc...")} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="status">{tr("Trạng thái")}</Label>
          <Select id="status" value={f.status} onChange={(e) => set("status", e.target.value as "active" | "hidden")}>
            <option value="active">{tr("Đang bán")}</option>
            <option value="hidden">{tr("Tạm ẩn")}</option>
          </Select>
        </div>
        <details className="rounded-xl border p-4" open={hasB2bValues}>
          <summary className="cursor-pointer text-sm font-semibold">{tr("Thông số B2B & Giá sỉ (tùy chọn)")}</summary>
          <div className="mt-4 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="minOrderQty">{tr("Số lượng mua tối thiểu (MOQ)")}</Label>
                <Input
                  id="minOrderQty"
                  type="number"
                  min={1}
                  max={MAX_ORDER_QTY}
                  step={1}
                  value={f.minOrderQty ?? 1}
                  onChange={(e) => set("minOrderQty", e.target.value === "" ? "" : Number(e.target.value))}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="moisturePct">{tr("Độ ẩm tự khai (%)")}</Label>
                <Input
                  id="moisturePct"
                  type="number"
                  min={0}
                  max={100}
                  step="0.1"
                  value={f.moisturePct ?? ""}
                  onChange={(e) => set("moisturePct", e.target.value === "" ? "" : Number(e.target.value))}
                  placeholder={tr("VD: 12.5")}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="packagingType">{tr("Quy cách đóng gói")}</Label>
                <Input
                  id="packagingType"
                  maxLength={80}
                  value={f.packagingType ?? ""}
                  onChange={(e) => set("packagingType", e.target.value)}
                  placeholder={tr("VD: Ép kiện 20kg, đóng bao Jumbo")}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="harvestWindow">{tr("Thời gian thu hoạch")}</Label>
                <Input
                  id="harvestWindow"
                  maxLength={100}
                  value={f.harvestWindow ?? ""}
                  onChange={(e) => set("harvestWindow", e.target.value)}
                  placeholder={tr("VD: Vụ Đông Xuân, tháng 3–4")}
                />
              </div>
            </div>
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label>{tr("Giá sỉ theo số lượng")}</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={(f.bulkTiers?.length ?? 0) >= 10}
                  onClick={() =>
                    set("bulkTiers", [...(f.bulkTiers ?? []), { min_qty: "", unit_price: "" }])
                  }
                >
                  <Plus className="size-4" aria-hidden />
                  {tr("Thêm bậc giá")}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                {tr("Đơn giá sỉ áp dụng khi người mua đạt từ mức số lượng tương ứng và không được cao hơn giá niêm yết.")}
              </p>
              {(f.bulkTiers ?? []).length > 0 && (
                <div className="space-y-2">
                  {(f.bulkTiers ?? []).map((tier, idx) => (
                    <div key={idx} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
                      <div className="space-y-1">
                        <Label htmlFor={`tier-qty-${idx}`} className="text-xs">{tr("Từ số lượng")}</Label>
                        <Input
                          id={`tier-qty-${idx}`}
                          type="number"
                          min={2}
                          max={MAX_ORDER_QTY}
                          step={1}
                          value={tier.min_qty}
                          onChange={(e) => {
                            const next = [...(f.bulkTiers ?? [])];
                            next[idx] = { ...next[idx], min_qty: e.target.value === "" ? "" : Number(e.target.value) };
                            set("bulkTiers", next);
                          }}
                          placeholder="100"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor={`tier-price-${idx}`} className="text-xs">{tr("Đơn giá sỉ (VND)")}</Label>
                        <Input
                          id={`tier-price-${idx}`}
                          type="number"
                          min={1}
                          step={1}
                          value={tier.unit_price}
                          onChange={(e) => {
                            const next = [...(f.bulkTiers ?? [])];
                            next[idx] = { ...next[idx], unit_price: e.target.value === "" ? "" : Number(e.target.value) };
                            set("bulkTiers", next);
                          }}
                          placeholder="1500"
                        />
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        aria-label={tr("Xóa bậc giá")}
                        onClick={() => set("bulkTiers", (f.bulkTiers ?? []).filter((_, i) => i !== idx))}
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </details>
      </section>

      {error && <Alert kind="error">{error}</Alert>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? tr("Đang lưu...") : f.id ? tr("Lưu thay đổi") : tr("Đăng bán")}
        </Button>
        <Button type="button" variant="outline" size="lg" onClick={() => router.push("/farmer/listings")}>{tr("Hủy")}</Button>
      </div>
    </form>
    </div>
  );
}
