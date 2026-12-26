import {i18n} from "@/lib/i18n/server";

import { requireSession } from "@/lib/auth";
import { getCategories } from "@/lib/queries";
import { ListingForm } from "@/components/listing-form";

export async function generateMetadata(){
  const {t:tr}=await i18n();
return { title: tr("Đăng bán phụ phẩm") };}

export default async function CreateListingPage() {
  const {t:tr}=await i18n();

  const session = await requireSession(["farmer", "admin"], "/farmer/create");
  const categories = await getCategories();
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{tr("Đăng bán phụ phẩm")}</h1>
      <ListingForm userId={session.user.id} categories={categories} />
    </div>
  );
}
