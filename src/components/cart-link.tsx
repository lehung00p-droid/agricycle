"use client";
import {useI18n} from "@/lib/i18n/client";

import Link from "next/link";
import { ShoppingCart } from "lucide-react";
import { cartCount, useCartHydrated, useCartStore } from "@/lib/cart-store";

export function CartLink() {
  const {t:tr}=useI18n();

  const hydrated = useCartHydrated();
  const items = useCartStore((s) => s.items);
  const n = hydrated ? cartCount(items) : 0;
  return (
    <Link
      href="/cart"
      aria-label={`${tr("Giỏ hàng")}${n ? `, ${n} ${tr("sản phẩm")}` : ""}`}
      className="relative inline-flex size-9 items-center justify-center rounded-lg hover:bg-muted"
    >
      <ShoppingCart className="size-5" />
      {n > 0 && (
        <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-primary px-1 text-center text-[11px] font-semibold leading-5 text-primary-foreground">
          {n > 99 ? "99+" : n}
        </span>
      )}
    </Link>
  );
}
