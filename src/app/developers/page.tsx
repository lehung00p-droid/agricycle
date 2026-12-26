import Link from "next/link";
import { Code2, ShieldCheck } from "lucide-react";
import { getSiteUrl } from "@/lib/env";
import { i18n } from "@/lib/i18n/server";
import { DataTable, StateBadge } from "@/components/ui/data";

export async function generateMetadata() {
  const { t } = await i18n();
  return { title: t("Tài liệu Open API v1") };
}

export default async function DevelopersPage() {
  const { t } = await i18n();
  const base = `${getSiteUrl()}/api/v1`;

  const endpoints = [
    ["GET", "/api/v1/categories", t("Danh mục phụ phẩm & hệ số CO₂e tham khảo")],
    ["GET", "/api/v1/listings?limit=20&region=", t("Tin đang bán công khai (không có tọa độ riêng tư)")],
    ["GET", "/api/v1/impact", t("Tổng hợp tác động tuần hoàn toàn nền tảng (1 chiều)")],
    ["GET", "/api/v1/passport/{batchCode}", t("Xác minh hộ chiếu nguyên liệu & chuỗi băm SHA-256")],
    ["GET", "/api/v1/openapi.json", t("Lược đồ OpenAPI 3.1.0 chuẩn")],
  ];

  return (
    <div className="space-y-6">
      <div className="split-row">
        <div>
          <p className="eyebrow">{t("Hệ sinh thái mở")}</p>
          <h1>{t("Tài liệu Open API v1")}</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            {t("Giao diện lập trình công khai chỉ đọc, giới hạn tần suất 60 yêu cầu/phút/IP và cam kết không lộ thông tin cá nhân (PII).")}
          </p>
        </div>
        <Link href="/api/v1/openapi.json" className="ac-btn quiet">
          <Code2 className="size-4" aria-hidden />
          OpenAPI 3.1 JSON
        </Link>
      </div>

      <div className="surface flex flex-wrap items-center gap-3 text-sm">
        <ShieldCheck className="size-5 text-primary" aria-hidden />
        <StateBadge tone="success">Read-only</StateBadge>
        <StateBadge tone="neutral">60 req / min / IP</StateBadge>
        <StateBadge tone="neutral">Zero PII</StateBadge>
        <StateBadge tone="warning">CORS *</StateBadge>
      </div>

      <DataTable caption="Open API v1" head={["Method", "Endpoint", t("Mô tả")]}>
        {endpoints.map(([method, ep, desc]) => (
          <tr key={ep}>
            <td><StateBadge tone="success">{method}</StateBadge></td>
            <td className="font-mono text-xs">{ep}</td>
            <td className="text-sm">{desc}</td>
          </tr>
        ))}
      </DataTable>

      <section className="surface space-y-3">
        <h2 className="text-lg font-semibold">{t("Ví dụ nhanh (cURL)")}</h2>
        <pre className="overflow-x-auto rounded-xl bg-muted p-4 text-xs">
{`curl -s "${base}/categories" | jq .
curl -s "${base}/listings?limit=10" | jq .
curl -s "${base}/impact" | jq .
curl -s "${base}/passport/AGC-20261226-DEMO01" | jq .`}
        </pre>
      </section>
    </div>
  );
}
