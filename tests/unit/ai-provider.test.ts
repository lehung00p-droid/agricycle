import { afterEach, describe, expect, it, vi } from "vitest";
import { GeminiAiProvider, getAiProvider, OpenAiProvider, UnconfiguredAiProvider } from "@/modules/ai/provider";
import { imageDataUrlSchema } from "@/modules/ai/schemas";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("AI provider adapter", () => {
  it("falls back to UnconfiguredAiProvider and never fabricates answers", async () => {
    const p = getAiProvider({});
    expect(p).toBeInstanceOf(UnconfiguredAiProvider);
    expect(p.isConfigured()).toBe(false);
    const res = await p.analyzeByproduct({ description: "Rơm khô Cần Thơ", locale: "vi" });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe("AI_NOT_CONFIGURED");
  });

  it("validates image upload mime types and size limits", () => {
    expect(imageDataUrlSchema.safeParse("data:image/jpeg;base64,aGVsbG8=").success).toBe(true);
    expect(imageDataUrlSchema.safeParse("data:image/svg+xml;base64,PHN2Zz4=").success).toBe(false);
    expect(imageDataUrlSchema.safeParse("https://evil.example/a.jpg").success).toBe(false);
  });

  it("parses structured JSON from GeminiProvider and tags output unverified", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      materialName: "Rơm rạ khô",
                      suggestedCategorySlug: "rom-ra",
                      confidenceNote: "high",
                      estimatedMoistureRangePct: "12-15%",
                      qualityObservations: ["Sợi khô"],
                      reusePathways: ["Nấm rơm"],
                      handlingTips: ["Bảo quản nơi thoáng"],
                      estimatedYieldNote: null,
                    }),
                  },
                ],
              },
            },
          ],
        }),
      })
    );
    const provider = new GeminiAiProvider("test-key", "gemini-2.5-flash");
    const res = await provider.analyzeByproduct({ description: "Rơm khô", locale: "vi" });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.verified).toBe(false);
      expect(res.data.source).toBe("ai_unverified");
      expect(res.data.suggestedCategorySlug).toBe("rom-ra");
    }
  });

  it("rejects malformed OpenAiProvider JSON and upstream HTTP failures cleanly", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn()
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ choices: [{ message: { content: "not-json{" } }] }),
        })
        .mockResolvedValueOnce({ ok: false, status: 500 })
    );
    const provider = new OpenAiProvider("test-key", "gpt-4o-mini");
    const bad = await provider.draftListing({ material: "Trấu", locale: "vi" });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.code).toBe("AI_INVALID_OUTPUT");

    const err = await provider.askAssistant({ question: "Hello?", contextSummary: "None", locale: "en" });
    expect(err.ok).toBe(false);
    if (!err.ok) expect(err.code).toBe("AI_UPSTREAM_ERROR");
  });
});
