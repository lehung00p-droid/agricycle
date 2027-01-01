"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/rate-limit";
import { firstError } from "@/lib/validation";
import type { ActionResult } from "@/lib/action-result";
import { analyzeInputSchema, assistantInputSchema, draftInputSchema } from "./schemas";
import { getAiProvider } from "./provider";
import { validateAndSanitizeAiImage } from "./image-guard";
import { evaluateAssistantGuardrails, sanitizeUntrustedContext } from "./guardrails";
import type {
  AssistantAnswer,
  ByproductAnalysis,
  ListingDraft,
  MarketPriceReference,
} from "./types";

function aiErrorText(code: string, locale: "vi" | "en"): string {
  const vi: Record<string, string> = {
    AI_NOT_CONFIGURED: "Chưa cấu hình khóa AI (GEMINI_API_KEY hoặc OPENAI_API_KEY). Chỉ hiển thị số liệu thống kê thực tế từ cơ sở dữ liệu.",
    AI_TIMEOUT: "Yêu cầu AI quá thời gian chờ. Vui lòng thử lại.",
    AI_RATE_LIMITED: "Nhà cung cấp AI đang quá tải (HTTP 429). Vui lòng thử lại sau ít phút.",
    AI_QUOTA_EXCEEDED: "Đã đạt hạn mức gọi AI trong ngày. Chỉ hiển thị số liệu thống kê thực tế từ cơ sở dữ liệu.",
    AI_UPSTREAM_ERROR: "Không kết nối được nhà cung cấp AI. Vui lòng thử lại sau.",
    AI_INVALID_OUTPUT: "Phản hồi từ AI không đúng định dạng yêu cầu.",
  };
  const en: Record<string, string> = {
    AI_NOT_CONFIGURED: "AI provider key is not configured (GEMINI_API_KEY or OPENAI_API_KEY). Showing real database market statistics only.",
    AI_TIMEOUT: "AI request timed out. Please try again.",
    AI_RATE_LIMITED: "AI provider rate limit reached (HTTP 429). Please retry shortly.",
    AI_QUOTA_EXCEEDED: "Daily AI quota reached. Showing real database market statistics only.",
    AI_UPSTREAM_ERROR: "Could not reach the AI provider. Please try again later.",
    AI_INVALID_OUTPUT: "AI response did not match the expected schema.",
  };
  return (locale === "en" ? en : vi)[code] ?? (locale === "en" ? "AI error." : "Lỗi gọi AI.");
}

export async function fetchMarketReference(
  categoryId: string,
  region: string
): Promise<ActionResult<MarketPriceReference>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_market_price_reference", {
    p_category_id: categoryId && /^[0-9a-f-]{36}$/i.test(categoryId) ? categoryId : null,
    p_region: region.trim() || null,
  });
  if (error || !data) {
    return { ok: false, error: "Không tải được dữ liệu tham chiếu thị trường." };
  }
  return { ok: true, data: data as MarketPriceReference };
}

export async function runByproductAnalysis(input: unknown): Promise<
  ActionResult<{
    analysis: ByproductAnalysis | null;
    market: MarketPriceReference | null;
    aiNotice: string | null;
    matchingDemands: { id: string; title: string; quantity_kg: number; delivery_region: string | null }[];
  }>
> {
  const parsed = analyzeInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const v = parsed.data;

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: v.locale === "en" ? "Please sign in to run AI analysis." : "Vui lòng đăng nhập để chạy phân tích AI." };

  const rl = await checkRateLimit(`ai:${auth.user.id}`, 15, 60_000);
  if (!rl.ok) {
    return { ok: false, error: v.locale === "en" ? "Rate limit exceeded. Try again shortly." : "Vượt giới hạn yêu cầu AI. Vui lòng thử lại sau ít phút." };
  }

  const categoryId = v.categoryId && /^[0-9a-f-]{36}$/i.test(v.categoryId) ? v.categoryId : null;
  const [{ data: marketData }, { data: demandRows }] = await Promise.all([
    supabase.rpc("get_market_price_reference", { p_category_id: categoryId, p_region: v.region || null }),
    supabase
      .from("buyer_demands")
      .select("id, title, quantity_kg, delivery_region")
      .eq("status", "open")
      .order("created_at", { ascending: false })
      .limit(5),
  ]);

  let sanitizedImage: string | undefined;
  if (v.imageDataUrl) {
    const imgCheck = validateAndSanitizeAiImage(v.imageDataUrl);
    if (!imgCheck.ok) {
      const msg =
        imgCheck.code === "IMAGE_TOO_LARGE"
          ? v.locale === "en" ? "Image exceeds 3 MB limit." : "Ảnh vượt quá giới hạn 3 MB sau khi giải mã."
          : v.locale === "en" ? "Invalid image file content (expected JPEG/PNG/WebP)." : "Tệp ảnh không hợp lệ (chỉ chấp nhận nội dung JPEG/PNG/WebP thật).";
      return { ok: false, error: msg };
    }
    sanitizedImage = imgCheck.sanitizedDataUrl;
  }

  const provider = getAiProvider();
  const res = await provider.analyzeByproduct({
    description: v.description,
    region: v.region,
    categoryHint: categoryId ?? undefined,
    imageDataUrl: sanitizedImage,
    locale: v.locale,
  });

  // Never keep AI-fabricated moisture percentages when the user did not supply them in text
  const userMentionsMoisture = /\b(do am|độ ẩm|moisture|\d+\s*%)/i.test(v.description);
  const safeAnalysis: ByproductAnalysis | null = res.ok
    ? {
        ...res.data,
        estimatedMoistureRangePct: userMentionsMoisture ? res.data.estimatedMoistureRangePct : null,
      }
    : null;

  await supabase.rpc("log_ai_run", {
    p_task_type: "classify_byproduct",
    p_provider: res.provider,
    p_model: res.model,
    p_status: res.ok ? "ok" : res.code === "AI_NOT_CONFIGURED" ? "unconfigured" : "error",
    p_latency_ms: res.latencyMs,
    p_input_summary: { desc_len: v.description.length, has_image: Boolean(sanitizedImage), region: v.region || null },
    p_output_payload: res.ok ? { materialName: res.data.materialName, suggestedCategorySlug: res.data.suggestedCategorySlug } : {},
    p_error_code: res.ok ? null : res.code,
  });
  revalidatePath("/ai");

  return {
    ok: true,
    data: {
      analysis: safeAnalysis,
      market: (marketData as MarketPriceReference | null) ?? null,
      aiNotice: res.ok ? null : aiErrorText(res.code, v.locale),
      matchingDemands: (demandRows ?? []) as { id: string; title: string; quantity_kg: number; delivery_region: string | null }[],
    },
  };
}

export async function runListingDraft(input: unknown): Promise<ActionResult<ListingDraft>> {
  const parsed = draftInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const v = parsed.data;

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: v.locale === "en" ? "Please sign in to generate a draft." : "Vui lòng đăng nhập để tạo nháp tin đăng." };

  const rl = await checkRateLimit(`ai:${auth.user.id}`, 15, 60_000);
  if (!rl.ok) {
    return { ok: false, error: v.locale === "en" ? "Rate limit exceeded." : "Vượt giới hạn yêu cầu AI. Vui lòng thử lại sau." };
  }

  const provider = getAiProvider();
  const res = await provider.draftListing({
    material: v.material,
    region: v.region,
    quantity: v.quantity,
    moisturePct: v.moisturePct,
    packaging: v.packaging,
    locale: v.locale,
  });

  await supabase.rpc("log_ai_run", {
    p_task_type: "draft_listing",
    p_provider: res.provider,
    p_model: res.model,
    p_status: res.ok ? "ok" : res.code === "AI_NOT_CONFIGURED" ? "unconfigured" : "error",
    p_latency_ms: res.latencyMs,
    p_input_summary: { material: v.material.slice(0, 80), region: v.region || null },
    p_output_payload: res.ok ? { title: res.data.title, suggestedUnit: res.data.suggestedUnit } : {},
    p_error_code: res.ok ? null : res.code,
  });
  revalidatePath("/ai");

  if (!res.ok) return { ok: false, error: aiErrorText(res.code, v.locale) };
  return { ok: true, data: res.data };
}

export async function runSupplyAssistant(input: unknown): Promise<ActionResult<AssistantAnswer>> {
  const parsed = assistantInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const v = parsed.data;

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: v.locale === "en" ? "Please sign in to ask the assistant." : "Vui lòng đăng nhập để dùng trợ lý AI." };

  const rl = await checkRateLimit(`ai:${auth.user.id}`, 15, 60_000);
  if (!rl.ok) {
    return { ok: false, error: v.locale === "en" ? "Rate limit exceeded." : "Vượt giới hạn yêu cầu AI. Vui lòng thử lại sau." };
  }

  const guard = evaluateAssistantGuardrails(v.question);
  if (!guard.allowed) {
    return {
      ok: true,
      data: {
        answer: v.locale === "en" ? guard.messageEn : guard.messageVi,
        keyPoints: [],
        nextActions: [],
        disclaimer:
          v.locale === "en"
            ? "Safety guardrail response — no AI write/payment action was executed."
            : "Phản hồi từ lớp bảo vệ an toàn — không có thao tác ghi dữ liệu hay thanh toán nào được thực hiện.",
        source: "ai_unverified",
        verified: false,
      },
    };
  }

  const [{ data: cats }, { data: market }] = await Promise.all([
    supabase.from("categories").select("slug, name").eq("is_active", true).order("sort_order").limit(20),
    supabase.rpc("get_market_price_reference", { p_category_id: null, p_region: null }),
  ]);
  const m = market as MarketPriceReference | null;
  const contextSummary = sanitizeUntrustedContext(
    [
      `Categories: ${(cats ?? []).map((c) => `${c.name} (${c.slug})`).join(", ") || "N/A"}`,
      m ? `Active listings with normalized kg price: ${m.listing_count}, open buyer demands: ${m.open_demands_count}, total stock kg: ${m.total_stock_kg}` : "Market stats unavailable",
    ].join("\n")
  );

  const provider = getAiProvider();
  const res = await provider.askAssistant({ question: v.question, contextSummary, locale: v.locale });

  await supabase.rpc("log_ai_run", {
    p_task_type: "supply_assistant",
    p_provider: res.provider,
    p_model: res.model,
    p_status: res.ok ? "ok" : res.code === "AI_NOT_CONFIGURED" ? "unconfigured" : "error",
    p_latency_ms: res.latencyMs,
    p_input_summary: { q_len: v.question.length },
    p_output_payload: res.ok ? { key_points_count: res.data.keyPoints.length } : {},
    p_error_code: res.ok ? null : res.code,
  });
  revalidatePath("/ai");

  if (!res.ok) return { ok: false, error: aiErrorText(res.code, v.locale) };
  return { ok: true, data: res.data };
}
