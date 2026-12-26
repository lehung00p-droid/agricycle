"use client";
import {useI18n} from "@/lib/i18n/client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Leaf } from "lucide-react";
import { useCartStore } from "@/lib/cart-store";
import { calcCo2e } from "@/lib/carbon";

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
  imageUrl: string | null;
  isOwner: boolean;
  co2eFactor: number | null;
  unitWeights: Record<string, number> | null;
}

export function AddToCart(p: AddToCartProps) {
  const {t:tr,label,formatVND,formatKg}=useI18n();

  const router = useRouter();
  const addItem = useCartStore((s) => s.addItem);
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);

  if (p.isOwner) return <Alert kind="info">{tr("Đây là tin đăng của bạn nên bạn không thể mua.")}</Alert>;
  if (p.stock <= 0) return <Alert kind="warning">{tr("Sản phẩm đã hết hàng.")}</Alert>;

  const q = Math.max(1, Math.min(p.stock, Math.floor(qty) || 1));
  const co2 = calcCo2e(q, p.unit, p.co2eFactor, p.unitWeights);

  const add = () => {
    addItem(
      { listingId: p.listingId, farmerId: p.farmerId, title: p.title, price: p.price, unit: p.unit, imageUrl: p.imageUrl, stock: p.stock },
      q
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <label htmlFor="qty" className="text-sm font-medium">{tr("Số lượng (")}{label(String(p.unit ?? ""))})</label>
        <Input
          id="qty"
          type="number"
          min={1}
          max={p.stock}
          value={qty}
          onChange={(e) => setQty(Number(e.target.value))}
          className="w-28"
        />
        <span className="text-xs text-muted-foreground">{tr("Còn")} {p.stock}</span>
      </div>
      <p className="text-lg font-bold">{tr("Tạm tính:")} <span className="text-primary">{formatVND(p.price * q)}</span></p>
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
          onClick={() => {
            add();
            setAdded(true);
          }}
        >
          {tr("Thêm vào giỏ")}
        </Button>
        <Button
          size="lg"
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
          {tr("Đã thêm vào giỏ hàng.")} <a href="/cart" className="font-medium underline">{tr("Xem giỏ hàng")}</a>
        </Alert>
      )}
    </div>
  );
}
