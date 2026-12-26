import {i18n} from "@/lib/i18n/server";
import { LEGAL_UPDATED_AT } from "@/lib/site";

export type LegalSection = { id: string; title: string; body: React.ReactNode };

/** Khung chung cho trang pháp lý: tiêu đề, ngày cập nhật, mục lục và các điều khoản. */
export async function LegalPage({
  title,
  intro,
  sections,
  note,
}: {
  title: string;
  intro: string;
  sections: LegalSection[];
  note?: React.ReactNode;
}) {
  const {t:tr}=await i18n();

  return (
    <article className="mx-auto max-w-3xl space-y-6 text-sm leading-relaxed">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
        <p className="text-muted-foreground">{tr("Cập nhật lần cuối:")} {LEGAL_UPDATED_AT}</p>
        <p>{intro}</p>
      </header>

      {note && <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-900">{note}</div>}

      <nav aria-label={tr("Mục lục")} className="rounded-xl border bg-card p-4">
        <p className="mb-2 font-semibold">{tr("Nội dung")}</p>
        <ol className="list-decimal space-y-1 pl-5 sm:columns-2">
          {sections.map((s) => (
            <li key={s.id}>
              <a href={`#${s.id}`} className="text-primary hover:underline">{s.title}</a>
            </li>
          ))}
        </ol>
      </nav>

      {sections.map((s, i) => (
        <section key={s.id} id={s.id} className="scroll-mt-24 space-y-2">
          <h2 className="text-lg font-semibold">{i + 1}. {s.title}</h2>
          <div className="space-y-2 [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1">{s.body}</div>
        </section>
      ))}
    </article>
  );
}
