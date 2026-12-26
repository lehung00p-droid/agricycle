import {i18n} from "@/lib/i18n/server";
import { hasServiceRole } from "@/lib/supabase/admin";

import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { enabledOnlineMethod } from "@/lib/payments";
import { CheckoutForm, type SavedAddress } from "./checkout-form";

export async function generateMetadata(){
  const {t:tr}=await i18n();
return { title: tr("Thanh toán") };}

export default async function CheckoutPage() {
  const session = await requireSession(undefined, "/checkout");
  const supabase = await createClient();
  const [{ data: addrs }, { data: settings }] = await Promise.all([
    supabase
      .from("addresses")
      .select("id, full_name, phone, address_line, province, is_default")
      .order("is_default", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase.from("settings").select("key, value").in("key", ["shipping.flat_fee", "shipping.free_over"]),
  ]);
  const s = new Map((settings ?? []).map((r) => [r.key as string, Number(r.value)]));

  return (
    <CheckoutForm
      defaultName={session.profile.full_name ?? ""}
      defaultPhone={session.profile.phone ?? ""}
      addresses={(addrs ?? []) as SavedAddress[]}
      flatFee={s.get("shipping.flat_fee") ?? 0}
      freeOver={s.get("shipping.free_over") ?? 0}
      onlineMethod={hasServiceRole() ? enabledOnlineMethod() : null}
    />
  );
}
