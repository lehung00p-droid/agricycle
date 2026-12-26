import {i18n} from "@/lib/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { CategoryForm, type CategoryRow } from "../admin-controls";

export async function generateMetadata(){
  const {t:tr}=await i18n();
return { title: tr("Danh mục") };}

export default async function AdminCategories() {
  const {t:tr}=await i18n();

  const supabase = await createClient();
  const { data } = await supabase
    .from("categories")
    .select("id, name, slug, description, co2e_factor_kg_per_kg, weight_per_unit_kg, is_active")
    .order("sort_order");
  const rows = (data ?? []) as unknown as CategoryRow[];
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{tr("Danh mục & hệ số CO₂e")}</h1>
      <p className="text-sm text-muted-foreground">{tr("Đổi hệ số chỉ ảnh hưởng đơn hoàn thành từ thời điểm đó; đơn cũ giữ nguyên số đã ghi.")}</p>
      {rows.map((c) => <CategoryForm key={c.id} category={c} />)}
      <h2 className="pt-2 font-semibold">{tr("Thêm danh mục mới")}</h2>
      <CategoryForm />
    </div>
  );
}
