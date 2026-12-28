import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { useEffect, useState } from "react";
import { formatVND } from "@/lib/format";
import { effectiveUnitPrice, type BulkTier } from "@/lib/pricing";
import { MAX_ORDER_QTY } from "@/lib/validation";

export { formatVND };

export interface CartItem {
  listingId: string;
  farmerId: string;
  title: string;
  /** Giá niêm yết cơ sở tại thời điểm thêm; giá thật luôn do DB tính khi đặt hàng. */
  price: number;
  unit: string | null;
  imageUrl: string | null;
  quantity: number;
  /** Tồn kho tại thời điểm thêm, để giới hạn số lượng ở UI. */
  stock: number;
  /** Số lượng đặt tối thiểu (MOQ) tại thời điểm thêm. */
  minOrderQty?: number;
  /** Bảng giá sỉ bậc thang (mirror effective_unit_price trong DB). */
  bulkTiers?: BulkTier[];
}

interface CartState {
  ownerId: string | null;
  items: CartItem[];
  syncOwner: (userId: string | null) => void;
  addItem: (item: Omit<CartItem, "quantity">, quantity?: number) => void;
  increase: (listingId: string) => void;
  decrease: (listingId: string) => void;
  setQuantity: (listingId: string, quantity: number) => void;
  removeItem: (listingId: string) => void;
  clear: () => void;
}

const clampQty = (q: number, stock: number) =>
  Math.max(1, Math.min(Math.floor(q), Math.max(1, Math.min(stock, MAX_ORDER_QTY))));

export const useCartStore = create<CartState>()(
  persist(
    (set) => ({
      ownerId: null,
      items: [],
      syncOwner: (userId) =>
        set((state) => {
          // Switching from one signed-in account to another (or signing out from a signed-in account)
          // clears the cart so Buyer A's items never leak into Buyer B's session on a shared device.
          if (userId === null) {
            return state.ownerId !== null ? { ownerId: null, items: [] } : state;
          }
          if (state.ownerId === null) {
            return { ownerId: userId, items: state.items };
          }
          if (state.ownerId !== userId) {
            return { ownerId: userId, items: [] };
          }
          return state;
        }),
      addItem: (item, quantity = 1) =>
        set((state) => {
          const exists = state.items.find((i) => i.listingId === item.listingId);
          if (exists) {
            return {
              items: state.items.map((i) =>
                i.listingId === item.listingId
                  ? {
                      ...i,
                      price: item.price,
                      stock: item.stock,
                      minOrderQty: item.minOrderQty ?? i.minOrderQty ?? 1,
                      bulkTiers: item.bulkTiers ?? i.bulkTiers ?? [],
                      quantity: clampQty(i.quantity + quantity, item.stock),
                    }
                  : i
              ),
            };
          }
          return {
            items: [
              ...state.items,
              {
                ...item,
                minOrderQty: item.minOrderQty ?? 1,
                bulkTiers: item.bulkTiers ?? [],
                quantity: clampQty(quantity, item.stock),
              },
            ],
          };
        }),
      increase: (listingId) =>
        set((state) => ({
          items: state.items.map((i) =>
            i.listingId === listingId ? { ...i, quantity: clampQty(i.quantity + 1, i.stock) } : i
          ),
        })),
      decrease: (listingId) =>
        set((state) => ({
          items: state.items
            .map((i) => (i.listingId === listingId ? { ...i, quantity: i.quantity - 1 } : i))
            .filter((i) => i.quantity > 0),
        })),
      setQuantity: (listingId, quantity) =>
        set((state) => ({
          items: state.items.map((i) =>
            i.listingId === listingId
              ? { ...i, quantity: clampQty(Number.isFinite(quantity) ? quantity : 1, i.stock) }
              : i
          ),
        })),
      removeItem: (listingId) =>
        set((state) => ({ items: state.items.filter((i) => i.listingId !== listingId) })),
      clear: () => set({ items: [] }),
    }),
    {
      name: "agricycle-cart",
      version: 3,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ ownerId: state.ownerId, items: state.items }),
      migrate: (persisted) => {
        const s = persisted as { ownerId?: string | null; items?: Partial<CartItem>[] } | undefined;
        return {
          ownerId: s?.ownerId ?? null,
          items: (s?.items ?? []).map((i) => ({
            stock: 9999,
            minOrderQty: 1,
            bulkTiers: [],
            ...i,
          })) as CartItem[],
        };
      },
    }
  )
);

export const cartItemUnitPrice = (item: Pick<CartItem, "price" | "bulkTiers" | "quantity">) =>
  effectiveUnitPrice(item.price, item.bulkTiers, item.quantity);

export const cartTotal = (items: CartItem[]) =>
  items.reduce((sum, i) => sum + cartItemUnitPrice(i) * i.quantity, 0);

export const cartCount = (items: CartItem[]) => items.reduce((n, i) => n + i.quantity, 0);

/** Tránh lệch hydration giữa server và client khi đọc giỏ hàng từ localStorage */
export function useCartHydrated() {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    const unsub = useCartStore.persist.onFinishHydration(() => setHydrated(true));
    setHydrated(useCartStore.persist.hasHydrated());
    return unsub;
  }, []);
  return hydrated;
}
