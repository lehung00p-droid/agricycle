"use client";
export const dynamic = 'force-dynamic';

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { useCartStore, formatVND } from "@/lib/cart-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface Listing {
  id: string;
  farmer_id: string;
  title: string;
  description: string | null;
  price: number;
  unit: string | null;
  image_url: string | null;
}

export default function ListingDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const addItem = useCartStore((s) => s.addItem);

  const [listing, setListing] = useState<Listing | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data, error: listingErr } = await supabase
          .from("listings")
          .select("id, farmer_id, title, description, price, unit, image_url")
          .eq("id", params.id)
          .single();
        if (listingErr) throw listingErr;

        const { data: authData } = await supabase.auth.getUser();
        let userRole: string | null = null;
        if (authData.user) {
          const { data: profile } = await supabase
            .from("users")
            .select("role")
            .eq("id", authData.user.id)
            .maybeSingle();
          userRole = profile?.role ?? null;
        }
        if (cancelled) return;
        setListing(data as Listing);
        setUserId(authData.user?.id ?? null);
        setRole(userRole);
      } catch (e: unknown) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Không tải được sản phẩm");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [params.id, supabase]);

  // Farmer (kể cả chủ sở hữu) không được mua hàng -> ẩn nút
  const isFarmer = role === "farmer" || (!!userId && userId === listing?.farmer_id);

  const pushToCart = () => {
    if (!listing) return false;
    const qty = Math.max(1, Math.floor(Number(quantity) || 1));
    addItem(
      {
        listingId: listing.id,
        farmerId: listing.farmer_id,
        title: listing.title,
        price: Number(listing.price),
        unit: listing.unit,
        imageUrl: listing.image_url,
        stock: 9999,
      },
      qty
    );
    return true;
  };

  const handleAddToCart = () => {
    try {
      if (pushToCart()) setMessage("Đã thêm vào giỏ hàng.");
    } catch {
      setError("Không thể thêm vào giỏ hàng, vui lòng thử lại.");
    }
  };

  const handleBuyNow = () => {
    try {
      if (!userId) {
        router.push("/login");
        return;
      }
      if (pushToCart()) router.push("/checkout");
    } catch {
      setError("Không thể thực hiện, vui lòng thử lại.");
    }
  };

  if (loading) return <div className="container mx-auto p-6">Đang tải...</div>;
  if (!listing)
    return (
      <div className="container mx-auto p-6 text-red-600">{error ?? "Không tìm thấy sản phẩm"}</div>
    );

  return (
    <div className="container mx-auto max-w-4xl p-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">{listing.title}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-6 md:grid-cols-2">
          <div className="overflow-hidden rounded-lg bg-muted">
            {listing.image_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={listing.image_url} alt={listing.title} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-64 items-center justify-center text-muted-foreground">
                Chưa có ảnh
              </div>
            )}
          </div>

          <div className="space-y-4">
            <p className="text-3xl font-bold text-green-700">
              {formatVND(Number(listing.price))}
              {listing.unit && <span className="text-base font-normal text-muted-foreground"> / {listing.unit}</span>}
            </p>
            <p className="whitespace-pre-line text-muted-foreground">
              {listing.description || "Chưa có mô tả."}
            </p>

            {!isFarmer && (
              <div className="space-y-3">
                <div className="max-w-[140px] space-y-1">
                  <Label htmlFor="qty">Số lượng</Label>
                  <Input
                    id="qty"
                    type="number"
                    min={1}
                    value={quantity}
                    onChange={(e) => setQuantity(Math.max(1, Math.floor(Number(e.target.value) || 1)))}
                  />
                </div>
                <div className="flex flex-wrap gap-3">
                  <Button variant="outline" onClick={handleAddToCart}>
                    Thêm vào giỏ hàng
                  </Button>
                  <Button onClick={handleBuyNow}>Mua ngay</Button>
                </div>
              </div>
            )}

            {message && (
              <p className="text-sm text-green-700">
                {message}{" "}
                <Link href="/cart" className="underline">
                  Xem giỏ hàng
                </Link>
              </p>
            )}
            {error && <p className="text-sm text-red-600">{error}</p>}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}