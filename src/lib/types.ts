export type ListingStatus = "active" | "hidden" | "blocked" | "deleted";
export type OrderStatus = "pending" | "confirmed" | "shipping" | "completed" | "cancelled";

export interface Category {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  co2e_factor_kg_per_kg: number;
  weight_per_unit_kg: Record<string, number>;
  is_active: boolean;
  sort_order: number;
}

export interface ListingCard {
  id: string;
  title: string;
  price: number;
  unit: string;
  stock: number;
  region: string | null;
  image_url: string | null;
  created_at: string;
  farmer_id: string;
  category_id: string | null;
  status: ListingStatus;
  categories: { name: string } | null;
}

export interface ListingDetail extends ListingCard {
  updated_at: string;
  description: string | null;
  categories: { name: string; co2e_factor_kg_per_kg: number; weight_per_unit_kg: Record<string, number> } | null;
  listing_images: { id: string; path: string; position: number }[];
}

export interface LeaderRow {
  rnk: number;
  display_name: string;
  co2e_kg: number;
  is_me: boolean;
}

export type Period = "day" | "week" | "month" | "all";
export type Party = "buyer" | "seller";
