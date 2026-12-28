"use client";
import { useI18n } from "@/lib/i18n/client";

import Link from "next/link";
import { Minus, Plus, Trash2 } from "lucide-react";
import { useCartStore, useCartHydrated, cartItemUnitPrice, cartTotal } from "@/lib/cart-store";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function CartPage() {
  const { t: tr, formatVND, label } = useI18n();

  const hydrated = useCartHydrated();
  const items = useCartStore((s) => s.items);
  const increase = useCartStore((s) => s.increase);
  const decrease = useCartStore((s) => s.decrease);
  const removeItem = useCartStore((s) => s.removeItem);

  if (!hydrated) return <div className="container mx-auto p-6">{tr("Đang tải...")}</div>;

  if (items.length === 0) {
    return (
      <div className="container mx-auto max-w-2xl space-y-4 p-6 text-center">
        <h1 className="text-2xl font-bold">{tr("Giỏ hàng")}</h1>
        <p className="text-muted-foreground">{tr("Giỏ hàng của bạn đang trống.")}</p>
        <Link href="/browse" className={buttonVariants()}>
          {tr("Tiếp tục mua sắm")}
        </Link>
      </div>
    );
  }

  const hasMoqIssue = items.some((i) => i.quantity < Math.max(1, i.minOrderQty ?? 1));

  return (
    <div className="container mx-auto max-w-3xl space-y-4">
      <h1 className="text-2xl font-bold">{tr("Giỏ hàng")}</h1>
      <Card>
        <CardHeader>
          <CardTitle>
            {items.length} {tr("sản phẩm")}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {items.map((i) => {
            const unitPrice = cartItemUnitPrice(i);
            const moq = Math.max(1, i.minOrderQty ?? 1);
            const belowMoq = i.quantity < moq;
            const discounted = unitPrice < i.price;
            return (
              <div key={i.listingId} className="space-y-1 border-b pb-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{i.title}</p>
                    <p className="text-sm text-muted-foreground tabular-nums">
                      <span className={discounted ? "font-medium text-primary" : undefined}>{formatVND(unitPrice)}</span>{" "}
                      / {label(String(i.unit ?? tr("đơn vị")))}
                      {discounted && (
                        <span className="ml-2 text-xs line-through">{formatVND(i.price)}</span>
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button size="icon" variant="outline" aria-label={tr("Giảm số lượng")} onClick={() => decrease(i.listingId)}>
                      <Minus />
                    </Button>
                    <span className="w-12 text-center tabular-nums">{i.quantity}</span>
                    <Button size="icon" variant="outline" aria-label={tr("Tăng số lượng")} onClick={() => increase(i.listingId)}>
                      <Plus />
                    </Button>
                    <Button size="icon" variant="ghost" aria-label={tr("Xóa khỏi giỏ")} onClick={() => removeItem(i.listingId)}>
                      <Trash2 />
                    </Button>
                  </div>
                </div>
                {belowMoq && (
                  <p className="text-xs text-destructive">
                    {tr("Cần đặt tối thiểu")} {moq} {label(String(i.unit ?? tr("đơn vị")))} ({tr("còn thiếu")} {moq - i.quantity}).
                  </p>
                )}
              </div>
            );
          })}
          <div className="flex justify-between text-lg font-bold">
            <span>{tr("Tạm tính")}</span>
            <span className="text-green-700 tabular-nums">{formatVND(cartTotal(items))}</span>
          </div>
          {hasMoqIssue && (
            <p className="text-xs text-destructive">
              {tr("Một số sản phẩm chưa đạt số lượng đặt tối thiểu (MOQ). Vui lòng tăng số lượng trước khi đặt hàng.")}
            </p>
          )}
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
