import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { i18n } from "@/lib/i18n/server";
import type { Conversation, MessageRow } from "@/modules/messaging/types";
import { ChatThread } from "./chat-thread";

export default async function MessageDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireSession(undefined, `/messages/${id}`);
  const [{ t }, supabase] = await Promise.all([i18n(), createClient()]);

  const { data: conv } = await supabase
    .from("conversations")
    .select("id, buyer_id, seller_id, listing_id, rfq_id, order_id, last_message_at, created_at")
    .eq("id", id)
    .maybeSingle();
  if (!conv) notFound();
  const c = conv as Conversation;

  const { data: msgs } = await supabase
    .from("messages")
    .select("id, conversation_id, sender_id, body, message_type, metadata, read_at, created_at")
    .eq("conversation_id", c.id)
    .order("created_at", { ascending: true })
    .limit(100);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="split-row">
        <h1>{t("Tin nhắn")}</h1>
        <Link href="/messages" className="ac-btn quiet">
          {t("← Tất cả")}
        </Link>
      </div>
      <ChatThread conversationId={c.id} currentUserId={session.user.id} initialMessages={(msgs ?? []) as MessageRow[]} />
    </div>
  );
}
