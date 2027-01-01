"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Wand2, CheckCircle2, AlertTriangle } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { Button } from "@/components/ui/button";
import { Textarea, Alert } from "@/components/ui/form";
import {
  parseVietnameseVoiceListing,
  type VoiceCategoryRef,
  type VoiceListingDraft,
  type VoiceListingParseResult,
} from "@/modules/voice/parser";

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechCtor = new () => BrowserSpeechRecognition;

function getSpeechCtor(): SpeechCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechCtor;
    webkitSpeechRecognition?: SpeechCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function VoiceListingAssistant({
  categories,
  onApplyDraft,
}: {
  categories: VoiceCategoryRef[];
  onApplyDraft: (draft: VoiceListingDraft) => void;
}) {
  const { t, formatVND } = useI18n();
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [micError, setMicError] = useState<string | null>(null);
  const [parsed, setParsed] = useState<VoiceListingParseResult | null>(null);
  const [applied, setApplied] = useState(false);
  const recRef = useRef<BrowserSpeechRecognition | null>(null);

  useEffect(() => {
    setSupported(getSpeechCtor() !== null);
    return () => {
      try {
        recRef.current?.stop();
      } catch {
        // ignore stop errors on unmount
      }
    };
  }, []);

  const samples = [
    t("Tôi có 200 ký vỏ xoài tươi tại Cam Lâm, Khánh Hòa, muốn bán 2.000 đồng một ký."),
    t("100 ký hạt xoài phơi ráo đóng bao tại Cam Đức, Khánh Hòa, giá 3.500 đồng một ký, độ ẩm 28%."),
  ];

  function toggleListening() {
    setMicError(null);
    if (listening) {
      try {
        recRef.current?.stop();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }
    const Ctor = getSpeechCtor();
    if (!Ctor) {
      setMicError(t("Trình duyệt chưa hỗ trợ thu âm trực tiếp. Vui lòng nhập hoặc dán câu nói ở ô bên dưới."));
      return;
    }
    try {
      const rec = new Ctor();
      rec.lang = "vi-VN";
      rec.continuous = false;
      rec.interimResults = true;
      rec.onresult = (ev) => {
        let full = "";
        for (let i = 0; i < ev.results.length; i++) {
          full += ev.results[i][0].transcript;
        }
        setTranscript(full.trim());
      };
      rec.onerror = () => {
        setMicError(t("Không thể thu âm từ micro. Hãy kiểm tra quyền micro hoặc nhập tay bên dưới."));
        setListening(false);
      };
      rec.onend = () => {
        setListening(false);
      };
      recRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setMicError(t("Không thể khởi động micro. Vui lòng nhập tay bên dưới."));
      setListening(false);
    }
  }

  function extract() {
    setApplied(false);
    if (!transcript.trim()) return;
    setParsed(parseVietnameseVoiceListing(transcript, categories));
  }

  function confirmApply() {
    if (!parsed) return;
    onApplyDraft(parsed.draft);
    setApplied(true);
  }

  return (
    <section className="surface mx-auto max-w-2xl space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="eyebrow">{t("Hỗ trợ đăng bán nhanh")}</p>
          <h2 className="mt-1 text-lg font-semibold">{t("Đăng bán bằng giọng nói tiếng Việt")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("Đọc hoặc nhập tự nhiên số lượng, loại phụ phẩm, khu vực và giá bán để điền nhanh bản nháp (bạn vẫn kiểm tra lại trước khi đăng).")}
          </p>
        </div>
        <Button type="button" variant={listening ? "destructive" : "outline"} onClick={toggleListening}>
          {listening ? <MicOff className="size-4" aria-hidden /> : <Mic className="size-4" aria-hidden />}
          {listening ? t("Dừng ghi âm") : t("Bắt đầu nói")}
        </Button>
      </div>

      {!supported && (
        <Alert kind="info">
          {t("Trình duyệt này chưa hỗ trợ Web Speech API. Bạn vẫn có thể nhập hoặc dùng câu mẫu để tự động điền biểu mẫu.")}
        </Alert>
      )}
      {micError && <Alert kind="warning">{micError}</Alert>}

      <div className="flex flex-wrap gap-2">
        {samples.map((s) => (
          <button
            key={s}
            type="button"
            className="active-filter-chip text-left"
            onClick={() => {
              setTranscript(s);
              setApplied(false);
            }}
          >
            {s}
          </button>
        ))}
      </div>

      <Textarea
        rows={2}
        value={transcript}
        onChange={(e) => {
          setTranscript(e.target.value);
          setApplied(false);
        }}
        placeholder={t("VD: Tôi có 200 ký vỏ xoài tươi tại Cam Lâm, Khánh Hòa, muốn bán 2.000 đồng một ký.")}
        aria-label={t("Nội dung giọng nói")}
      />

      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={extract} disabled={!transcript.trim()}>
          <Wand2 className="size-4" aria-hidden />
          {t("Trích xuất bản nháp")}
        </Button>
      </div>

      {parsed && (
        <div className="space-y-3 rounded-2xl border bg-muted/40 p-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong>{t("Bản nháp đã trích xuất (chưa tự động đăng)")}</strong>
            <Button type="button" size="sm" onClick={confirmApply}>
              <CheckCircle2 className="size-4" aria-hidden />
              {applied ? t("Đã điền vào biểu mẫu") : t("Điền vào biểu mẫu")}
            </Button>
          </div>
          <dl className="ledger">
            <dt>{t("Tên sản phẩm")}</dt>
            <dd>{parsed.draft.title || "—"}</dd>
            <dt>{t("Số lượng & Đơn vị")}</dt>
            <dd>{parsed.draft.stock !== "" ? `${parsed.draft.stock} ${parsed.draft.unit}` : "—"}</dd>
            <dt>{t("Giá (VND)")}</dt>
            <dd>{parsed.draft.price !== "" ? `${formatVND(Number(parsed.draft.price))} / ${parsed.draft.unit}` : "—"}</dd>
            <dt>{t("Khu vực")}</dt>
            <dd>{parsed.draft.region || "—"}</dd>
            {parsed.draft.moisturePct !== "" && (
              <>
                <dt>{t("Độ ẩm tự khai (%)")}</dt>
                <dd>{parsed.draft.moisturePct}%</dd>
              </>
            )}
            {parsed.draft.packagingType && (
              <>
                <dt>{t("Quy cách đóng gói")}</dt>
                <dd>{parsed.draft.packagingType}</dd>
              </>
            )}
            {parsed.draft.harvestWindow && (
              <>
                <dt>{t("Thời gian thu hoạch")}</dt>
                <dd>{parsed.draft.harvestWindow}</dd>
              </>
            )}
          </dl>
          {parsed.conversionNote && (
            <p className="text-xs font-medium text-primary">{parsed.conversionNote}</p>
          )}
          {parsed.provinceNote && (
            <p className="text-xs text-muted-foreground">{parsed.provinceNote}</p>
          )}
          {parsed.missingFields.length > 0 && (
            <p className="flex items-center gap-1.5 text-xs text-amber-800">
              <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
              {t("Còn thiếu thông tin cần bổ sung thủ công")}: {parsed.missingFields.join(", ")}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
