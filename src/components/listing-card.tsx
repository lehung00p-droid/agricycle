import {i18n} from "@/lib/i18n/server";
import Link from "next/link";
import Image from "next/image";
import { MapPin, Wheat, ShieldCheck, Tag } from "lucide-react";

import { publicImageUrl } from "@/lib/queries";
import { normalizeBulkTiers } from "@/lib/pricing";
import type { ListingCard as Listing } from "@/lib/types";
import { Badge, Skeleton } from "@/components/ui/form";

export async function ListingCardView({ item, priority = false }: { item: Listing; priority?: boolean }) {
  const {t:tr,formatVND,label}=await i18n();

  const src = publicImageUrl(item.image_url, "listings");
  const tiers = normalizeBulkTiers(item.bulk_tiers).filter((tier) => tier.unit_price < item.price);
  const lowestTier = tiers.length > 0
    ? tiers.reduce((best, cur) => (cur.unit_price < best.unit_price ? cur : best), tiers[0])
    : null;
  const weightPerUnit = item.categories?.weight_per_unit_kg?.[item.unit];
  const moq = Math.max(1, item.min_order_qty ?? 1);
  const unitText = label(String(item.unit ?? ""));

  return (
    <Link
      href={`/browse/${item.id}`}
      className="product group flex h-full flex-col overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10 transition duration-200 hover:-translate-y-1 hover:shadow-lg hover:ring-primary/40 focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:hover:translate-y-0"
    >
      <div className="relative aspect-[3/2] overflow-hidden bg-muted">
        {src ? (
          <Image
            src={src}
            alt={item.title}
            fill
            sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
            className="object-cover transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
            priority={priority}
          />
        ) : (
          <div className="flex h-full items-center justify-center text-4xl text-muted-foreground" aria-hidden><Wheat size={44}/></div>
        )}
        {item.stock <= 0 ? (
          <span className="absolute left-2 top-2 rounded-md bg-black/75 px-2 py-0.5 text-xs font-semibold text-white">{tr("Hết hàng")}</span>
        ) : item.stock <= 5 ? (
          <span className="absolute left-2 top-2 rounded-md bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">{tr("Sắp hết")}</span>
        ) : null}
        {item.organizations?.verification_status === "verified" && (
          <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-semibold text-green-800">
            <ShieldCheck className="size-3" aria-hidden />
            {tr("Đã xác minh")}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <h3 className="line-clamp-2 text-sm font-medium leading-snug transition-colors group-hover:text-primary sm:text-base">
          {item.title}
        </h3>
        <div className="space-y-1">
          <p className="text-base font-bold text-primary tabular-nums sm:text-lg">
            {formatVND(item.price)} <span className="text-xs font-normal text-muted-foreground sm:text-sm">/ {unitText}</span>
          </p>
          {weightPerUnit && weightPerUnit > 0 && item.unit !== "kg" && (
            <p className="text-xs text-muted-foreground tabular-nums">
              ≈ {formatVND(Math.round(item.price / weightPerUnit))} / kg
            </p>
          )}
          {lowestTier && (
            <p className="inline-flex max-w-full items-center gap-1 rounded-md bg-green-50 px-2 py-0.5 text-[11.5px] font-semibold text-green-800 tabular-nums">
              <Tag className="size-3 shrink-0" aria-hidden />
              <span className="truncate">
                {tr("Giá sỉ từ")} {formatVND(lowestTier.unit_price)} (≥ {lowestTier.min_qty})
              </span>
            </p>
          )}
        </div>
        <div className="mt-auto flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-1 text-xs text-muted-foreground">
          {item.categories?.name && <Badge>{item.categories.name}</Badge>}
          <span className="tabular-nums">
            {item.stock > 0
              ? item.stock <= 5
                ? `${tr("Sắp hết")}: ${tr("còn")} ${item.stock} ${unitText}`
                : `${tr("Còn")} ${item.stock} ${unitText}`
              : tr("Hết hàng")}
          </span>
          <span className="tabular-nums">MOQ {moq}</span>
          {item.moisture_pct != null && <span className="tabular-nums">{tr("Độ ẩm")} {item.moisture_pct}%</span>}
          {item.region && (
            <span className="inline-flex items-center gap-1">
              <MapPin className="size-3 shrink-0" aria-hidden />
              {item.region}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}

/** Khung chờ cùng kích thước với thẻ sản phẩm (tránh giật bố cục khi tải xong). */
export function ListingCardSkeleton() {
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10" aria-hidden>
      <Skeleton className="aspect-[3/2] w-full rounded-none" />
      <div className="space-y-2 p-4">
        <Skeleton className="h-4 w-11/12" />
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-6 w-1/2" />
        <Skeleton className="h-5 w-1/3" />
      </div>
    </div>
  );
}

export function ListingGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
      {Array.from({ length: count }).map((_, i) => (
        <ListingCardSkeleton key={i} />
      ))}
    </div>
  );
}
