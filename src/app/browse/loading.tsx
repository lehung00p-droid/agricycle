import {i18n} from "@/lib/i18n/server";
import { Skeleton } from "@/components/ui/form";
import { ListingGridSkeleton } from "@/components/listing-card";

export default async function Loading() {
  const {t:tr}=await i18n();

  return (
    <div className="space-y-6" role="status" aria-busy="true" aria-label={tr("Đang tải danh sách")}>
      <div className="space-y-2">
        <Skeleton className="h-8 w-64 max-w-full" />
        <Skeleton className="h-4 w-40" />
      </div>
      <Skeleton className="h-40 w-full rounded-xl sm:h-24" />
      <ListingGridSkeleton />
    </div>
  );
}
