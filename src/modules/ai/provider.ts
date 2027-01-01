import { logger } from "@/lib/logger";
import {
  assistantOutputSchema,
  byproductOutputSchema,
  listingDraftOutputSchema,
  parseDataUrl,
} from "./schemas";
import type {
  AiErrorCode,
  AiProvider,
  AiProviderName,
  AiProviderResult,
  AnalyzeByproductInput,
  AssistantAnswer,
  AssistantInput,
  ByproductAnalysis,
  DraftListingInput,
  ListingDraft,
} from "./types";

const AI_TIMEOUT_MS = 30_000;

function extractJsonObject(text: string): unknown {
  const trimmed = text.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  const candidate = fenced ? fenced[1] : trimmed;
  return JSON.parse(candidate);
}

function classifyFetchError(err: unknown): AiErrorCode {
  if (err instanceof Error) {
    if (err.name === "TimeoutError" || err.name === "AbortError") return "AI_TIMEOUT";
    if (err.message === "HTTP_429") return "AI_RATE_LIMITED";
  }
  return "AI_UPSTREAM_ERROR";
}

function buildByproductPrompt(input: AnalyzeByproductInput): string {
  const lang = input.locale === "en" ? "English" : "Vietnamese";
  return [
    `You are an agricultural circular-economy analyst for AgriCycle Vietnam. Respond strictly in JSON in ${lang}.`,
    "Analyze the agricultural byproduct description (and attached photo if provided). Never invent verified lab measurements, moisture percentages, or exact market prices. Set estimatedMoistureRangePct to null unless the user explicitly provides moisture information in the description.",
    "Return JSON keys: materialName (string), suggestedCategorySlug (string|null; one of rom-ra, tran, ba-ca-phe, vo-ca-phe, vo-trai-cay, phan-chuong, vo-dua, thai-mia, or null), confidenceNote ('low'|'medium'|'high'), estimatedMoistureRangePct (string|null), qualityObservations (string[]), reusePathways (string[]), handlingTips (string[]), estimatedYieldNote (string|null).",
    `Description: ${input.description}`,
    input.region ? `Region: ${input.region}` : "",
    input.categoryHint ? `Category hint: ${input.categoryHint}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

function buildDraftPrompt(input: DraftListingInput): string {
  const lang = input.locale === "en" ? "English" : "Vietnamese";
  return [
    `You are a B2B agricultural marketplace copywriter for AgriCycle. Respond strictly in JSON in ${lang}.`,
    "Draft a concise, truthful, professional listing without fabricating certifications or prices.",
    "Return JSON keys: title (3-150 chars), description (string), suggestedUnit ('kg'|'tấn'|'bó'|'trái'|'bao'|'thùng'), packagingSuggestion (string|null), reusePathways (string[]), qualityChecklist (string[]).",
    `Material: ${input.material}`,
    input.region ? `Region: ${input.region}` : "",
    input.quantity ? `Quantity: ${input.quantity}` : "",
    input.moisturePct ? `Moisture %: ${input.moisturePct}` : "",
    input.packaging ? `Packaging: ${input.packaging}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

function buildAssistantPrompt(input: AssistantInput): string {
  const lang = input.locale === "en" ? "English" : "Vietnamese";
  return [
    `You are AgriCycle's circular-agriculture supply-chain assistant. Respond strictly in JSON in ${lang}.`,
    "Ground answers strictly in general agronomy best practices and the live database context below. Never invent transactions, prices, or verified carbon credits.",
    "Return JSON keys: answer (string), keyPoints (string[]), nextActions (string[]), disclaimer (string).",
    `Live marketplace context:\n${input.contextSummary}`,
    `User question: ${input.question}`,
  ].join("\n\n");
}

async function runStructuredCall<T>(
  provider: Exclude<AiProviderName, "unconfigured">,
  model: string,
  invoke: () => Promise<string>,
  validate: (raw: unknown) => T
): Promise<AiProviderResult<T>> {
  const started = Date.now();
  try {
    const rawText = await invoke();
    const latencyMs = Math.max(0, Date.now() - started);
    let parsedJson: unknown;
    try {
      parsedJson = extractJsonObject(rawText);
    } catch {
      return { ok: false, code: "AI_INVALID_OUTPUT", provider, model, latencyMs };
    }
    try {
      const data = validate(parsedJson);
      return { ok: true, data, provider, model, latencyMs };
    } catch {
      return { ok: false, code: "AI_INVALID_OUTPUT", provider, model, latencyMs };
    }
  } catch (err) {
    const latencyMs = Math.max(0, Date.now() - started);
    return { ok: false, code: classifyFetchError(err), provider, model, latencyMs };
  }
}

export class UnconfiguredAiProvider implements AiProvider {
  readonly name = "unconfigured" as const;
  readonly model = null;
  isConfigured(): boolean {
    return false;
  }
  async analyzeByproduct(): Promise<AiProviderResult<ByproductAnalysis>> {
    return { ok: false, code: "AI_NOT_CONFIGURED", provider: this.name, model: null, latencyMs: 0 };
  }
  async draftListing(): Promise<AiProviderResult<ListingDraft>> {
    return { ok: false, code: "AI_NOT_CONFIGURED", provider: this.name, model: null, latencyMs: 0 };
  }
  async askAssistant(): Promise<AiProviderResult<AssistantAnswer>> {
    return { ok: false, code: "AI_NOT_CONFIGURED", provider: this.name, model: null, latencyMs: 0 };
  }
}

export class GeminiAiProvider implements AiProvider {
  readonly name = "gemini" as const;
  constructor(
    private readonly apiKey: string,
    readonly model: string = "gemini-flash-lite-latest"
  ) {}

  isConfigured(): boolean {
    return this.apiKey.trim().length > 0;
  }

  private async call(prompt: string, imageDataUrl?: string): Promise<string> {
    const parts: Record<string, unknown>[] = [{ text: prompt }];
    if (imageDataUrl) {
      const img = parseDataUrl(imageDataUrl);
      if (img) {
        parts.push({ inline_data: { mime_type: img.mimeType, data: img.base64 } });
      }
    }
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent`;
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": this.apiKey,
      },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
      }),
      signal: AbortSignal.timeout(AI_TIMEOUT_MS),
    });
    if (!res.ok) {
      logger.warn("ai.provider.http_error", { provider: this.name, model: this.model, status: res.status });
      throw new Error(`HTTP_${res.status}`);
    }
    const body = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const text = body.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text || typeof text !== "string") throw new Error("EMPTY_RESPONSE");
    return text;
  }

  async analyzeByproduct(input: AnalyzeByproductInput): Promise<AiProviderResult<ByproductAnalysis>> {
    return runStructuredCall(
      this.name,
      this.model,
      () => this.call(buildByproductPrompt(input), input.imageDataUrl),
      (raw) => ({ ...byproductOutputSchema.parse(raw), source: "ai_unverified", verified: false })
    );
  }

  async draftListing(input: DraftListingInput): Promise<AiProviderResult<ListingDraft>> {
    return runStructuredCall(
      this.name,
      this.model,
      () => this.call(buildDraftPrompt(input)),
      (raw) => ({ ...listingDraftOutputSchema.parse(raw), source: "ai_unverified", verified: false })
    );
  }

  async askAssistant(input: AssistantInput): Promise<AiProviderResult<AssistantAnswer>> {
    return runStructuredCall(
      this.name,
      this.model,
      () => this.call(buildAssistantPrompt(input)),
      (raw) => ({ ...assistantOutputSchema.parse(raw), source: "ai_unverified", verified: false })
    );
  }
}

export class OpenAiProvider implements AiProvider {
  readonly name = "openai" as const;
  constructor(
    private readonly apiKey: string,
    readonly model: string = "gpt-4o-mini"
  ) {}

  isConfigured(): boolean {
    return this.apiKey.trim().length > 0;
  }

  private async call(prompt: string, imageDataUrl?: string): Promise<string> {
    const content: Record<string, unknown>[] = [{ type: "text", text: prompt }];
    if (imageDataUrl) {
      const img = parseDataUrl(imageDataUrl);
      if (img) {
        content.push({ type: "image_url", image_url: { url: imageDataUrl } });
      }
    }
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        response_format: { type: "json_object" },
        temperature: 0.2,
        messages: [{ role: "user", content }],
      }),
      signal: AbortSignal.timeout(AI_TIMEOUT_MS),
    });
    if (!res.ok) {
      logger.warn("ai.provider.http_error", { provider: this.name, model: this.model, status: res.status });
      throw new Error(`HTTP_${res.status}`);
    }
    const body = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const text = body.choices?.[0]?.message?.content;
    if (!text || typeof text !== "string") throw new Error("EMPTY_RESPONSE");
    return text;
  }

  async analyzeByproduct(input: AnalyzeByproductInput): Promise<AiProviderResult<ByproductAnalysis>> {
    return runStructuredCall(
      this.name,
      this.model,
      () => this.call(buildByproductPrompt(input), input.imageDataUrl),
      (raw) => ({ ...byproductOutputSchema.parse(raw), source: "ai_unverified", verified: false })
    );
  }

  async draftListing(input: DraftListingInput): Promise<AiProviderResult<ListingDraft>> {
    return runStructuredCall(
      this.name,
      this.model,
      () => this.call(buildDraftPrompt(input)),
      (raw) => ({ ...listingDraftOutputSchema.parse(raw), source: "ai_unverified", verified: false })
    );
  }

  async askAssistant(input: AssistantInput): Promise<AiProviderResult<AssistantAnswer>> {
    return runStructuredCall(
      this.name,
      this.model,
      () => this.call(buildAssistantPrompt(input)),
      (raw) => ({ ...assistantOutputSchema.parse(raw), source: "ai_unverified", verified: false })
    );
  }
}

export function getAiProvider(env: Record<string, string | undefined> = process.env): AiProvider {
  const choice = (env.AI_PROVIDER || "").trim().toLowerCase();
  const geminiKey = (env.GEMINI_API_KEY || "").trim();
  const openaiKey = (env.OPENAI_API_KEY || "").trim();

  if (choice === "gemini" && geminiKey) {
    return new GeminiAiProvider(geminiKey, (env.GEMINI_MODEL || "").trim() || "gemini-flash-lite-latest");
  }
  if (choice === "openai" && openaiKey) {
    return new OpenAiProvider(openaiKey, (env.OPENAI_MODEL || "").trim() || "gpt-4o-mini");
  }
  return new UnconfiguredAiProvider();
}

export function getAiRuntimeStatus(env: Record<string, string | undefined> = process.env): {
  configured: boolean;
  provider: AiProviderName;
  model: string | null;
} {
  const p = getAiProvider(env);
  return { configured: p.isConfigured(), provider: p.name, model: p.model };
}
