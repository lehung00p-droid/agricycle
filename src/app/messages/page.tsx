import Link from "next/link";
import { MessageSquare } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getProfilesByIds } from "@/lib/queries";
import { i18n } from "@/lib/i18n/server";
import { EmptyState } from "@/components/ui/form";
import type { Conversation } from "@/modules/messaging/types";

export async function generateMetadata() {
  const { t } = await i18n();
  return { title: t("Tin nhắn") };
}

export default async function MessagesPage() {
  const session = await requireSession(undefined, "/messages");
  const [{ t, formatDateTime }, supabase] = await Promise.all([i18n(), createClient()]);

  const { data } = await supabase
    .from("conversations")
    .select("id, buyer_id, seller_id, listing_id, rfq_id, order_id, last_message_at, created_at")
    .order("last_message_at", { ascending: false })
    .limit(50);

  const convs = (data ?? []) as Conversation[];
  const peerIds = convs.map((c) => (c.buyer_id === session.user.id ? c.seller_id : c.buyer_id));
  const profiles = await getProfilesByIds(peerIds);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <p className="eyebrow">{t("Trao đổi trực tiếp")}</p>
        <h1>{t("Tin nhắn")}</h1>
      </div>
      {convs.length === 0 ? (
        <EmptyState title={t("Chưa có hội thoại nào")} action={<Link href="/browse" className="ac-btn quiet">{t("Khám phá chợ")}</Link>} />
      ) : (
        <div className="space-y-2">
          {convs.map((c) => {
            const peerId = c.buyer_id === session.user.id ? c.seller_id : c.buyer_id;
            return (
              <Link key={c.id} href={`/messages/${c.id}`} className="surface flex items-center justify-between gap-3 hover:border-primary">
                <div className="flex items-center gap-3">
                  <MessageSquare className="size-5 text-primary" aria-hidden />
                  <div>
                    <p className="font-semibold">{profiles.get(peerId)?.full_name ?? peerId.slice(0, 8)}</p>
                    <p className="text-xs text-muted-foreground">
                      {c.rfq_id ? `RFQ #${c.rfq_id.slice(0, 8)}` : c.order_id ? `Order #${c.order_id.slice(0, 8)}` : c.listing_id ? `Listing #${c.listing_id.slice(0, 8)}` : t("Hội thoại")}
                    </p>
                  </div>
                </div>
                <span className="text-xs text-muted-foreground">{formatDateTime(c.last_message_at)}</span>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
