"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { addressSchema, passwordSchema, profileSchema, firstError } from "@/lib/validation";
import { assertPasswordNotBreached } from "@/lib/password-breach";
import { friendlyDbError, type ActionResult } from "@/lib/action-result";

const UUID = /^[0-9a-f-]{36}$/i;

async function me() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return { supabase, user: data.user };
}

export async function updateProfile(input: { fullName: string; phone: string; hideOnLeaderboard: boolean }): Promise<ActionResult> {
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const { supabase, user } = await me();
  if (!user) return { ok: false, error: "Vui lòng đăng nhập." };
  const { error } = await supabase
    .from("users")
    .update({ full_name: parsed.data.fullName, phone: parsed.data.phone, hide_on_leaderboard: parsed.data.hideOnLeaderboard })
    .eq("id", user.id);
  if (error) return { ok: false, error: friendlyDbError(error.message) };
  revalidatePath("/profile");
  return { ok: true };
}

export async function changePassword(password: string): Promise<ActionResult> {
  const parsed = passwordSchema.safeParse(password);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Mật khẩu không hợp lệ" };
  const { supabase, user } = await me();
  if (!user) return { ok: false, error: "Vui lòng đăng nhập." };
  const breach = await assertPasswordNotBreached(parsed.data);
  if (!breach.ok) return { ok: false, error: breach.error };
  const { error } = await supabase.auth.updateUser({ password: parsed.data });
  if (error) return { ok: false, error: "Không đổi được mật khẩu. Hãy đăng nhập lại rồi thử lần nữa." };
  return { ok: true };
}

export async function saveAddress(input: unknown, id?: string): Promise<ActionResult> {
  const parsed = addressSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  if (id && !UUID.test(id)) return { ok: false, error: "Địa chỉ không hợp lệ." };
  const { supabase, user } = await me();
  if (!user) return { ok: false, error: "Vui lòng đăng nhập." };
  const d = parsed.data;
  if (d.isDefault) {
    await supabase.from("addresses").update({ is_default: false }).eq("user_id", user.id).eq("is_default", true);
  }
  const row = { full_name: d.fullName, phone: d.phone, address_line: d.addressLine, province: d.province || null, is_default: d.isDefault };
  const { error } = id
    ? await supabase.from("addresses").update(row).eq("id", id).eq("user_id", user.id)
    : await supabase.from("addresses").insert({ ...row, user_id: user.id });
  if (error) return { ok: false, error: friendlyDbError(error.message) };
  revalidatePath("/profile");
  return { ok: true };
}

export async function deleteAddress(id: string): Promise<ActionResult> {
  if (!UUID.test(id)) return { ok: false, error: "Địa chỉ không hợp lệ." };
  const { supabase, user } = await me();
  if (!user) return { ok: false, error: "Vui lòng đăng nhập." };
  const { error } = await supabase.from("addresses").delete().eq("id", id).eq("user_id", user.id);
  if (error) return { ok: false, error: friendlyDbError(error.message) };
  revalidatePath("/profile");
  return { ok: true };
}

export async function deleteMyAccount(): Promise<ActionResult> {
  const { supabase, user } = await me();
  if (!user) return { ok: false, error: "Vui lòng đăng nhập." };
  const { error } = await supabase.rpc("anonymize_my_account");
  if (error) return { ok: false, error: friendlyDbError(error.message) };
  await supabase.auth.signOut();
  return { ok: true };
}
