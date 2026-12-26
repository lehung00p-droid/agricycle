import {i18n} from "@/lib/i18n/server";
import { Skeleton } from "@/components/ui/form";

/** Khung chờ chung cho mọi trang chưa có loading.tsx riêng. */
export default async function Loading() {
  const {t:tr}=await i18n();

  return (
    <div className="space-y-6" role="status" aria-busy="true" aria-label={tr("Đang tải")}>
      <Skeleton className="h-8 w-56 max-w-full" />
      <Skeleton className="h-32 w-full rounded-xl" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
    </div>
  );
}
