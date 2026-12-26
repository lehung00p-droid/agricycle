import {i18n} from "@/lib/i18n/server";
import Link from "next/link";
import Image from "next/image";
import { MapPin,Wheat } from "lucide-react";

import { publicImageUrl } from "@/lib/queries";
import type { ListingCard as Listing } from "@/lib/types";
import { Badge, Skeleton } from "@/components/ui/form";

export async function ListingCardView({ item, priority = false }: { item: Listing; priority?: boolean }) {
  const {t:tr,formatVND,label}=await i18n();

  const src = publicImageUrl(item.image_url, "listings");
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
          <div className="flex h-full items-center justify-center text-4xl" aria-hidden><Wheat size={44}/></div>
        )}
        {item.stock <= 0 && (
          <span className="absolute left-2 top-2 rounded bg-black/70 px-2 py-0.5 text-xs font-medium text-white">{tr("Hết hàng")}</span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <h3 className="line-clamp-2 text-sm font-medium leading-snug transition-colors group-hover:text-primary sm:text-base">
          {item.title}
        </h3>
        <p className="text-base font-bold text-primary sm:text-lg">
          {formatVND(item.price)} <span className="text-xs font-normal text-muted-foreground sm:text-sm">/ {label(String(item.unit ?? ""))}</span>
        </p>
        {(() => {
          const w = item.categories?.weight_per_unit_kg?.[item.unit];
          if (w && w > 0 && item.unit !== "kg") {
            return (
              <p className="text-xs text-muted-foreground">
                ≈ {formatVND(Math.round(item.price / w))} / kg
              </p>
            );
          }
          return null;
        })()}
        <div className="mt-auto flex flex-wrap items-center gap-2 pt-1 text-xs text-muted-foreground">
          {item.categories?.name && <Badge>{item.categories.name}</Badge>}
          {item.organizations?.verification_status === "verified" && <Badge>{tr("Đã xác minh")}</Badge>}
          {(item.min_order_qty ?? 1) > 1 && <span>MOQ {item.min_order_qty}</span>}
          {item.moisture_pct != null && <span>{tr("Độ ẩm")} {item.moisture_pct}%</span>}
          {item.region && (
            <span className="inline-flex items-center gap-1">
              <MapPin className="size-3" aria-hidden />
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
      <Skeleton className="aspect-[4/3] w-full rounded-none" />
      <div className="space-y-2 p-3">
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
