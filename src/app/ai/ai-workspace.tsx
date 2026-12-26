"use client";

import { useState } from "react";
import Link from "next/link";
import { Sparkles, Database, Upload, Loader2, ArrowRight, AlertCircle } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { StateBadge } from "@/components/ui/data";
import { Alert, Select } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  fetchMarketReference,
  runByproductAnalysis,
  runListingDraft,
  runSupplyAssistant,
} from "@/modules/ai/actions";
import type {
  AiProviderName,
  AssistantAnswer,
  ByproductAnalysis,
  ListingDraft,
  MarketPriceReference,
} from "@/modules/ai/types";

interface CategoryOpt {
  id: string;
  name: string;
  slug: string;
}

interface RecentRun {
  id: string;
  task_type: string;
  provider: string;
  model: string | null;
  status: string;
  latency_ms: number | null;
  created_at: string;
}

export function AiWorkspace({
  categories,
  initialMarket,
  aiStatus,
  loggedIn,
  recentRuns,
}: {
  categories: CategoryOpt[];
  initialMarket: MarketPriceReference | null;
  aiStatus: { configured: boolean; provider: AiProviderName; model: string | null };
  loggedIn: boolean;
  recentRuns: RecentRun[];
}) {
  const { t, locale, formatVND, formatKg, formatDateTime } = useI18n();
  const [tab, setTab] = useState<"analyze" | "draft" | "assistant">("analyze");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Market reference (real DB stats)
  const [categoryId, setCategoryId] = useState("");
  const [region, setRegion] = useState("");
  const [market, setMarket] = useState<MarketPriceReference | null>(initialMarket);

  // Tab 1: Classify
  const [description, setDescription] = useState("");
  const [imageDataUrl, setImageDataUrl] = useState("");
  const [imageName, setImageName] = useState("");
  const [analysis, setAnalysis] = useState<ByproductAnalysis | null>(null);
  const [demands, setDemands] = useState<{ id: string; title: string; quantity_kg: number; delivery_region: string | null }[]>([]);

  // Tab 2: Draft
  const [material, setMaterial] = useState("");
  const [draftQty, setDraftQty] = useState("");
  const [draftMoisture, setDraftMoisture] = useState("");
  const [draftPackaging, setDraftPackaging] = useState("");
  const [draft, setDraft] = useState<ListingDraft | null>(null);

  // Tab 3: Assistant
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<AssistantAnswer | null>(null);

  function handleFile(file: File | undefined) {
    if (!file) {
      setImageDataUrl("");
      setImageName("");
      return;
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError(t("Chỉ hỗ trợ ảnh JPEG, PNG hoặc WebP."));
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setError(t("Ảnh vượt quá giới hạn 4 MB."));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setImageDataUrl(reader.result);
        setImageName(file.name);
        setError(null);
      }
    };
    reader.readAsDataURL(file);
  }

  async function refreshBenchmark() {
    setBusy(true);
    setError(null);
    const res = await fetchMarketReference(categoryId, region);
    setBusy(false);
    if (res.ok && res.data) setMarket(res.data);
    else if (!res.ok) setError(res.error);
  }

  async function submitAnalyze(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    const res = await runByproductAnalysis({ description, region, categoryId, imageDataUrl, locale });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    if (res.data) {
      setAnalysis(res.data.analysis);
      setMarket(res.data.market);
      setDemands(res.data.matchingDemands);
      setNotice(res.data.aiNotice);
    }
  }

  async function submitDraft(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setDraft(null);
    const res = await runListingDraft({
      material,
      region,
      quantity: draftQty,
      moisturePct: draftMoisture,
      packaging: draftPackaging,
      locale,
    });
    setBusy(false);
    if (!res.ok) setError(res.error);
    else if (res.data) setDraft(res.data);
  }

  async function submitAssistant(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setAnswer(null);
    const res = await runSupplyAssistant({ question, locale });
    setBusy(false);
    if (!res.ok) setError(res.error);
    else if (res.data) setAnswer(res.data);
  }

  return (
    <div className="space-y-6">
      <div className="surface flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm">
          <Sparkles className="size-4 text-primary" aria-hidden />
          <strong>{t("Trạng thái mô hình AI")}:</strong>
          {aiStatus.configured ? (
            <StateBadge tone="success">
              {aiStatus.provider} · {aiStatus.model}
            </StateBadge>
          ) : (
            <StateBadge tone="warning">{t("Chưa cấu hình khóa AI")}</StateBadge>
          )}
        </div>
        {!aiStatus.configured && (
          <p className="text-xs text-muted-foreground">
            {t("Thiết lập AI_PROVIDER và khóa API để bật AI thật. Hệ thống không giả lập câu trả lời.")}
          </p>
        )}
      </div>

      {/* Real DB Market Benchmark */}
      <section className="surface space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Database className="size-4 text-primary" aria-hidden />
            <h2 className="text-lg font-semibold">{t("Tham chiếu giá từ dữ liệu thật")}</h2>
          </div>
          <StateBadge tone="success">{t("Dữ liệu cơ sở dữ liệu")}</StateBadge>
        </div>

        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div className="space-y-1">
            <Label htmlFor="ai-cat">{t("Danh mục")}</Label>
            <Select id="ai-cat" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">{t("Mọi danh mục")}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="ai-region">{t("Khu vực")}</Label>
            <Input id="ai-region" value={region} onChange={(e) => setRegion(e.target.value)} placeholder={t("Khu vực")} />
          </div>
          <Button type="button" variant="outline" onClick={refreshBenchmark} disabled={busy}>
            {t("Cập nhật thống kê")}
          </Button>
        </div>

        {market && market.sufficient_data ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border bg-muted/40 p-3">
              <p className="text-xs text-muted-foreground">{t("Giá thấp nhất / kg")}</p>
              <p className="mt-1 text-lg font-semibold tabular-nums">{formatVND(Number(market.min_vnd_per_kg ?? 0))}</p>
            </div>
            <div className="rounded-xl border bg-muted/40 p-3">
              <p className="text-xs text-muted-foreground">{t("Trung vị / kg")}</p>
              <p className="mt-1 text-lg font-semibold text-primary tabular-nums">{formatVND(Number(market.median_vnd_per_kg ?? 0))}</p>
            </div>
            <div className="rounded-xl border bg-muted/40 p-3">
              <p className="text-xs text-muted-foreground">{t("Giá cao nhất / kg")}</p>
              <p className="mt-1 text-lg font-semibold tabular-nums">{formatVND(Number(market.max_vnd_per_kg ?? 0))}</p>
            </div>
            <div className="rounded-xl border bg-muted/40 p-3">
              <p className="text-xs text-muted-foreground">{t("Nhu cầu đang mở")}</p>
              <p className="mt-1 text-lg font-semibold tabular-nums">{market.open_demands_count}</p>
              <p className="text-xs text-muted-foreground tabular-nums">{market.listing_count} {t("tin đăng")} · {formatKg(Number(market.total_stock_kg), 0)} kg</p>
            </div>
          </div>
        ) : (
          <p className="rounded-xl border bg-muted/30 p-3 text-sm text-muted-foreground">
            {t("Chưa đủ dữ liệu giá thị trường (cần ít nhất 2 tin đăng đang bán có quy đổi kg).")}{" "}
            {market ? `(${market.listing_count} ${t("tin đăng")} · ${market.open_demands_count} ${t("nhu cầu mở")})` : ""}
          </p>
        )}
      </section>

      {/* Tabs */}
      <div className="ac-tabs" role="tablist" aria-label={t("Công cụ AI")}>
        <button type="button" role="tab" aria-selected={tab === "analyze"} className={tab === "analyze" ? "active" : ""} onClick={() => { setTab("analyze"); setError(null); setNotice(null); }}>
          {t("Phân loại phụ phẩm")}
        </button>
        <button type="button" role="tab" aria-selected={tab === "draft"} className={tab === "draft" ? "active" : ""} onClick={() => { setTab("draft"); setError(null); setNotice(null); }}>
          {t("Tạo nháp tin đăng")}
        </button>
        <button type="button" role="tab" aria-selected={tab === "assistant"} className={tab === "assistant" ? "active" : ""} onClick={() => { setTab("assistant"); setError(null); setNotice(null); }}>
          {t("Trợ lý chuỗi cung ứng")}
        </button>
      </div>

      {!loggedIn && (
        <Alert kind="warning">
          <Link href="/login?next=/ai" className="font-semibold underline">{t("Đăng nhập")}</Link>{" "}
          {t("để chạy phân tích AI và lưu lịch sử kiểm toán.")}
        </Alert>
      )}
      {error && <Alert kind="error">{error}</Alert>}
      {notice && <Alert kind="warning">{notice}</Alert>}

      {tab === "analyze" && (
        <form onSubmit={submitAnalyze} className="surface space-y-4">
          <div className="space-y-1">
            <Label htmlFor="ai-desc">{t("Mô tả phụ phẩm cần đánh giá")}</Label>
            <textarea
              id="ai-desc"
              rows={3}
              required
              minLength={5}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t("Ví dụ: Rơm lúa mùa khô ép kiện, màu vàng nhạt, chưa mốc, khoảng 3 tấn tại Cần Thơ…")}
              className="w-full rounded-xl border bg-background px-3 py-2 text-sm"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="ai-photo">{t("Ảnh mẫu (tùy chọn, JPEG/PNG/WebP ≤ 4 MB)")}</Label>
            <div className="flex flex-wrap items-center gap-3">
              <label htmlFor="ai-photo" className="ac-btn quiet cursor-pointer">
                <Upload className="size-4" aria-hidden />
                {imageName || t("Chọn ảnh")}
              </label>
              <input id="ai-photo" type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => handleFile(e.target.files?.[0])} />
              {imageDataUrl && (
                <button type="button" className="text-xs text-destructive underline" onClick={() => handleFile(undefined)}>
                  {t("Xóa ảnh")}
                </button>
              )}
            </div>
          </div>
          <Button type="submit" disabled={busy || !loggedIn}>
            {busy && <Loader2 className="animate-spin" />}
            {t("Phân tích phụ phẩm")}
          </Button>

          {analysis && (
            <div className="space-y-3 rounded-xl border bg-muted/30 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold">{analysis.materialName}</h3>
                <StateBadge tone="warning">
                  <AlertCircle className="size-3.5" aria-hidden />
                  {t("Kết quả AI — cần đối chiếu thực tế")}
                </StateBadge>
              </div>
              {analysis.estimatedMoistureRangePct && (
                <p className="text-sm">{t("Độ ẩm ước tính")}: <strong>{analysis.estimatedMoistureRangePct}</strong></p>
              )}
              {analysis.qualityObservations.length > 0 && (
                <ul className="list-disc pl-5 text-sm">
                  {analysis.qualityObservations.map((q) => <li key={q}>{q}</li>)}
                </ul>
              )}
              {analysis.reusePathways.length > 0 && (
                <div className="space-y-1 text-sm">
                  <p className="font-medium">{t("Hướng tái sử dụng")}:</p>
                  <div className="flex flex-wrap gap-2">
                    {analysis.reusePathways.map((p) => <StateBadge key={p} tone="neutral">{p}</StateBadge>)}
                  </div>
                </div>
              )}
              {analysis.handlingTips.length > 0 && (
                <ul className="list-disc pl-5 text-xs text-muted-foreground">
                  {analysis.handlingTips.map((h) => <li key={h}>{h}</li>)}
                </ul>
              )}
            </div>
          )}

          {demands.length > 0 && (
            <div className="space-y-2 border-t pt-3">
              <p className="text-sm font-medium">{t("Nhu cầu thu mua đang mở trong hệ thống")}</p>
              <ul className="space-y-1 text-sm">
                {demands.map((d) => (
                  <li key={d.id} className="flex items-center justify-between gap-2">
                    <span>{d.title}</span>
                    <span className="text-xs text-muted-foreground tabular-nums">{formatKg(Number(d.quantity_kg), 0)} kg</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </form>
      )}

      {tab === "draft" && (
        <form onSubmit={submitDraft} className="surface space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="draft-mat">{t("Loại phụ phẩm")}</Label>
              <Input id="draft-mat" required minLength={3} value={material} onChange={(e) => setMaterial(e.target.value)} placeholder={t("Ví dụ: Vỏ cà phê khô")} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="draft-qty">{t("Số lượng dự kiến")}</Label>
              <Input id="draft-qty" value={draftQty} onChange={(e) => setDraftQty(e.target.value)} placeholder="2000 kg" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="draft-moist">{t("Độ ẩm %")}</Label>
              <Input id="draft-moist" value={draftMoisture} onChange={(e) => setDraftMoisture(e.target.value)} placeholder="12-14%" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="draft-pack">{t("Quy cách đóng gói")}</Label>
              <Input id="draft-pack" value={draftPackaging} onChange={(e) => setDraftPackaging(e.target.value)} placeholder="Bao PP 25 kg" />
            </div>
          </div>
          <Button type="submit" disabled={busy || !loggedIn}>
            {busy && <Loader2 className="animate-spin" />}
            {t("Tạo nháp tin đăng")}
          </Button>
          {draft && (
            <div className="space-y-3 rounded-xl border bg-muted/30 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold">{draft.title}</h3>
                <StateBadge tone="warning">{t("Kết quả AI — cần đối chiếu thực tế")}</StateBadge>
              </div>
              <p className="whitespace-pre-wrap text-sm">{draft.description}</p>
              <p className="text-xs text-muted-foreground">
                {t("Đơn vị gợi ý")}: {draft.suggestedUnit}
                {draft.packagingSuggestion ? ` · ${draft.packagingSuggestion}` : ""}
              </p>
              <Link href="/farmer/create" className={buttonVariants({ variant: "outline", size: "sm" })}>
                {t("Chuyển sang trang đăng tin")}
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            </div>
          )}
        </form>
      )}

      {tab === "assistant" && (
        <form onSubmit={submitAssistant} className="surface space-y-4">
          <div className="space-y-1">
            <Label htmlFor="ai-q">{t("Câu hỏi về thu gom, bảo quản hoặc kinh tế tuần hoàn")}</Label>
            <textarea
              id="ai-q"
              rows={3}
              required
              minLength={5}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={t("Ví dụ: Làm sao giảm độ ẩm vỏ cà phê trước khi ép viên nén sinh khối?")}
              className="w-full rounded-xl border bg-background px-3 py-2 text-sm"
            />
          </div>
          <Button type="submit" disabled={busy || !loggedIn}>
            {busy && <Loader2 className="animate-spin" />}
            {t("Gửi câu hỏi")}
          </Button>
          {answer && (
            <div className="space-y-3 rounded-xl border bg-muted/30 p-4">
              <StateBadge tone="warning">{t("Kết quả AI — cần đối chiếu thực tế")}</StateBadge>
              <p className="whitespace-pre-wrap text-sm">{answer.answer}</p>
              {answer.keyPoints.length > 0 && (
                <ul className="list-disc pl-5 text-sm">
                  {answer.keyPoints.map((k) => <li key={k}>{k}</li>)}
                </ul>
              )}
              <p className="text-xs text-muted-foreground">{answer.disclaimer}</p>
            </div>
          )}
        </form>
      )}

      {loggedIn && recentRuns.length > 0 && (
        <section className="surface space-y-3">
          <h2 className="text-base font-semibold">{t("Lịch sử yêu cầu AI gần đây")}</h2>
          <div className="space-y-2">
            {recentRuns.map((r) => (
              <div key={r.id} className="review-entry">
                <b>{r.task_type}</b>
                <span className="font-mono text-xs">{r.provider} · {r.status}</span>
                <small>{formatDateTime(r.created_at)}{r.latency_ms != null ? ` · ${r.latency_ms} ms` : ""}</small>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
