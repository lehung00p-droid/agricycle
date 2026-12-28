import Link from "next/link";
import { getCategories } from "@/lib/queries";
import { getSession } from "@/lib/auth";
import { i18n } from "@/lib/i18n/server";
import { SourcingClient } from "./sourcing-client";

export async function generateMetadata() {
  const { t } = await i18n();
  return { title: t("Ghép nối cung cầu & Gom hàng") };
}

export default async function SourcingPage() {
  const [{ t }, categories, session] = await Promise.all([i18n(), getCategories(), getSession()]);

  return (
    <div className="space-y-6">
      <div className="split-row">
        <div>
          <p className="eyebrow">{t("Thu mua thông minh")}</p>
          <h1>{t("Ghép nối cung cầu & Gom hàng")}</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            {t("Tìm nguồn phụ phẩm phù hợp, tự động đề xuất phương án gom hàng từ nhiều nông hộ và so sánh tổng chi phí thu mua (TCO).")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/seasons" className="ac-btn quiet">
            {t("Bản đồ mùa vụ")}
          </Link>
          <Link href="/demands" className="ac-btn quiet">
            {t("Bảng nhu cầu thu mua")}
          </Link>
        </div>
      </div>

      <SourcingClient
        categories={categories.map((c) => ({ id: c.id, name: c.name }))}
        loggedIn={Boolean(session)}
      />
    </div>
  );
}
