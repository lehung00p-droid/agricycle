import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { getCategories } from "@/lib/queries";
import { ListingForm } from "@/components/listing-form";

export const metadata: Metadata = { title: "Đăng bán phụ phẩm" };

export default async function CreateListingPage() {
  const session = await requireSession(["farmer", "admin"], "/farmer/create");
  const categories = await getCategories();
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Đăng bán phụ phẩm</h1>
      <ListingForm userId={session.user.id} categories={categories} />
    </div>
  );
}
