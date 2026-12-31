export type RfqStatus = "open" | "quoted" | "countered" | "accepted" | "rejected" | "expired" | "converted";

export interface BuyerDemand {
  id: string;
  buyer_id: string;
  buyer_org_id: string | null;
  category_id: string | null;
  title: string;
  description: string | null;
  quantity_kg: number;
  max_moisture_pct: number | null;
  target_price_per_kg: number | null;
  delivery_region: string | null;
  needed_by: string | null;
  visibility?: "public" | "org_only" | "private";
  status: "open" | "fulfilled" | "closed";
  created_at: string;
  categories?: { name: string } | null;
}

export interface RfqRequest {
  id: string;
  buyer_id: string;
  seller_id: string;
  listing_id: string;
  requested_qty: number;
  target_unit_price: number;
  delivery_method: "ship" | "pickup";
  note: string | null;
  status: RfqStatus;
  accepted_offer_id: string | null;
  converted_order_id: string | null;
  expires_at: string;
  created_at: string;
  listings?: { title: string; unit: string; stock: number } | null;
}

export interface RfqOffer {
  id: string;
  rfq_id: string;
  round_no: number;
  proposed_by: string;
  unit_price: number;
  quantity: number;
  shipping_fee: number;
  valid_until: string;
  note: string | null;
  created_at: string;
}
