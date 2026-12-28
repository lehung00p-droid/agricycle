import {i18n} from "@/lib/i18n/server";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MapPin, Star, Tag, ChevronRight } from "lucide-react";
import { normalizeBulkTiers } from "@/lib/pricing";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getListing, getListingCoords, getProfilesByIds, getRatingSummary, getReviews, publicImageUrl } from "@/lib/queries";
import { locateListing } from "@/lib/geo";
import { ListingLocationMap } from "@/components/map/listing-location";
import { FavoriteSupplierButton, ListingB2BButtons } from "@/components/domain/supplier-actions";
import type { SupplierTrustScore } from "@/modules/organizations/types";
import Link from "next/link";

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

  const supabase = await createClient();
  const [coords, session, farmers, farmerRating, listingRating, reviews, trustRes] = await Promise.all([
    getListingCoords([listing.id]),
    getSession(),
    getProfilesByIds([listing.farmer_id]),
    getRatingSummary({ farmerId: listing.farmer_id }),
    getRatingSummary({ listingId: listing.id }),
    getReviews(listing.id),
    supabase.rpc("get_supplier_trust_score", {
      p_farmer_id: listing.organization_id ? null : listing.farmer_id,
      p_org_id: listing.organization_id ?? null,
    }),
  ]);
  const trust = (trustRes.data ?? null) as SupplierTrustScore | null;
  let isFavorited = false;
  if (session && session.user.id !== listing.farmer_id) {
    const col = listing.organization_id ? "organization_id" : "farmer_id";
    const val = listing.organization_id ?? listing.farmer_id;
    const { data: fav } = await supabase
      .from("favorite_suppliers")
      .select("id")
      .eq("buyer_id", session.user.id)
      .eq(col, val)
      .maybeSingle();
    isFavorited = Boolean(fav);
  }

  const farmer = farmers.get(listing.farmer_id);
  const location = locateListing(coords?.get(listing.id));
  const paths = listing.listing_images.map((i) => i.path);
  const images = (paths.length ? paths : listing.image_url ? [listing.image_url] : [])
    .map((p) => publicImageUrl(p))
    .filter((x): x is string => Boolean(x));
  const isOwner = session?.user.id === listing.farmer_id;
  const unavailable = listing.status !== "active";
  const unitText = label(String(listing.unit ?? ""));
  const bulkTiers = normalizeBulkTiers(listing.bulk_tiers).filter((tier) => tier.unit_price < listing.price);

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
      <nav aria-label={tr("Đường dẫn")} className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground lg:col-span-2">
        <Link href="/browse" className="hover:text-primary hover:underline">{tr("Chợ phụ phẩm")}</Link>
        {listing.categories?.name && (
          <>
            <ChevronRight className="size-3.5 shrink-0" aria-hidden />
            <Link href={listing.category_id ? `/browse?category=${listing.category_id}` : "/browse"} className="hover:text-primary hover:underline">
              {listing.categories.name}
            </Link>
          </>
        )}
        <ChevronRight className="size-3.5 shrink-0" aria-hidden />
        <span className="truncate font-medium text-foreground">{listing.title}</span>
      </nav>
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
          <p className="text-3xl font-bold text-primary tabular-nums">
            {formatVND(listing.price)} <span className="text-base font-normal text-muted-foreground">/ {unitText}</span>
          </p>
          {listing.region && (
            <p className="flex items-center gap-1 text-sm text-muted-foreground">
              <MapPin className="size-4" aria-hidden /> {listing.region}
            </p>
          )}
        </div>

        <div className="b2b-spec-grid" aria-label={tr("Thông số chính")}>
          <div className="b2b-spec-tile">
            <span>{tr("Giá niêm yết")}</span>
            <strong>{formatVND(listing.price)} / {unitText}</strong>
          </div>
          <div className="b2b-spec-tile">
            <span>{tr("Tồn kho")}</span>
            <strong>{listing.stock > 0 ? `${listing.stock} ${unitText}` : tr("Hết hàng")}</strong>
          </div>
          <div className="b2b-spec-tile">
            <span>{tr("Số lượng tối thiểu (MOQ)")}</span>
            <strong>{listing.min_order_qty ?? 1} {unitText}</strong>
          </div>
          <div className="b2b-spec-tile">
            <span>{tr("Độ ẩm tự khai (%)")}</span>
            <strong>{listing.moisture_pct != null ? `${listing.moisture_pct}%` : tr("Chưa khai báo")}</strong>
          </div>
        </div>

        {bulkTiers.length > 0 && (
          <div className="bulk-tier-grid space-y-1">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-primary">
              <Tag className="size-4" aria-hidden />
              {tr("Giá sỉ theo số lượng")}
            </p>
            {bulkTiers.map((tier) => {
              const pct = listing.price > 0 ? Math.round(((listing.price - tier.unit_price) / listing.price) * 100) : 0;
              return (
                <div key={tier.min_qty} className="bulk-tier-row tabular-nums">
                  <span>{tr("Từ số lượng")} <strong>{tier.min_qty} {unitText}</strong></span>
                  <div className="flex items-center gap-2">
                    <strong className="text-primary">{formatVND(tier.unit_price)} / {unitText}</strong>
                    {pct > 0 && <span className="bulk-tier-save">-{pct}%</span>}
                  </div>
                </div>
              );
            })}
          </div>
        )}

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
            minOrderQty={listing.min_order_qty ?? 1}
            bulkTiers={listing.bulk_tiers ?? []}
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
            <CardTitle className="text-base">{tr("Thông số B2B")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">{tr("Số lượng tối thiểu (MOQ)")}</span>
              <span className="font-medium">{listing.min_order_qty ?? 1} {label(String(listing.unit ?? ""))}</span>
            </div>
            {listing.moisture_pct != null && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">{tr("Độ ẩm")}</span>
                <span className="font-medium">{listing.moisture_pct}%</span>
              </div>
            )}
            {listing.packaging_type && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">{tr("Quy cách đóng gói")}</span>
                <span className="font-medium">{listing.packaging_type}</span>
              </div>
            )}
            {listing.harvest_window && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">{tr("Mùa thu hoạch")}</span>
                <span className="font-medium">{listing.harvest_window}</span>
              </div>
            )}
            {Array.isArray(listing.bulk_tiers) && listing.bulk_tiers.length > 0 && (
              <div className="space-y-1 border-t pt-2">
                <p className="font-medium">{tr("Bảng giá sỉ theo bậc")}</p>
                {listing.bulk_tiers.map((tier, idx) => (
                  <div key={idx} className="flex justify-between text-xs">
                    <span>{tr("Từ số lượng")}: {tier.min_qty} {label(String(listing.unit ?? ""))}</span>
                    <span className="font-semibold text-primary">{formatVND(tier.unit_price)} / {label(String(listing.unit ?? ""))}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{tr("Người bán")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p className="font-medium">
              {listing.organizations ? (
                <Link href={`/organizations/${listing.organizations.slug}`} className="text-primary hover:underline">
                  {listing.organizations.name}
                </Link>
              ) : (
                farmer?.full_name ?? tr("Nông dân")
              )}
              {listing.organizations?.verification_status === "verified" && (
                <span className="ml-2"><Badge>{tr("Đã xác minh")}</Badge></span>
              )}
            </p>
            {farmerRating.count > 0 ? (
              <p className="flex items-center gap-1 text-muted-foreground">
                <Star className="size-4 fill-amber-400 text-amber-400" aria-hidden />
                {farmerRating.avg.toFixed(1)} {tr("trung bình (")}{farmerRating.count} {tr("đánh giá)")}
              </p>
            ) : (
              <p className="text-muted-foreground">{tr("Chưa có đánh giá")}</p>
            )}
            {trust && (
              <p className="text-xs text-muted-foreground">
                {tr("Điểm tin cậy minh bạch")}:{" "}
                {trust.sufficient_data && trust.score !== null ? (
                  <strong className="text-primary">{trust.score}/100 ({trust.completed_orders} {tr("Đơn hoàn thành")})</strong>
                ) : (
                  <span>{tr("Chưa đủ dữ liệu")} ({trust.completed_orders}/3)</span>
                )}
              </p>
            )}
            <p className="text-xs text-muted-foreground">{tr("Đăng ngày")} {formatDate(listing.created_at)}</p>
            {session && !isOwner && (
              <div className="space-y-2 pt-1">
                <FavoriteSupplierButton
                  farmerId={listing.organization_id ? undefined : listing.farmer_id}
                  organizationId={listing.organization_id ?? undefined}
                  initialFavorited={isFavorited}
                />
                <ListingB2BButtons
                  listingId={listing.id}
                  sellerId={listing.farmer_id}
                  defaultPrice={listing.price}
                  defaultQty={Math.max(1, listing.min_order_qty ?? 1)}
                />
              </div>
            )}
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
