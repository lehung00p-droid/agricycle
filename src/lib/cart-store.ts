import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { useEffect, useState } from "react";

export interface CartItem {
  listingId: string;
  farmerId: string;
  title: string;
  price: number;
  unit: string | null;
  imageUrl: string | null;
  quantity: number;
}

interface CartState {
  items: CartItem[];
  addItem: (item: Omit<CartItem, "quantity">, quantity?: number) => void;
  increase: (listingId: string) => void;
  decrease: (listingId: string) => void;
  removeItem: (listingId: string) => void;
  clear: () => void;
}

export const useCartStore = create<CartState>()(
  persist(
    (set) => ({
      items: [],
      addItem: (item, quantity = 1) =>
        set((state) => {
          const qty = Math.max(1, Math.floor(quantity));
          const exists = state.items.find((i) => i.listingId === item.listingId);
          if (exists) {
            return {
              items: state.items.map((i) =>
                i.listingId === item.listingId ? { ...i, quantity: i.quantity + qty } : i
              ),
            };
          }
          return { items: [...state.items, { ...item, quantity: qty }] };
        }),
      increase: (listingId) =>
        set((state) => ({
          items: state.items.map((i) =>
            i.listingId === listingId ? { ...i, quantity: i.quantity + 1 } : i
          ),
        })),
      decrease: (listingId) =>
        set((state) => ({
          items: state.items
            .map((i) => (i.listingId === listingId ? { ...i, quantity: i.quantity - 1 } : i))
            .filter((i) => i.quantity > 0),
        })),
      removeItem: (listingId) =>
        set((state) => ({ items: state.items.filter((i) => i.listingId !== listingId) })),
      clear: () => set({ items: [] }),
    }),
    {
      name: "agricycle-cart",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ items: state.items }),
    }
  )
);

export const cartTotal = (items: CartItem[]) =>
  items.reduce((sum, i) => sum + i.price * i.quantity, 0);

export const formatVND = (n: number) =>
  new Intl.NumberFormat("vi-VN").format(n) + " đ";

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