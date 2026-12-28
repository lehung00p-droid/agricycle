"use client";

import { useEffect } from "react";
import { useCartHydrated, useCartStore } from "@/lib/cart-store";

/** Keeps localStorage cart isolated per authenticated user on shared browsers. */
export function CartSessionSync({ userId }: { userId: string | null }) {
  const hydrated = useCartHydrated();
  const syncOwner = useCartStore((s) => s.syncOwner);

  useEffect(() => {
    if (!hydrated) return;
    syncOwner(userId);
  }, [hydrated, userId, syncOwner]);

  return null;
}
