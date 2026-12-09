"use client";
export const dynamic = 'force-dynamic';

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { formatVND } from "@/lib/cart-store";
import { Button } from "@/components/ui/button";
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
  full_name: string;
  phone: string;
  address: string;
  note: string | null;
  created_at: string;
  order_items: OrderItem[]; // RLS chỉ trả item thuộc farmer hiện tại
}

const STATUS: Record<string, { label: string; cls: string }> = {
  pending: { label: "Chờ xác nhận", cls: "bg-yellow-100 text-yellow-800" },
  confirmed: { label: "Đã xác nhận", cls: "bg-blue-100 text-blue-800" },
  shipping: { label: "Đang giao", cls: "bg-purple-100 text-purple-800" },
  completed: { label: "Hoàn thành", cls: "bg-green-100 text-green-800" },
  cancelled: { label: "Đã hủy", cls: "bg-red-100 text-red-800" },
};

export default function FarmerOrdersPage() {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const { data: auth } = await supabase.auth.getUser();
        if (!auth.user) {
          router.replace("/login");
          return;
        }
        const { data: profile } = await supabase
          .from("users")
          .select("role")
          .eq("id", auth.user.id)
          .maybeSingle();
        if (profile?.role !== "farmer") {
          setError("Chỉ tài khoản người bán mới xem được trang này.");
          return;
        }
        const { data, error: err } = await supabase
          .from("orders")
          .select("id, status, full_name, phone, address, note, created_at, order_items(id, title, price, unit, quantity)")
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

  const confirmOrder = async (orderId: string) => {
    setBusyId(orderId);
    setError(null);
    try {
      const { data, error: err } = await supabase
        .from("orders")
        .update({ status: "confirmed" })
        .eq("id", orderId)
        .eq("status", "pending")
        .select("id");
      if (err) throw err;
      if (!data || data.length === 0) {
        throw new Error("Không thể xác nhận đơn (đơn đã được xử lý hoặc bạn không có quyền).");
      }
      setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status: "confirmed" } : o)));
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Cập nhật thất bại");
    } finally {
      setBusyId(null);
    }
  };

  if (loading) return <div className="container mx-auto p-6">Đang tải...</div>;

  return (
    <div className="container mx-auto max-w-3xl space-y-4 p-6">
      <h1 className="text-2xl font-bold">Đơn hàng cần xử lý</h1>
      {error && <p className="text-red-600">{error}</p>}
      {!error && orders.length === 0 && (
        <p className="text-muted-foreground">Chưa có đơn hàng nào.</p>
      )}

      {orders.map((o) => {
        const st = STATUS[o.status] ?? { label: o.status, cls: "bg-gray-100 text-gray-800" };
        const subtotal = o.order_items.reduce((s, i) => s + i.price * i.quantity, 0);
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
              <div className="rounded bg-muted p-3">
                <p className="font-medium">{o.full_name} · {o.phone}</p>
                <p>{o.address}</p>
                {o.note && <p className="italic text-muted-foreground">Ghi chú: {o.note}</p>}
              </div>

              {o.order_items.map((it) => (
                <div key={it.id} className="flex justify-between gap-2">
                  <span>
                    {it.title} × {it.quantity}
                    {it.unit ? ` ${it.unit}` : ""}
                  </span>
                  <span>{formatVND(it.price * it.quantity)}</span>
                </div>
              ))}

              <div className="flex items-center justify-between border-t pt-3">
                <span className="font-bold text-green-700">Doanh thu: {formatVND(subtotal)}</span>
                {o.status === "pending" && (
                  <Button size="sm" disabled={busyId === o.id} onClick={() => confirmOrder(o.id)}>
                    {busyId === o.id ? "Đang xử lý..." : "Xác nhận đơn"}
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}