import { i18n } from "@/lib/i18n/server";
import { Skeleton } from "@/components/ui/form";

export default async function AiLoading() {
  const { t } = await i18n();
  return (
    <div className="space-y-6" role="status" aria-busy="true" aria-label={t("Đang tải")}>
      <Skeleton className="h-10 w-64 max-w-full" />
      <Skeleton className="h-14 w-full rounded-2xl" />
      <Skeleton className="h-44 w-full rounded-2xl" />
      <Skeleton className="h-64 w-full rounded-2xl" />
    </div>
  );
}
