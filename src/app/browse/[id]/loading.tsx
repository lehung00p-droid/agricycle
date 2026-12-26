import {i18n} from "@/lib/i18n/server";
import { Skeleton } from "@/components/ui/form";

export default async function Loading() {
  const {t:tr}=await i18n();

  return (
    <div className="grid gap-6 md:grid-cols-2" role="status" aria-busy="true" aria-label={tr("Đang tải sản phẩm")}>
      <Skeleton className="aspect-[4/3] w-full rounded-xl" />
      <div className="space-y-4">
        <Skeleton className="h-8 w-3/4" />
        <Skeleton className="h-9 w-1/2" />
        <Skeleton className="h-5 w-1/3" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
    </div>
  );
}
