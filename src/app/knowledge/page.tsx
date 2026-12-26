import Link from "next/link";
import { BookOpen, ArrowRight } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { i18n } from "@/lib/i18n/server";
import { StateBadge } from "@/components/ui/data";
import { EmptyState } from "@/components/ui/form";

export async function generateMetadata() {
  const { t } = await i18n();
  return { title: t("Trung tâm tri thức tuần hoàn") };
}

export default async function KnowledgePage() {
  const [{ t, locale }, supabase] = await Promise.all([i18n(), createClient()]);
  const { data } = await supabase
    .from("knowledge_articles")
    .select("slug, category_slug, title_vi, title_en, summary_vi, summary_en, reuse_pathways, source_citation")
    .eq("published", true)
    .order("created_at", { ascending: true });
  const articles = data ?? [];

  return (
    <div className="space-y-6">
      <div className="split-row">
        <div>
          <p className="eyebrow">{t("Hệ sinh thái mở")}</p>
          <h1>{t("Trung tâm tri thức tuần hoàn")}</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            {t("Hướng dẫn bảo quản, chuẩn hóa chất lượng và các mô hình tái sử dụng phụ phẩm nông nghiệp có trích dẫn nguồn tham khảo.")}
          </p>
        </div>
        <Link href="/developers" className="ac-btn quiet">
          {t("Tài liệu Open API v1")}
        </Link>
      </div>

      {articles.length === 0 ? (
        <EmptyState title={t("Chưa có bài viết tri thức.")} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {articles.map((a) => (
            <Link key={String(a.slug)} href={`/knowledge/${a.slug}`} className="surface flex flex-col gap-3 transition hover:border-primary">
              <div className="flex items-start justify-between gap-2">
                <BookOpen className="size-5 shrink-0 text-primary" aria-hidden />
                {a.category_slug && <StateBadge tone="neutral">{String(a.category_slug)}</StateBadge>}
              </div>
              <h2 className="text-lg font-semibold leading-snug">
                {locale === "en" ? String(a.title_en) : String(a.title_vi)}
              </h2>
              <p className="text-sm text-muted-foreground">
                {locale === "en" ? String(a.summary_en) : String(a.summary_vi)}
              </p>
              <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2 text-xs text-primary">
                <span>{String(a.source_citation)}</span>
                <span className="inline-flex items-center gap-1 font-semibold">
                  {t("Đọc tiếp")}
                  <ArrowRight className="size-3.5" aria-hidden />
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
