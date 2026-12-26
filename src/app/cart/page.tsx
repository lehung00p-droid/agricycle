"use client";
import {useI18n} from "@/lib/i18n/client";

import Link from "next/link";
import { Minus, Plus, Trash2 } from "lucide-react";
import { useCartStore, useCartHydrated, cartTotal } from "@/lib/cart-store";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function CartPage() {
  const {t:tr ,formatVND}=useI18n();

  const hydrated = useCartHydrated();
  const items = useCartStore((s) => s.items);
  const increase = useCartStore((s) => s.increase);
  const decrease = useCartStore((s) => s.decrease);
  const removeItem = useCartStore((s) => s.removeItem);

  if (!hydrated) return <div className="container mx-auto p-6">{tr("Đang tải...")}</div>;

  if (items.length === 0) {
    return (
      <div className="container mx-auto max-w-2xl p-6 text-center">
        <p className="mb-4 text-muted-foreground">{tr("Giỏ hàng của bạn đang trống.")}</p>
        <Link href="/browse" className={buttonVariants()}>
          {tr("Tiếp tục mua sắm")}
        </Link>
      </div>
    );
  }

  return (
    <div className="container mx-auto max-w-3xl space-y-4">
      <h1 className="text-2xl font-bold">{tr("Giỏ hàng")}</h1>
      <Card>
        <CardHeader>
          <CardTitle>{items.length} {tr("sản phẩm")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {items.map((i) => (
            <div key={i.listingId} className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
              <div className="min-w-0">
                <p className="truncate font-medium">{i.title}</p>
                <p className="text-sm text-muted-foreground">
                  {formatVND(i.price)} / {i.unit ?? tr("đơn vị")}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button size="icon" variant="outline" aria-label={tr("Giảm số lượng")} onClick={() => decrease(i.listingId)}>
                  <Minus />
                </Button>
                <span className="w-8 text-center">{i.quantity}</span>
                <Button size="icon" variant="outline" aria-label={tr("Tăng số lượng")} onClick={() => increase(i.listingId)}>
                  <Plus />
                </Button>
                <Button size="icon" variant="ghost" aria-label={tr("Xóa khỏi giỏ")} onClick={() => removeItem(i.listingId)}>
                  <Trash2 />
                </Button>
              </div>
            </div>
          ))}
          <div className="flex justify-between text-lg font-bold">
            <span>{tr("Tạm tính")}</span>
            <span className="text-green-700">{formatVND(cartTotal(items))}</span>
          </div>
        </CardContent>
        <CardContent className="flex justify-end gap-3">
          <Link href="/browse" className={buttonVariants({ variant: "outline" })}>
            {tr("Tiếp tục mua sắm")}
          </Link>
          <Link href="/checkout" className={buttonVariants()}>
            {tr("Thanh toán")}
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
