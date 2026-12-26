"use client";
import {useI18n} from "@/lib/i18n/client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { placeOrder, validateCart, type CartCheck } from "./actions";
import { useCartStore, useCartHydrated, cartTotal } from "@/lib/cart-store";
import { checkoutSchema, firstError } from "@/lib/validation";

import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, Select, Textarea } from "@/components/ui/form";

export interface SavedAddress {
  id: string;
  full_name: string;
  phone: string;
  address_line: string;
  province: string | null;
  is_default: boolean;
}

export function CheckoutForm({
  defaultName,
  defaultPhone,
  addresses,
  flatFee,
  freeOver,
  onlineMethod,
}: {
  defaultName: string;
  defaultPhone: string;
  addresses: SavedAddress[];
  flatFee: number;
  freeOver: number;
  onlineMethod: "mock" | "payos" | "vnpay" | null;
}) {
  const {t:tr,formatVND,label}=useI18n();

  const router = useRouter();
  const hydrated = useCartHydrated();
  const items = useCartStore((s) => s.items);
  const clear = useCartStore((s) => s.clear);
  const removeItem = useCartStore((s) => s.removeItem);
  const setQuantity = useCartStore((s) => s.setQuantity);

  const defaultAddr = addresses.find((a) => a.is_default) ?? addresses[0];
  const [addrId, setAddrId] = useState<string>(defaultAddr?.id ?? "new");
  const [fullName, setFullName] = useState(defaultAddr?.full_name ?? defaultName);
  const [phone, setPhone] = useState(defaultAddr?.phone ?? defaultPhone);
  const [address, setAddress] = useState(defaultAddr ? [defaultAddr.address_line, defaultAddr.province].filter(Boolean).join(", ") : "");
  const [note, setNote] = useState("");
  const [delivery, setDelivery] = useState<"ship" | "pickup">("ship");
  const [payment, setPayment] = useState<"cod" | "mock" | "payos" | "vnpay">("cod");
  const [checks, setChecks] = useState<Map<string, CartCheck>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  // Xác thực lại giá/tồn kho khi vào checkout
  const ids = useMemo(() => items.map((i) => i.listingId).join(","), [items]);
  useEffect(() => {
    if (!hydrated || !ids) return;
    validateCart(ids.split(",")).then((res) => setChecks(new Map(res.map((r) => [r.id, r]))));
  }, [hydrated, ids]);

  const rows = items.map((i) => {
    const c = checks.get(i.listingId);
    const price = c?.available ? c.price : i.price;
    const stock = c ? c.stock : i.stock;
    return { ...i, price, stock, unavailable: c ? !c.available : false, over: c ? i.quantity > c.stock : false, changed: c?.available && c.price !== i.price };
  });
  const subtotal = rows.reduce((s, r) => s + r.price * r.quantity, 0);
  const fee = delivery === "pickup" ? 0 : freeOver > 0 && subtotal >= freeOver ? 0 : flatFee;
  const blocked = rows.some((r) => r.unavailable || r.over);

  function pickAddress(id: string) {
    setAddrId(id);
    const a = addresses.find((x) => x.id === id);
    if (a) {
      setFullName(a.full_name);
      setPhone(a.phone);
      setAddress([a.address_line, a.province].filter(Boolean).join(", "));
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const payload = {
      fullName,
      phone,
      address,
      note,
      deliveryMethod: delivery,
      paymentMethod: payment,
      items: items.map((i) => ({ listingId: i.listingId, quantity: i.quantity })),
    };
    const parsed = checkoutSchema.safeParse(payload);
    if (!parsed.success) {
      setError(firstError(parsed.error));
      return;
    }
    start(async () => {
      const res = await placeOrder(payload);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      clear();
      const url = res.data?.redirectUrl;
      if (url) window.location.assign(url);
      else router.push(`/profile/orders/${res.data?.orderId}?placed=1`);
    });
  }

  if (!hydrated) return <div className="p-6">{tr("Đang tải...")}</div>;

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-2xl p-6 text-center">
        <p className="mb-4 text-muted-foreground">{tr("Giỏ hàng trống.")}</p>
        <Link href="/browse" className={buttonVariants()}>{tr("Đi mua sắm")}</Link>
      </div>
    );
  }

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Card>
        <CardHeader><CardTitle>{tr("Thông tin nhận hàng")}</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={submit} className="space-y-4" noValidate>
            <fieldset className="flex gap-4 text-sm">
              <legend className="mb-1 font-medium">{tr("Hình thức nhận")}</legend>
              <label className="flex items-center gap-2"><input type="radio" name="delivery" checked={delivery === "ship"} onChange={() => setDelivery("ship")} /> {tr("Giao tận nơi")}</label>
              <label className="flex items-center gap-2"><input type="radio" name="delivery" checked={delivery === "pickup"} onChange={() => setDelivery("pickup")} /> {tr("Nhận tại chỗ")}</label>
            </fieldset>

            {addresses.length > 0 && (
              <div className="space-y-1">
                <Label htmlFor="addr">{tr("Địa chỉ đã lưu")}</Label>
                <Select id="addr" value={addrId} onChange={(e) => pickAddress(e.target.value)}>
                  {addresses.map((a) => (
                    <option key={a.id} value={a.id}>{a.full_name} – {a.address_line}</option>
                  ))}
                  <option value="new">{tr("Nhập địa chỉ khác…")}</option>
                </Select>
              </div>
            )}
            <div className="space-y-1">
              <Label htmlFor="fullName">{tr("Họ và tên")}</Label>
              <Input id="fullName" value={fullName} onChange={(e) => setFullName(e.target.value)} required autoComplete="name" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="phone">{tr("Số điện thoại")}</Label>
              <Input id="phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0901234567" required autoComplete="tel" />
            </div>
            {delivery === "ship" && (
              <div className="space-y-1">
                <Label htmlFor="address">{tr("Địa chỉ giao hàng")}</Label>
                <Input id="address" value={address} onChange={(e) => setAddress(e.target.value)} required autoComplete="street-address" />
                <p className="text-xs text-muted-foreground">{tr("Lưu sẵn nhiều địa chỉ trong")} <Link href="/profile" className="underline">{tr("Hồ sơ")}</Link>.</p>
              </div>
            )}
            <div className="space-y-1">
              <Label htmlFor="note">{tr("Ghi chú (tùy chọn)")}</Label>
              <Textarea id="note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} className="min-h-16" />
            </div>

            <fieldset className="space-y-2 text-sm">
              <legend className="mb-1 font-medium">{tr("Thanh toán")}</legend>
              <label className="flex items-center gap-2"><input type="radio" name="pay" checked={payment === "cod"} onChange={() => setPayment("cod")} /> {tr("Thanh toán khi nhận hàng (COD)")}</label>
              {onlineMethod && (
                <label className="flex items-center gap-2">
                  <input type="radio" name="pay" checked={payment === onlineMethod} onChange={() => setPayment(onlineMethod)} />
                  {tr("Thanh toán online")} {onlineMethod === "mock" ? tr("(thử nghiệm)") : `(${onlineMethod.toUpperCase()})`}
                </label>
              )}
            </fieldset>

            {error && <Alert kind="error">{error}</Alert>}
            <Button type="submit" size="lg" className="w-full" disabled={pending || blocked}>
              {pending ? tr("Đang đặt hàng...") : tr("Đặt hàng")}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{tr("Đơn hàng của bạn")}</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {rows.map((r) => (
            <div key={r.listingId} className="space-y-1 border-b pb-2 text-sm">
              <div className="flex justify-between gap-2">
                <span>{r.title}</span>
                <span className="font-medium">{formatVND(r.price * r.quantity)}</span>
              </div>
              <div className="flex items-center gap-2 text-muted-foreground">
                <Input
                  type="number"
                  min={1}
                  max={Math.max(1, r.stock)}
                  value={r.quantity}
                  onChange={(e) => setQuantity(r.listingId, Number(e.target.value))}
                  className="h-7 w-20"
                  aria-label={`${tr("Số lượng")} ${r.title}`}
                />
                <span>{label(String(r.unit ?? ""))}</span>
                <button type="button" className="ml-auto text-xs underline" onClick={() => removeItem(r.listingId)}>{tr("Xóa")}</button>
              </div>
              {r.unavailable && <p className="text-xs text-destructive">{tr("Sản phẩm này không còn bán hoặc đã hết hàng. Hãy xóa khỏi giỏ.")}</p>}
              {r.over && !r.unavailable && <p className="text-xs text-destructive">{tr("Chỉ còn")} {r.stock} {label(String(r.unit ?? ""))}{tr(". Hãy giảm số lượng.")}</p>}
              {r.changed && <p className="text-xs text-amber-700">{tr("Giá đã được cập nhật.")}</p>}
            </div>
          ))}
          <div className="flex justify-between text-sm"><span>{tr("Tạm tính")}</span><span>{formatVND(subtotal)}</span></div>
          <div className="flex justify-between text-sm"><span>{tr("Phí vận chuyển")}</span><span>{fee === 0 ? tr("Miễn phí") : formatVND(fee)}</span></div>
          <div className="flex justify-between border-t pt-3 text-lg font-bold">
            <span>{tr("Tổng cộng")}</span>
            <span className="text-primary">{formatVND(subtotal + fee)}</span>
          </div>
          <p className="text-xs text-muted-foreground">{tr("Giá và phí vận chuyển cuối cùng do máy chủ tính lại khi đặt hàng.")}</p>
          {cartTotal(items) !== subtotal && <Alert kind="info">{tr("Một số giá đã thay đổi so với lúc bạn thêm vào giỏ.")}</Alert>}
        </CardContent>
      </Card>
    </div>
  );
}
