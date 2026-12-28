import {i18n} from "@/lib/i18n/server";

import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/auth";
import { getCategories, getListing, publicImageUrl } from "@/lib/queries";
import { ListingForm } from "@/components/listing-form";

export async function generateMetadata(){
  const {t:tr}=await i18n();
return { title: tr("Sửa tin đăng") };}

export default async function EditListingPage({ params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const {t:tr}=await i18n();

  const params = await paramsPromise;
  const session = await requireSession(["farmer", "admin"], `/farmer/listings/${params.id}/edit`);
  const [listing, categories] = await Promise.all([getListing(params.id), getCategories()]);
  if (!listing || listing.farmer_id !== session.user.id) notFound();

  const {data:pickup,error} = await (await createClient()).from("pickup_locations")
    .select("lat,lng,share_area").eq("listing_id",listing.id).maybeSingle();
  if (error) return <p role="alert">{tr("Không tải được vị trí. Vui lòng thử lại trước khi sửa tin.")}</p>;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{tr("Sửa tin đăng")}</h1>
      <ListingForm
        userId={listing.farmer_id}
        categories={categories}
        initial={{
          id: listing.id,
          updatedAt: listing.updated_at,
          title: listing.title,
          description: listing.description ?? "",
          categoryId: listing.category_id,
          price: Number(listing.price),
          unit: listing.unit,
          stock: listing.stock,
          lat: pickup?.lat ?? "", lng: pickup?.lng ?? "", shareArea: pickup?.share_area ?? false,
          region: listing.region ?? "",
          minOrderQty: listing.min_order_qty ?? 1,
          moisturePct: listing.moisture_pct ?? "",
          packagingType: listing.packaging_type ?? "",
          harvestWindow: listing.harvest_window ?? "",
          bulkTiers: listing.bulk_tiers ?? [],
          status: listing.status === "hidden" ? "hidden" : "active",
          images: listing.listing_images.map((i) => ({ path: i.path, url: publicImageUrl(i.path) ?? "" })),
        }}
      />
    </div>
  );
}
