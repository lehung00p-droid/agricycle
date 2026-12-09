import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { useEffect, useState } from "react";
import { formatVND } from "@/lib/format";

export { formatVND };

export interface CartItem {
  listingId: string;
  farmerId: string;
  title: string;
  /** Giá hiển thị tại thời điểm thêm; giá thật luôn do DB tính khi đặt hàng. */
  price: number;
  unit: string | null;
  imageUrl: string | null;
  quantity: number;
  /** Tồn kho tại thời điểm thêm, để giới hạn số lượng ở UI. */
  stock: number;
}

interface CartState {
  items: CartItem[];
  addItem: (item: Omit<CartItem, "quantity">, quantity?: number) => void;
  increase: (listingId: string) => void;
  decrease: (listingId: string) => void;
  setQuantity: (listingId: string, quantity: number) => void;
  removeItem: (listingId: string) => void;
  clear: () => void;
}

const clampQty = (q: number, stock: number) => Math.max(1, Math.min(Math.floor(q), Math.max(1, stock)));

export const useCartStore = create<CartState>()(
  persist(
    (set) => ({
      items: [],
      addItem: (item, quantity = 1) =>
        set((state) => {
          const exists = state.items.find((i) => i.listingId === item.listingId);
          if (exists) {
            return {
              items: state.items.map((i) =>
                i.listingId === item.listingId
                  ? { ...i, price: item.price, stock: item.stock, quantity: clampQty(i.quantity + quantity, item.stock) }
                  : i
              ),
            };
          }
          return { items: [...state.items, { ...item, quantity: clampQty(quantity, item.stock) }] };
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
            i.listingId === listingId ? { ...i, quantity: clampQty(Number.isFinite(quantity) ? quantity : 1, i.stock) } : i
          ),
        })),
      removeItem: (listingId) =>
        set((state) => ({ items: state.items.filter((i) => i.listingId !== listingId) })),
      clear: () => set({ items: [] }),
    }),
    {
      name: "agricycle-cart",
      version: 2,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ items: state.items }),
      migrate: (persisted) => {
        const s = persisted as { items?: Partial<CartItem>[] } | undefined;
        return {
          items: (s?.items ?? []).map((i) => ({ stock: 9999, ...i })) as CartItem[],
        };
      },
    }
  )
);

export const cartTotal = (items: CartItem[]) =>
  items.reduce((sum, i) => sum + i.price * i.quantity, 0);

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
