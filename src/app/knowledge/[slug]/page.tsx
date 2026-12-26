import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { i18n } from "@/lib/i18n/server";
import { StateBadge } from "@/components/ui/data";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return { title: `Knowledge · ${slug}` };
}

export default async function KnowledgeArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [{ t, locale }, supabase] = await Promise.all([i18n(), createClient()]);
  const { data } = await supabase
    .from("knowledge_articles")
    .select("slug, category_slug, title_vi, title_en, summary_vi, summary_en, body_vi, body_en, reuse_pathways, source_citation")
    .eq("slug", slug)
    .eq("published", true)
    .maybeSingle();
  if (!data) notFound();

  const pathways = (data.reuse_pathways as string[] | null) ?? [];

  return (
    <article className="prose space-y-4">
      <Link href="/knowledge" className="text-sm font-medium text-primary no-underline hover:underline">
        ← {t("Trung tâm tri thức tuần hoàn")}
      </Link>
      {data.category_slug && <StateBadge tone="neutral">{String(data.category_slug)}</StateBadge>}
      <h1>{locale === "en" ? String(data.title_en) : String(data.title_vi)}</h1>
      <p className="text-base text-muted-foreground">
        {locale === "en" ? String(data.summary_en) : String(data.summary_vi)}
      </p>
      <p className="whitespace-pre-wrap">{locale === "en" ? String(data.body_en) : String(data.body_vi)}</p>
      {pathways.length > 0 && (
        <section className="space-y-2 border-t pt-4">
          <h2 className="border-0 pt-0 text-base font-semibold">{t("Hướng tái sử dụng")}</h2>
          <div className="flex flex-wrap gap-2">
            {pathways.map((p) => <StateBadge key={p} tone="success">{p}</StateBadge>)}
          </div>
        </section>
      )}
      <p className="border-t pt-4 text-xs text-muted-foreground">
        <strong>{t("Nguồn tham khảo")}:</strong> {String(data.source_citation)}
      </p>
    </article>
  );
}
