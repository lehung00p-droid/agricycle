export type AiTaskType =
  | "classify_byproduct"
  | "draft_listing"
  | "reuse_advisor"
  | "supply_assistant"
  | "buyer_match";

export type AiProviderName = "gemini" | "openai" | "unconfigured";

export interface ByproductAnalysis {
  materialName: string;
  suggestedCategorySlug: string | null;
  confidenceNote: "low" | "medium" | "high";
  estimatedMoistureRangePct: string | null;
  qualityObservations: string[];
  reusePathways: string[];
  handlingTips: string[];
  estimatedYieldNote: string | null;
  source: "ai_unverified";
  verified: false;
}

export interface ListingDraft {
  title: string;
  description: string;
  suggestedUnit: "kg" | "tấn" | "bó" | "trái" | "bao" | "thùng";
  packagingSuggestion: string | null;
  reusePathways: string[];
  qualityChecklist: string[];
  source: "ai_unverified";
  verified: false;
}

export interface AssistantAnswer {
  answer: string;
  keyPoints: string[];
  nextActions: string[];
  disclaimer: string;
  source: "ai_unverified";
  verified: false;
}

export interface MarketPriceReference {
  sufficient_data: boolean;
  listing_count: number;
  min_vnd_per_kg: number | null;
  median_vnd_per_kg: number | null;
  avg_vnd_per_kg: number | null;
  max_vnd_per_kg: number | null;
  total_stock_kg: number;
  open_demands_count: number;
  open_demands_scope?: "public_active";
  source: "active_db_listings";
}

export type AiErrorCode =
  | "AI_NOT_CONFIGURED"
  | "AI_TIMEOUT"
  | "AI_RATE_LIMITED"
  | "AI_QUOTA_EXCEEDED"
  | "AI_UPSTREAM_ERROR"
  | "AI_INVALID_OUTPUT";

export type AiProviderResult<T> =
  | { ok: true; data: T; provider: Exclude<AiProviderName, "unconfigured">; model: string; latencyMs: number }
  | { ok: false; code: AiErrorCode; provider: AiProviderName; model: string | null; latencyMs: number };

export interface AnalyzeByproductInput {
  description: string;
  region?: string;
  categoryHint?: string;
  imageDataUrl?: string;
  locale: "vi" | "en";
}

export interface DraftListingInput {
  material: string;
  region?: string;
  quantity?: string;
  moisturePct?: string;
  packaging?: string;
  locale: "vi" | "en";
}

export interface AssistantInput {
  question: string;
  contextSummary: string;
  locale: "vi" | "en";
}

export interface AiProvider {
  readonly name: AiProviderName;
  readonly model: string | null;
  isConfigured(): boolean;
  analyzeByproduct(input: AnalyzeByproductInput): Promise<AiProviderResult<ByproductAnalysis>>;
  draftListing(input: DraftListingInput): Promise<AiProviderResult<ListingDraft>>;
  askAssistant(input: AssistantInput): Promise<AiProviderResult<AssistantAnswer>>;
}
