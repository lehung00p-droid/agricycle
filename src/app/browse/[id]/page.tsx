import {i18n} from "@/lib/i18n/server";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MapPin, Star } from "lucide-react";
import { getSession } from "@/lib/auth";
import { getListing, getListingCoords, getProfilesByIds, getRatingSummary, getReviews, publicImageUrl } from "@/lib/queries";
import { locateListing } from "@/lib/geo";
import { ListingLocationMap } from "@/components/map/listing-location";

import { ImageGallery } from "@/components/image-gallery";
import { AddToCart } from "@/components/add-to-cart";
import { ReportButton } from "@/components/report-button";
import { Badge } from "@/components/ui/form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params: paramsPromise }: Props): Promise<Metadata> {
  const {t:tr,formatVND}=await i18n();

  const params = await paramsPromise;
  const l = await getListing(params.id);
  if (!l) return { title: tr("Không tìm thấy tin đăng") };
  const img = publicImageUrl(l.listing_images[0]?.path ?? l.image_url);
  const desc = (l.description || `${l.title} – ${formatVND(l.price)}/${l.unit}`).slice(0, 160);
  return {
    title: l.title,
    description: desc,
    openGraph: { title: l.title, description: desc, type: "website", images: img ? [{ url: img }] : undefined },
    twitter: { card: img ? "summary_large_image" : "summary", title: l.title, description: desc },
  };
}

export default async function ListingPage({ params: paramsPromise }: Props) {
  const {t:tr,formatVND,label,formatDate}=await i18n();

  const params = await paramsPromise;
  const listing = await getListing(params.id);
  if (!listing) notFound();

  const [coords, session, farmers, farmerRating, listingRating, reviews] = await Promise.all([
    getListingCoords([listing.id]),
    getSession(),
    getProfilesByIds([listing.farmer_id]),
    getRatingSummary({ farmerId: listing.farmer_id }),
    getRatingSummary({ listingId: listing.id }),
    getReviews(listing.id),
  ]);

  const farmer = farmers.get(listing.farmer_id);
  const location = locateListing(coords?.get(listing.id));
  const paths = listing.listing_images.map((i) => i.path);
  const images = (paths.length ? paths : listing.image_url ? [listing.image_url] : [])
    .map((p) => publicImageUrl(p))
    .filter((x): x is string => Boolean(x));
  const isOwner = session?.user.id === listing.farmer_id;
  const unavailable = listing.status !== "active";

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: listing.title,
    description: listing.description ?? undefined,
    image: images,
    offers: {
      "@type": "Offer",
      priceCurrency: "VND",
      price: listing.price,
      availability: listing.stock > 0 && !unavailable ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    },
    ...(listingRating.count > 0
      ? { aggregateRating: { "@type": "AggregateRating", ratingValue: listingRating.avg, reviewCount: listingRating.count } }
      : {}),
  };

  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <ImageGallery images={images} title={listing.title} />

      <div className="space-y-4">
        <div className="space-y-2">
          {listing.categories?.name && <Badge>{listing.categories.name}</Badge>}
          <h1 className="text-2xl font-bold">{listing.title}</h1>
          {listingRating.count > 0 && (
            <p className="flex items-center gap-1 text-sm text-muted-foreground">
              <Star className="size-4 fill-amber-400 text-amber-400" aria-hidden />
              {listingRating.avg.toFixed(1)} ({listingRating.count} {tr("đánh giá)")}
            </p>
          )}
          <p className="text-3xl font-bold text-primary">
            {formatVND(listing.price)} <span className="text-base font-normal text-muted-foreground">/ {label(String(listing.unit ?? ""))}</span>
          </p>
          {listing.region && (
            <p className="flex items-center gap-1 text-sm text-muted-foreground">
              <MapPin className="size-4" aria-hidden /> {listing.region}
            </p>
          )}
        </div>

        {unavailable ? (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{tr("Tin đăng này hiện không mở bán.")}</p>
        ) : (
          <AddToCart
            listingId={listing.id}
            farmerId={listing.farmer_id}
            title={listing.title}
            price={listing.price}
            unit={listing.unit}
            stock={listing.stock}
            imageUrl={images[0] ?? null}
            isOwner={isOwner}
            co2eFactor={listing.categories?.co2e_factor_kg_per_kg ?? null}
            unitWeights={listing.categories?.weight_per_unit_kg ?? null}
          />
        )}

        {listing.description && (
          <section aria-labelledby="desc">
            <h2 id="desc" className="mb-1 font-semibold">{tr("Mô tả")}</h2>
            <p className="whitespace-pre-line text-sm text-muted-foreground">{listing.description}</p>
          </section>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{tr("Người bán")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            <p className="font-medium">{farmer?.full_name ?? tr("Nông dân")}</p>
            {farmerRating.count > 0 ? (
              <p className="flex items-center gap-1 text-muted-foreground">
                <Star className="size-4 fill-amber-400 text-amber-400" aria-hidden />
                {farmerRating.avg.toFixed(1)} {tr("trung bình (")}{farmerRating.count} {tr("đánh giá)")}
              </p>
            ) : (
              <p className="text-muted-foreground">{tr("Chưa có đánh giá")}</p>
            )}
            <p className="text-xs text-muted-foreground">{tr("Đăng ngày")} {formatDate(listing.created_at)}</p>
          </CardContent>
        </Card>

        {session && !isOwner && <ReportButton listingId={listing.id} />}
      </div>

      <section className="lg:col-span-2" aria-labelledby="vi-tri">
        <h2 id="vi-tri" className="mb-3 text-lg font-semibold">{tr("Vị trí giao nhận")}</h2>
        {location ? <ListingLocationMap location={location} sellerName={farmer?.full_name ?? tr("Nông dân")} region={listing.region} />
          : <p>{coords === null ? tr("Không tải được vị trí. Vui lòng thử lại.") : tr("Người bán chưa chia sẻ vị trí trên bản đồ.")}</p>}
      </section>

      <section className="lg:col-span-2" aria-labelledby="reviews">
        <h2 id="reviews" className="mb-3 text-lg font-semibold">{tr("Đánh giá từ người mua")}</h2>
        {reviews.length === 0 ? (
          <p className="text-sm text-muted-foreground">{tr("Chưa có đánh giá nào.")}</p>
        ) : (
          <ul className="space-y-3">
            {reviews.map((r) => (
              <li key={r.id} className="rounded-lg border p-3 text-sm">
                <p className="flex items-center gap-2">
                  <span className="font-medium">{r.buyer}</span>
                  <span aria-label={`${r.rating} sao`} className="text-amber-500">{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)}</span>
                  <span className="text-xs text-muted-foreground">{formatDate(r.created_at)}</span>
                </p>
                {r.comment && <p className="mt-1 text-muted-foreground">{r.comment}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
