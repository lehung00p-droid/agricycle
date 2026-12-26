"use client";

import { useEffect, useState, useTransition } from "react";
import { Send } from "lucide-react";
import { createClient as createBrowserClient } from "@/lib/supabase/client";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/lib/i18n/client";
import { useToast } from "@/components/ui/toast";
import { sendMessage } from "@/modules/messaging/actions";
import type { MessageRow } from "@/modules/messaging/types";

export function ChatThread({
  conversationId,
  currentUserId,
  initialMessages,
}: {
  conversationId: string;
  currentUserId: string;
  initialMessages: MessageRow[];
}) {
  const { t, formatDateTime } = useI18n();
  const toast = useToast();
  const [messages, setMessages] = useState<MessageRow[]>(initialMessages);
  const [text, setText] = useState("");
  const [pending, start] = useTransition();

  useEffect(() => {
    setMessages(initialMessages);
  }, [initialMessages]);

  // Supabase Realtime subscription with safe fallback on disconnect
  useEffect(() => {
    const supabase = createBrowserClient();
    const channel = supabase
      .channel(`conv:${conversationId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${conversationId}` },
        (payload) => {
          const incoming = payload.new as MessageRow;
          setMessages((prev) => (prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]));
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [conversationId]);

  return (
    <div className="surface flex min-h-[420px] flex-col gap-4">
      <div className="flex-1 space-y-3 overflow-auto pr-1">
        {messages.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("Chưa có tin nhắn nào.")}</p>
        ) : (
          messages.map((m) => {
            const mine = m.sender_id === currentUserId;
            return (
              <div key={m.id} className={`flex flex-col ${mine ? "items-end" : "items-start"}`}>
                <div className={`max-w-[80%] rounded-2xl px-4 py-2 text-sm ${mine ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
                  {m.body}
                </div>
                <span className="mt-1 text-xs text-muted-foreground">{formatDateTime(m.created_at)}</span>
              </div>
            );
          })
        )}
      </div>
      <form
        className="flex gap-2 border-t pt-3"
        onSubmit={(e) => {
          e.preventDefault();
          const body = text.trim();
          if (!body) return;
          start(async () => {
            const res = await sendMessage({ conversationId, body, messageType: "text" });
            if (!res.ok) {
              toast(res.error);
              return;
            }
            setText("");
            setMessages((prev) =>
              prev.some((m) => m.id === res.data!.id)
                ? prev
                : [
                    ...prev,
                    {
                      id: res.data!.id,
                      conversation_id: conversationId,
                      sender_id: currentUserId,
                      body,
                      message_type: "text",
                      metadata: {},
                      read_at: null,
                      created_at: new Date().toISOString(),
                    },
                  ]
            );
          });
        }}
      >
        <Input value={text} onChange={(e) => setText(e.target.value)} placeholder={t("Nhập tin nhắn…")} maxLength={4000} className="flex-1" />
        <button type="submit" className="ac-btn" disabled={pending || !text.trim()}>
          <Send />
          {t("Gửi")}
        </button>
      </form>
    </div>
  );
}
