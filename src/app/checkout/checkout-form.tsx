"use client";
import { useI18n } from "@/lib/i18n/client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { placeOrder, quoteCheckout, type CartCheck, type CheckoutQuote } from "./actions";
import { useCartStore, useCartHydrated, cartItemUnitPrice, cartTotal } from "@/lib/cart-store";
import { checkoutSchema, firstError, MAX_ORDER_QTY } from "@/lib/validation";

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

function makeIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `ord-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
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
  const { t: tr, formatVND, label } = useI18n();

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
  const [address, setAddress] = useState(
    defaultAddr ? [defaultAddr.address_line, defaultAddr.province].filter(Boolean).join(", ") : ""
  );
  const [note, setNote] = useState("");
  const [delivery, setDelivery] = useState<"ship" | "pickup">("ship");
  const [payment, setPayment] = useState<"cod" | "mock" | "payos" | "vnpay">("cod");
  const [quote, setQuote] = useState<CheckoutQuote | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  // Keep one idempotency key per distinct checkout intent so network retries never create duplicate orders
  const intentRef = useRef<{ sig: string; key: string } | null>(null);

  const itemsSig = useMemo(
    () => items.map((i) => `${i.listingId}:${i.quantity}`).sort().join(","),
    [items]
  );

  useEffect(() => {
    if (!hydrated || !itemsSig) return;
    let active = true;
    quoteCheckout(
      items.map((i) => ({ listingId: i.listingId, quantity: i.quantity })),
      delivery
    )
      .then((res) => {
        if (active) setQuote(res);
      })
      .catch(() => {
        // Keep local effective-price fallback while displaying server-authoritative note
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, itemsSig, delivery]);

  const checkMap = useMemo(
    () => new Map<string, CartCheck>((quote?.checks ?? []).map((r) => [r.id, r])),
    [quote]
  );

  const rows = items.map((i) => {
    const c = checkMap.get(i.listingId);
    const basePrice = c?.available ? c.price : i.price;
    const effectivePrice = c?.available ? c.effectivePrice : cartItemUnitPrice(i);
    const stock = c ? c.stock : i.stock;
    const minOrderQty = c ? c.minOrderQty : Math.max(1, i.minOrderQty ?? 1);
    const unavailable = c ? !c.available : false;
    const over = c ? c.overStock : i.quantity > stock;
    const belowMoq = c ? c.belowMoq : !unavailable && i.quantity < minOrderQty;
    return {
      ...i,
      basePrice,
      effectivePrice,
      lineTotal: c?.available ? c.lineTotal : effectivePrice * i.quantity,
      stock,
      minOrderQty,
      unavailable,
      over,
      belowMoq,
      discounted: effectivePrice < basePrice,
      changed: Boolean(c?.available && c.price !== i.price),
    };
  });

  const subtotal = quote ? quote.subtotal : rows.reduce((s, r) => s + r.lineTotal, 0);
  const fee = quote
    ? quote.shippingFee
    : delivery === "pickup"
      ? 0
      : freeOver > 0 && subtotal >= freeOver
        ? 0
        : flatFee;
  const total = quote ? quote.total : subtotal + fee;
  const blocked = rows.some((r) => r.unavailable || r.over || r.belowMoq);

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
    const canonicalSig = JSON.stringify({
      fullName: fullName.trim(),
      phone: phone.trim(),
      address: delivery === "pickup" ? "Nhận tại chỗ" : address.trim(),
      note: note.trim(),
      delivery,
      payment,
      items: itemsSig,
    });
    if (!intentRef.current || intentRef.current.sig !== canonicalSig) {
      intentRef.current = { sig: canonicalSig, key: makeIdempotencyKey() };
    }
    const payload = {
      fullName,
      phone,
      address,
      note,
      deliveryMethod: delivery,
      paymentMethod: payment,
      idempotencyKey: intentRef.current.key,
      expectedTotal: total,
      items: items.map((i) => ({ listingId: i.listingId, quantity: i.quantity })),
    };
    const parsed = checkoutSchema.safeParse(payload);
    if (!parsed.success) {
      setError(firstError(parsed.error));
      return;
    }
    start(async () => {
      try {
        const res = await placeOrder(payload);
        if (!res.ok) {
          intentRef.current = null;
          setError(res.error);
          quoteCheckout(
            items.map((i) => ({ listingId: i.listingId, quantity: i.quantity })),
            delivery
          )
            .then((fresh) => setQuote(fresh))
            .catch(() => {});
          return;
        }
        intentRef.current = null;
        clear();
        const url = res.data?.redirectUrl;
        if (url) window.location.assign(url);
        else router.push(`/profile/orders/${res.data?.orderId}?placed=1`);
      } catch {
        // Keep intentRef intact so retrying reuses the exact same idempotencyKey
        setError(tr("Không nhận được phản hồi mạng. Bấm Đặt hàng lại sẽ dùng cùng mã yêu cầu để không tạo trùng đơn."));
      }
    });
  }

  if (!hydrated) return <div className="p-6">{tr("Đang tải...")}</div>;

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-2xl p-6 text-center">
        <p className="mb-4 text-muted-foreground">{tr("Giỏ hàng trống.")}</p>
        <Link href="/browse" className={buttonVariants()}>
          {tr("Đi mua sắm")}
        </Link>
      </div>
    );
  }

  const shipRemaining = freeOver > 0 ? Math.max(0, freeOver - subtotal) : 0;
  const shipPct = freeOver > 0 ? Math.min(100, Math.round((subtotal / freeOver) * 100)) : 0;
  const sellerGroups = rows.reduce((map, r) => {
    const key = r.farmerId || "unknown";
    const cur = map.get(key) ?? { count: 0, subtotal: 0 };
    cur.count += 1;
    cur.subtotal += r.lineTotal;
    map.set(key, cur);
    return map;
  }, new Map<string, { count: number; subtotal: number }>());

  function refreshQuote() {
    quoteCheckout(
      items.map((i) => ({ listingId: i.listingId, quantity: i.quantity })),
      delivery
    )
      .then((fresh) => {
        setQuote(fresh);
        setError(null);
      })
      .catch(() => {});
  }

  return (
    <div className="space-y-4">
      <div className="step-bar" aria-label={tr("Các bước đặt hàng")}>
        <Link href="/cart" className="step-item hover:text-primary">
          <span className="step-num">1</span>
          {tr("Giỏ hàng")}
        </Link>
        <span className="step-sep" aria-hidden>→</span>
        <span className="step-item active">
          <span className="step-num">2</span>
          {tr("Xác nhận đặt hàng")}
        </span>
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{tr("Thông tin nhận hàng")}</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={submit} className="space-y-4" noValidate>
              <fieldset className="grid gap-2 text-sm sm:grid-cols-2">
                <legend className="mb-1 font-medium">{tr("Hình thức nhận")}</legend>
                <label className="choice-card">
                  <input type="radio" name="delivery" checked={delivery === "ship"} onChange={() => setDelivery("ship")} />{" "}
                  {tr("Giao tận nơi")}
                </label>
                <label className="choice-card">
                  <input type="radio" name="delivery" checked={delivery === "pickup"} onChange={() => setDelivery("pickup")} />{" "}
                  {tr("Nhận tại chỗ")}
                </label>
              </fieldset>

            {addresses.length > 0 && (
              <div className="space-y-1">
                <Label htmlFor="addr">{tr("Địa chỉ đã lưu")}</Label>
                <Select id="addr" value={addrId} onChange={(e) => pickAddress(e.target.value)}>
                  {addresses.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.full_name} – {a.address_line}
                    </option>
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
                <p className="text-xs text-muted-foreground">
                  {tr("Lưu sẵn nhiều địa chỉ trong")}{" "}
                  <Link href="/profile" className="underline">
                    {tr("Hồ sơ")}
                  </Link>
                  .
                </p>
              </div>
            )}
            <div className="space-y-1">
              <Label htmlFor="note">{tr("Ghi chú (tùy chọn)")}</Label>
              <Textarea id="note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} className="min-h-16" />
            </div>

            <fieldset className="space-y-2 text-sm">
              <legend className="mb-1 font-medium">{tr("Thanh toán")}</legend>
              <label className="choice-card">
                <input type="radio" name="pay" checked={payment === "cod"} onChange={() => setPayment("cod")} />{" "}
                {tr("Thanh toán khi nhận hàng (COD)")}
              </label>
              {onlineMethod && (
                <label className="choice-card">
                  <input type="radio" name="pay" checked={payment === onlineMethod} onChange={() => setPayment(onlineMethod)} />
                  {tr("Thanh toán online")} {onlineMethod === "mock" ? tr("(thử nghiệm)") : `(${onlineMethod.toUpperCase()})`}
                </label>
              )}
            </fieldset>

            {error && (
              <div className="space-y-2">
                <Alert kind="error">{error}</Alert>
                <Button type="button" variant="outline" size="sm" onClick={refreshQuote}>
                  {tr("Cập nhật giá & tồn kho mới nhất")}
                </Button>
              </div>
            )}
            <Button type="submit" size="lg" className="w-full" disabled={pending || blocked}>
              {pending ? tr("Đang đặt hàng...") : tr("Đặt hàng")}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{tr("Đơn hàng của bạn")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {rows.map((r) => (
            <div key={r.listingId} className="space-y-1 border-b pb-2 text-sm">
              <div className="flex justify-between gap-2">
                <span>{r.title}</span>
                <span className="font-medium tabular-nums">{formatVND(r.lineTotal)}</span>
              </div>
              <p className="text-xs text-muted-foreground tabular-nums">
                {formatVND(r.effectivePrice)} / {label(String(r.unit ?? ""))}
                {r.discounted && (
                  <span className="ml-2 font-medium text-green-700">
                    ({tr("Giá sỉ áp dụng")} ·{" "}
                    <span className="line-through text-muted-foreground">{formatVND(r.basePrice)}</span>)
                  </span>
                )}
              </p>
              <div className="flex items-center gap-2 text-muted-foreground">
                <Input
                  type="number"
                  min={1}
                  max={Math.max(1, Math.min(r.stock, MAX_ORDER_QTY))}
                  value={r.quantity}
                  onChange={(e) => setQuantity(r.listingId, Number(e.target.value))}
                  className="min-h-10 w-24"
                  aria-label={`${tr("Số lượng")} ${r.title}`}
                />
                <span>{label(String(r.unit ?? ""))}</span>
                <button type="button" className="ml-auto text-xs underline" onClick={() => removeItem(r.listingId)}>
                  {tr("Xóa")}
                </button>
              </div>
              {r.unavailable && (
                <p className="text-xs text-destructive">{tr("Sản phẩm này không còn bán hoặc đã hết hàng. Hãy xóa khỏi giỏ.")}</p>
              )}
              {r.over && !r.unavailable && (
                <p className="text-xs text-destructive">
                  {tr("Chỉ còn")} {r.stock} {label(String(r.unit ?? ""))}
                  {tr(". Hãy giảm số lượng.")}
                </p>
              )}
              {r.belowMoq && !r.unavailable && (
                <p className="text-xs text-destructive">
                  {tr("Cần đặt tối thiểu")} {r.minOrderQty} {label(String(r.unit ?? ""))} ({tr("còn thiếu")} {r.minOrderQty - r.quantity}).
                </p>
              )}
              {r.changed && <p className="text-xs text-amber-700">{tr("Giá đã được cập nhật.")}</p>}
            </div>
          ))}
          {delivery === "ship" && freeOver > 0 && (
            <div className="space-y-1.5 rounded-xl border bg-muted/40 p-3 text-xs">
              <p className="font-medium tabular-nums">
                {shipRemaining === 0
                  ? tr("Bạn được miễn phí vận chuyển")
                  : `${tr("Mua thêm")} ${formatVND(shipRemaining)} ${tr("để miễn phí vận chuyển")}`}
              </p>
              <div className="progress-track" aria-hidden>
                <div className="progress-fill" style={{ width: `${shipPct}%` }} />
              </div>
            </div>
          )}
          {sellerGroups.size > 1 && (
            <div className="space-y-1 rounded-xl border bg-muted/40 p-3 text-xs">
              <p className="font-medium">
                {tr("Đơn tách theo")} {sellerGroups.size} {tr("nhà cung cấp")}
              </p>
              {[...sellerGroups.entries()].map(([fid, g], idx) => (
                <div key={fid} className="flex justify-between tabular-nums text-muted-foreground">
                  <span>{tr("Nhà cung cấp")} #{idx + 1} ({g.count} {tr("mục")})</span>
                  <span>{formatVND(g.subtotal)}</span>
                </div>
              ))}
            </div>
          )}
          <div className="flex justify-between text-sm">
            <span>{tr("Tạm tính")}</span>
            <span className="tabular-nums">{formatVND(subtotal)}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span>{tr("Phí vận chuyển")}</span>
            <span className="tabular-nums">{fee === 0 ? tr("Miễn phí") : formatVND(fee)}</span>
          </div>
          <div className="flex justify-between border-t pt-3 text-lg font-bold">
            <span>{tr("Tổng cộng")}</span>
            <span className="text-primary tabular-nums">{formatVND(total)}</span>
          </div>
          <p className="text-xs text-muted-foreground">{tr("Giá và phí vận chuyển cuối cùng do máy chủ tính lại khi đặt hàng.")}</p>
          {cartTotal(items) !== subtotal && <Alert kind="info">{tr("Một số giá đã thay đổi so với lúc bạn thêm vào giỏ.")}</Alert>}
        </CardContent>
      </Card>
      </div>
    </div>
  );
}
