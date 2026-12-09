"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { useCartStore, useCartHydrated, cartTotal, formatVND } from "@/lib/cart-store";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function CheckoutPage() {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const hydrated = useCartHydrated();
  const items = useCartStore((s) => s.items);
  const clear = useCartStore((s) => s.clear);

  const [checking, setChecking] = useState(true);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.auth.getUser();
      if (!data.user) {
        router.replace("/login");
        return;
      }
      const { data: profile } = await supabase
        .from("users")
        .select("full_name, phone")
        .eq("id", data.user.id)
        .maybeSingle();
      if (profile?.full_name) setFullName(profile.full_name);
      if (profile?.phone) setPhone(profile.phone);
      setChecking(false);
    })();
  }, [supabase, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    // Chỉ gửi id + số lượng; giá, người bán, tổng tiền do DB tính trong place_order.
    const { data, error: err } = await supabase.rpc("place_order", {
      p_items: items.map((i) => ({ listing_id: i.listingId, quantity: i.quantity })),
      p_address: { full_name: fullName, phone, address },
      p_payment_method: "cod",
      p_delivery_method: "ship",
      p_note: note || null,
    });
    if (err) {
      setError("Đặt hàng thất bại: " + err.message);
      setSubmitting(false);
      return;
    }
    clear();
    router.push(`/profile/orders?new=${data}`);
  };

  if (!hydrated || checking) return <div className="container mx-auto p-6">Đang tải...</div>;

  if (items.length === 0) {
    return (
      <div className="container mx-auto max-w-2xl p-6 text-center">
        <p className="mb-4 text-muted-foreground">Giỏ hàng trống.</p>
        <Link href="/browse" className={buttonVariants()}>
          Đi mua sắm
        </Link>
      </div>
    );
  }

  return (
    <div className="container mx-auto grid max-w-4xl gap-6 p-6 md:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Thông tin giao hàng</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1">
              <Label htmlFor="fullName">Họ và tên</Label>
              <Input id="fullName" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
            </div>
            <div className="space-y-1">
              <Label htmlFor="phone">Số điện thoại</Label>
              <Input id="phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0901234567" required />
            </div>
            <div className="space-y-1">
              <Label htmlFor="address">Địa chỉ giao hàng</Label>
              <Input id="address" value={address} onChange={(e) => setAddress(e.target.value)} required />
            </div>
            <div className="space-y-1">
              <Label htmlFor="note">Ghi chú (tùy chọn)</Label>
              <Input id="note" value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? "Đang đặt hàng..." : "Đặt hàng (COD)"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Đơn hàng của bạn</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {items.map((i) => (
            <div key={i.listingId} className="flex justify-between gap-2 text-sm">
              <span>
                {i.title} × {i.quantity}
              </span>
              <span className="font-medium">{formatVND(i.price * i.quantity)}</span>
            </div>
          ))}
          <div className="flex justify-between border-t pt-3 text-lg font-bold">
            <span>Tạm tính</span>
            <span className="text-green-700">{formatVND(cartTotal(items))}</span>
          </div>
          <p className="text-xs text-muted-foreground">Giá và phí vận chuyển cuối cùng do máy chủ tính khi đặt hàng.</p>
        </CardContent>
      </Card>
    </div>
  );
}
