import { i18n } from "@/lib/i18n/server";
import { Skeleton } from "@/components/ui/form";

export default async function EconomicsLoading() {
  const { t } = await i18n();
  return (
    <div className="space-y-6" role="status" aria-busy="true" aria-label={t("Đang tải")}>
      <Skeleton className="h-10 w-72 max-w-full" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-72 rounded-2xl" />
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    </div>
  );
}
