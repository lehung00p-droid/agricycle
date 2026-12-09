"use client";
export const dynamic = 'force-dynamic';

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { formatVND } from "@/lib/cart-store";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface OrderItem {
  id: string;
  title: string;
  price: number;
  unit: string | null;
  quantity: number;
}
interface Order {
  id: string;
  status: string;
  total_amount: number;
  address: string;
  phone: string;
  created_at: string;
  order_items: OrderItem[];
}

const STATUS: Record<string, { label: string; cls: string }> = {
  pending: { label: "Chờ xác nhận", cls: "bg-yellow-100 text-yellow-800" },
  confirmed: { label: "Đã xác nhận", cls: "bg-blue-100 text-blue-800" },
  shipping: { label: "Đang giao", cls: "bg-purple-100 text-purple-800" },
  completed: { label: "Hoàn thành", cls: "bg-green-100 text-green-800" },
  cancelled: { label: "Đã hủy", cls: "bg-red-100 text-red-800" },
};

export default function BuyerOrdersPage() {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const { data: auth } = await supabase.auth.getUser();
        if (!auth.user) {
          router.replace("/login");
          return;
        }
        const { data, error: err } = await supabase
          .from("orders")
          .select("id, status, total_amount, address, phone, created_at, order_items(id, title, price, unit, quantity)")
          .eq("buyer_id", auth.user.id)
          .order("created_at", { ascending: false });
        if (err) throw err;
        setOrders((data ?? []) as unknown as Order[]);
      } catch (e: unknown) {
        setError(e instanceof Error ? e.message : "Không tải được đơn hàng");
      } finally {
        setLoading(false);
      }
    })();
  }, [supabase, router]);

  if (loading) return <div className="container mx-auto p-6">Đang tải...</div>;

  return (
    <div className="container mx-auto max-w-3xl space-y-4 p-6">
      <h1 className="text-2xl font-bold">Đơn hàng của tôi</h1>
      {error && <p className="text-red-600">{error}</p>}
      {!error && orders.length === 0 && (
        <p className="text-muted-foreground">Bạn chưa có đơn hàng nào.</p>
      )}

      {orders.map((o) => {
        const st = STATUS[o.status] ?? { label: o.status, cls: "bg-gray-100 text-gray-800" };
        return (
          <Card key={o.id}>
            <CardHeader>
              <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
                <span>
                  Đơn #{o.id.slice(0, 8).toUpperCase()}
                  <span className="ml-2 text-sm font-normal text-muted-foreground">
                    {new Date(o.created_at).toLocaleString("vi-VN")}
                  </span>
                </span>
                <span className={`rounded-full px-3 py-1 text-xs font-medium ${st.cls}`}>{st.label}</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {o.order_items.map((it) => (
                <div key={it.id} className="flex justify-between gap-2">
                  <span>
                    {it.title} × {it.quantity}
                    {it.unit ? ` ${it.unit}` : ""}
                  </span>
                  <span>{formatVND(it.price * it.quantity)}</span>
                </div>
              ))}
              <div className="border-t pt-2 text-muted-foreground">
                Giao đến: {o.address} · {o.phone}
              </div>
              <div className="flex justify-between text-base font-bold">
                <span>Tổng cộng</span>
                <span className="text-green-700">{formatVND(o.total_amount)}</span>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}