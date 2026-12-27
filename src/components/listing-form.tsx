"use client";
import {useI18n} from "@/lib/i18n/client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createListing, updateListing } from "@/app/farmer/actions";
import { listingSchema, firstError, UNITS } from "@/lib/validation";
import { ImageUploader, type UploadedImage } from "@/components/image-uploader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, Select, Textarea } from "@/components/ui/form";
import { VietnamPlacePicker } from "@/components/domain/vietnam-place-picker";
import type { Category } from "@/lib/types";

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

  return (
    <form onSubmit={submit} className="mx-auto max-w-2xl space-y-4" noValidate>
      <div className="space-y-2">
        <Label htmlFor="title">{tr("Tên sản phẩm")}</Label>
        <Input id="title" value={f.title} onChange={(e) => set("title", e.target.value)} required maxLength={150} placeholder={tr("VD: Rơm khô ép bó")} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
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
        <div className="space-y-2">
          <Label htmlFor="region">{tr("Khu vực")}</Label>
          <Input id="region" value={f.region} onChange={(e) => { setPickedLabel(""); setPickedProvince(""); setF({...f,region:e.target.value,lat:"",lng:"",shareArea:false}); }} maxLength={100} placeholder={tr("VD: Xã Cam Lâm, huyện Cam Lâm, Khánh Hòa")} />
        </div>
      </div>
      <fieldset className="space-y-3">
        <legend>{tr("Điểm lấy hàng riêng tư (không bắt buộc)")}</legend>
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
      <div className="space-y-2">
        <Label htmlFor="description">{tr("Mô tả")}</Label>
        <Textarea id="description" value={f.description} onChange={(e) => set("description", e.target.value)} maxLength={5000} placeholder={tr("Chất lượng, cách đóng gói, nguồn gốc...")} />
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
      <div className="space-y-2">
        <Label htmlFor="status">{tr("Trạng thái")}</Label>
        <Select id="status" value={f.status} onChange={(e) => set("status", e.target.value as "active" | "hidden")}>
          <option value="active">{tr("Đang bán")}</option>
          <option value="hidden">{tr("Tạm ẩn")}</option>
        </Select>
      </div>
      {error && <Alert kind="error">{error}</Alert>}
      <div className="flex gap-2">
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? tr("Đang lưu...") : f.id ? tr("Lưu thay đổi") : tr("Đăng bán")}
        </Button>
        <Button type="button" variant="outline" size="lg" onClick={() => router.push("/farmer/listings")}>{tr("Hủy")}</Button>
      </div>
    </form>
  );
}
