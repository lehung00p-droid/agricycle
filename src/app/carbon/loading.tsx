import { i18n } from "@/lib/i18n/server";
import { Skeleton } from "@/components/ui/form";

export default async function CarbonLoading() {
  const { t } = await i18n();
  return (
    <div className="space-y-6" role="status" aria-busy="true" aria-label={t("Đang tải")}>
      <Skeleton className="h-10 w-72 max-w-full" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-72 w-full rounded-2xl" />
      <Skeleton className="h-48 w-full rounded-2xl" />
    </div>
  );
}
