export interface Conversation {
  id: string;
  buyer_id: string;
  seller_id: string;
  listing_id: string | null;
  rfq_id: string | null;
  order_id: string | null;
  last_message_at: string;
  created_at: string;
}

export interface MessageRow {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  message_type: "text" | "quote_card" | "system";
  metadata: Record<string, unknown>;
  read_at: string | null;
  created_at: string;
}
