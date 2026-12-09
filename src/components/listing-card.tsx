import Link from "next/link";
import Image from "next/image";
import { MapPin } from "lucide-react";
import { formatVND } from "@/lib/format";
import { publicImageUrl } from "@/lib/queries";
import type { ListingCard as Listing } from "@/lib/types";
import { Badge } from "@/components/ui/form";

export function ListingCardView({ item, priority = false }: { item: Listing; priority?: boolean }) {
  const src = publicImageUrl(item.image_url, "listings");
  return (
    <Link
      href={`/browse/${item.id}`}
      className="group flex flex-col overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10 transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="relative aspect-[4/3] bg-muted">
        {src ? (
          <Image
            src={src}
            alt={item.title}
            fill
            sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
            className="object-cover transition-transform group-hover:scale-[1.02]"
            priority={priority}
          />
        ) : (
          <div className="flex h-full items-center justify-center text-4xl" aria-hidden>🌾</div>
        )}
        {item.stock <= 0 && (
          <span className="absolute left-2 top-2 rounded bg-black/70 px-2 py-0.5 text-xs font-medium text-white">Hết hàng</span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-3">
        <h3 className="line-clamp-2 font-medium leading-snug">{item.title}</h3>
        <p className="text-lg font-bold text-primary">
          {formatVND(item.price)} <span className="text-sm font-normal text-muted-foreground">/ {item.unit}</span>
        </p>
        <div className="mt-auto flex flex-wrap items-center gap-2 pt-1 text-xs text-muted-foreground">
          {item.categories?.name && <Badge>{item.categories.name}</Badge>}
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
