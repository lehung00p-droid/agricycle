import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth";
import { getCategories } from "@/lib/queries";
import { i18n } from "@/lib/i18n/server";
import { getAiRuntimeStatus } from "@/modules/ai/provider";
import type { MarketPriceReference } from "@/modules/ai/types";
import { AiWorkspace } from "./ai-workspace";

export async function generateMetadata() {
  const { t } = await i18n();
  return { title: t("Trí tuệ nông nghiệp AI") };
}

export default async function AiPage() {
  const [{ t }, session, categories, supabase] = await Promise.all([
    i18n(),
    getSession(),
    getCategories(),
    createClient(),
  ]);
  const status = getAiRuntimeStatus();

  const [{ data: marketData }, { data: recentRuns }] = await Promise.all([
    supabase.rpc("get_market_price_reference", { p_category_id: null, p_region: null }),
    session
      ? supabase
          .from("ai_runs")
          .select("id, task_type, provider, model, status, latency_ms, created_at")
          .eq("user_id", session.user.id)
          .order("created_at", { ascending: false })
          .limit(10)
      : Promise.resolve({ data: [] as { id: string; task_type: string; provider: string; model: string | null; status: string; latency_ms: number | null; created_at: string }[] }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow">{t("Phân tích & Đề xuất")}</p>
        <h1>{t("Trí tuệ nông nghiệp AI")}</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          {t("Kết hợp thống kê giá thật từ chợ phụ phẩm với mô hình AI có thể thay thế (Gemini / OpenAI). Kết quả AI luôn gắn nhãn chưa kiểm chứng để phân biệt với dữ liệu giao dịch.")}
        </p>
      </div>

      <AiWorkspace
        categories={categories}
        initialMarket={(marketData as MarketPriceReference | null) ?? null}
        aiStatus={status}
        loggedIn={Boolean(session)}
        recentRuns={(recentRuns ?? []) as { id: string; task_type: string; provider: string; model: string | null; status: string; latency_ms: number | null; created_at: string }[]}
      />
    </div>
  );
}
