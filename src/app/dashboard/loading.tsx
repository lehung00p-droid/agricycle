import { i18n } from "@/lib/i18n/server";
import { Skeleton } from "@/components/ui/form";

export default async function DashboardLoading() {
  const { t } = await i18n();
  return (
    <div className="mx-auto max-w-4xl space-y-6" role="status" aria-busy="true" aria-label={t("Đang tải")}>
      <div className="space-y-2">
        <Skeleton className="h-8 w-60 max-w-full" />
        <Skeleton className="h-4 w-48" />
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-2xl" />
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-20 rounded-2xl" />
        ))}
      </div>
    </div>
  );
}
