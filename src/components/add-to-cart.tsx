"use client";
import { useI18n } from "@/lib/i18n/client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Leaf } from "lucide-react";
import { useCartStore } from "@/lib/cart-store";
import { calcCo2e } from "@/lib/carbon";
import { effectiveUnitPrice, type BulkTier } from "@/lib/pricing";
import { MAX_ORDER_QTY } from "@/lib/validation";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/form";

export interface AddToCartProps {
  listingId: string;
  farmerId: string;
  title: string;
  price: number;
  unit: string;
  stock: number;
  minOrderQty?: number;
  bulkTiers?: BulkTier[];
  imageUrl: string | null;
  isOwner: boolean;
  co2eFactor: number | null;
  unitWeights: Record<string, number> | null;
}

export function AddToCart(p: AddToCartProps) {
  const { t: tr, label, formatVND, formatKg } = useI18n();

  const router = useRouter();
  const addItem = useCartStore((s) => s.addItem);
  const moq = Math.max(1, Math.min(MAX_ORDER_QTY, Math.floor(p.minOrderQty ?? 1)));
  const maxQty = Math.max(1, Math.min(p.stock, MAX_ORDER_QTY));
  const [qty, setQty] = useState(Math.min(moq, maxQty));
  const [added, setAdded] = useState(false);

  if (p.isOwner) return <Alert kind="info">{tr("Đây là tin đăng của bạn nên bạn không thể mua.")}</Alert>;
  if (p.stock <= 0) return <Alert kind="warning">{tr("Sản phẩm đã hết hàng.")}</Alert>;

  const q = Math.max(1, Math.min(maxQty, Math.floor(qty) || 1));
  const unitPrice = effectiveUnitPrice(p.price, p.bulkTiers, q);
  const belowMoq = q < moq;
  const co2 = calcCo2e(q, p.unit, p.co2eFactor, p.unitWeights);

  const add = () => {
    addItem(
      {
        listingId: p.listingId,
        farmerId: p.farmerId,
        title: p.title,
        price: p.price,
        unit: p.unit,
        imageUrl: p.imageUrl,
        stock: p.stock,
        minOrderQty: moq,
        bulkTiers: p.bulkTiers ?? [],
      },
      q
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="qty" className="text-sm font-medium">
          {tr("Số lượng (")}
          {label(String(p.unit ?? ""))})
        </label>
        <Input
          id="qty"
          type="number"
          min={moq}
          max={maxQty}
          value={qty}
          onChange={(e) => setQty(Number(e.target.value))}
          className="w-28"
        />
        <span className="text-xs text-muted-foreground">
          {tr("Còn")} {p.stock}
          {moq > 1 ? ` · MOQ: ${moq}` : ""}
        </span>
      </div>
      {belowMoq && (
        <p className="text-xs text-destructive">
          {tr("Cần đặt tối thiểu")} {moq} {label(String(p.unit ?? ""))} ({tr("còn thiếu")} {moq - q}).
        </p>
      )}
      <p className="text-lg font-bold">
        {tr("Tạm tính:")}{" "}
        <span className="text-primary tabular-nums">{formatVND(unitPrice * q)}</span>
        {unitPrice < p.price && (
          <span className="ml-2 text-xs font-medium text-green-700">
            ({formatVND(unitPrice)} / {label(String(p.unit ?? ""))} ·{" "}
            <span className="line-through text-muted-foreground">{formatVND(p.price)}</span>)
          </span>
        )}
      </p>
      {co2 > 0 && (
        <p className="flex items-center gap-1.5 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">
          <Leaf className="size-4" aria-hidden />
          {tr("Ước tính giảm phát thải khi mua:")} <strong>{formatKg(co2, 2)} kg CO₂e</strong>
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          size="lg"
          variant="outline"
          disabled={belowMoq || p.stock < moq}
          onClick={() => {
            add();
            setAdded(true);
          }}
        >
          {tr("Thêm vào giỏ")}
        </Button>
        <Button
          size="lg"
          disabled={belowMoq || p.stock < moq}
          onClick={() => {
            add();
            router.push("/checkout");
          }}
        >
          {tr("Mua ngay")}
        </Button>
      </div>
      {added && (
        <Alert kind="success">
          {tr("Đã thêm vào giỏ hàng.")}{" "}
          <a href="/cart" className="font-medium underline">
            {tr("Xem giỏ hàng")}
          </a>
        </Alert>
      )}
    </div>
  );
}
