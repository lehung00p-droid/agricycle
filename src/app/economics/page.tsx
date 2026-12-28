import Link from "next/link";
import { i18n } from "@/lib/i18n/server";
import { EconomicsClient } from "./economics-client";

export async function generateMetadata() {
  const { t } = await i18n();
  return { title: t("Phân tích hiệu quả kinh tế") };
}

export default async function EconomicsPage() {
  const { t } = await i18n();
  return (
    <div className="space-y-6">
      <div className="split-row">
        <div>
          <p className="eyebrow">{t("Giá trị kinh doanh")}</p>
          <h1>{t("Phân tích hiệu quả kinh tế")}</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            {t("Ước tính nhanh doanh thu, chi phí, lợi nhuận ròng cho nông dân và tổng chi phí thu mua so với phương án tham chiếu do doanh nghiệp nhập.")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/prices" className="ac-btn quiet">
            {t("Bảng giá phụ phẩm")}
          </Link>
          <Link href="/logistics" className="ac-btn quiet">
            {t("Bản đồ & Logistics")}
          </Link>
        </div>
      </div>

      <EconomicsClient />
    </div>
  );
}
