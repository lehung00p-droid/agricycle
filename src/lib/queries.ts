import type { PublicArea } from "@/lib/geo";
import { logger } from "@/lib/logger";
import { createClient } from "@/lib/supabase/server";
import { escapeLike, normalizeSearch } from "@/lib/format";
import { expandRegionSearchTerms } from "@/lib/vietnam-places";
import { getSupabaseUrl } from "@/lib/env";
import type { Category, LeaderRow, ListingCard, ListingDetail, Party, Period } from "@/lib/types";

export const PAGE_SIZE = 12;

export function publicImageUrl(path: string | null | undefined, bucket = "listings"): string | null {
  if (!path) return null;
  if (path === "/harvest.webp") return path;
  if (/^\/images\/[a-z0-9/_-]+\.(?:webp|png|jpe?g)$/i.test(path) && !path.includes("..")) return path;
  if (/^https?:\/\//.test(path)) return path;
  return `${getSupabaseUrl()}/storage/v1/object/public/${bucket}/${path}`;
}

export interface BrowseParams {
  q?: string;
  category?: string;
  min?: number;
  max?: number;
  region?: string;
  maxMoisture?: number;
  /** Legacy alias for desiredQty. */
  minQty?: number;
  /** Buyer's desired purchase quantity: matches stock >= desiredQty AND min_order_qty <= desiredQty. */
  desiredQty?: number;
  /** Minimum available stock (stock >= minStock). */
  minStock?: number;
  /** Maximum acceptable seller MOQ (min_order_qty <= maxMoq). */
  maxMoq?: number;
  unit?: string;
  verifiedOnly?: boolean;
  sort?: "new" | "price_asc" | "price_desc";
  page?: number;
  pageSize?: number;
}

export async function getListingCoords(ids: string[]): Promise<Map<string,PublicArea> | null> {
  if (!ids.length) return new Map();
  try {
    const { data, error } = await (await createClient()).from("listings")
      .select("id, area_lat, area_lng, location_precision, location_source").in("id",ids);
    if (error) throw error;
    return new Map((data ?? []).map(row=>[row.id,row as PublicArea]));
  } catch (error) {
    logger.error("query.public_area",error);
    return null;
  }
}

export async function getCategories(): Promise<Category[]> {
  return (await readCategories()) ?? [];
}

export async function readCategories(): Promise<Category[] | null> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("categories")
      .select("id, slug, name, description, co2e_factor_kg_per_kg, weight_per_unit_kg, is_active, sort_order")
      .eq("is_active", true)
      .order("sort_order");
    if (error) throw error;
    return (data ?? []) as Category[];
  } catch (error) {
    logger.error("query.readCategories",error);
    return null;
  }
}

export async function searchListings(p: BrowseParams): Promise<{ items: ListingCard[]; total: number; error: boolean }> {
  try {
    const supabase = await createClient();
    const page = Math.max(1, Math.floor(p.page ?? 1));
    let q = supabase
      .from("listings")
      .select(
        "id, title, price, unit, stock, region, image_url, created_at, farmer_id, category_id, status, organization_id, min_order_qty, moisture_pct, packaging_type, harvest_window, bulk_tiers, categories(name, weight_per_unit_kg), organizations(name, slug, verification_status)",
        { count: "exact" }
      )
      .eq("status", "active");

    const term = normalizeSearch(p.q ?? "");
    if (term) q = q.ilike("search_text", `%${escapeLike(term)}%`);
    if (p.category) q = q.eq("category_id", p.category);
    if (p.min !== undefined && Number.isFinite(p.min)) q = q.gte("price", p.min);
    if (p.max !== undefined && Number.isFinite(p.max)) q = q.lte("price", p.max);
    if (p.maxMoisture !== undefined && Number.isFinite(p.maxMoisture)) q = q.lte("moisture_pct", p.maxMoisture);
    const desired = p.desiredQty ?? p.minQty;
    if (desired !== undefined && Number.isFinite(desired) && desired > 0) {
      q = q.gte("stock", desired).lte("min_order_qty", desired);
    }
    if (p.minStock !== undefined && Number.isFinite(p.minStock) && p.minStock > 0) {
      q = q.gte("stock", p.minStock);
    }
    if (p.maxMoq !== undefined && Number.isFinite(p.maxMoq) && p.maxMoq > 0) {
      q = q.lte("min_order_qty", p.maxMoq);
    }
    if (p.unit && ["kg", "tấn", "bó", "trái", "bao", "thùng", "cuộn", "m³"].includes(p.unit)) {
      q = q.eq("unit", p.unit);
    }
    const region = (p.region ?? "").trim();
    if (region) {
      const { terms } = expandRegionSearchTerms(region);
      const safeTerms = terms.map((item) => normalizeSearch(item)).filter(Boolean);
      if (safeTerms.length === 1) {
        q = q.ilike("search_text", `%${escapeLike(safeTerms[0])}%`);
      } else if (safeTerms.length > 1) {
        q = q.or(safeTerms.map((item) => `search_text.ilike.%${escapeLike(item)}%`).join(","));
      }
    }
    if (p.verifiedOnly) {
      const { data: vOrgs } = await supabase
        .from("organizations")
        .select("id")
        .eq("verification_status", "verified");
      const ids = (vOrgs ?? []).map((o) => o.id as string);
      if (ids.length === 0) return { items: [], total: 0, error: false };
      q = q.in("organization_id", ids);
    }

    if (p.sort === "price_asc") q = q.order("price", { ascending: true });
    else if (p.sort === "price_desc") q = q.order("price", { ascending: false });
    else q = q.order("created_at", { ascending: false });

    const size = p.pageSize ?? PAGE_SIZE;
    const from = (page - 1) * size;
    const { data, count, error } = await q.range(from, from + size - 1);
    if (error) throw error;
    return { items: (data ?? []) as unknown as ListingCard[], total: count ?? 0, error: false };
  } catch (error) {
    logger.error("query.searchListings",error);
    return { items: [], total: 0, error: true };
  }
}

export async function getListing(id: string): Promise<ListingDetail | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("listings")
      .select(
        "id, title, description, updated_at, price, unit, stock, region, image_url, created_at, farmer_id, category_id, status, organization_id, min_order_qty, moisture_pct, packaging_type, harvest_window, bulk_tiers, categories(name, co2e_factor_kg_per_kg, weight_per_unit_kg), organizations(name, slug, verification_status), listing_images(id, path, position)"
      )
      .eq("id", id)
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    const d = data as unknown as ListingDetail;
    d.listing_images = [...(d.listing_images ?? [])].sort((a, b) => a.position - b.position);
    return d;
  } catch (error) {
    logger.error("query.getListing",error);
    throw new Error("Listing temporarily unavailable");
  }
}

export async function getProfilesByIds(ids: string[]): Promise<Map<string, { full_name: string | null; avatar_url: string | null }>> {
  const map = new Map<string, { full_name: string | null; avatar_url: string | null }>();
  if (ids.length === 0) return map;
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.from("public_profiles").select("id, full_name, avatar_url").in("id", [...new Set(ids)]);
    if (error) throw error;
    (data ?? []).forEach((r) => map.set(r.id as string, { full_name: r.full_name as string | null, avatar_url: r.avatar_url as string | null }));
  } catch (error) {
    logger.error("query.getProfilesByIds",error);
    /* bỏ qua */
  }
  return map;
}

export async function getRatingSummary(opts: { farmerId?: string; listingId?: string }) {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("get_rating_summary", {
      p_farmer: opts.farmerId ?? null,
      p_listing: opts.listingId ?? null,
    });
    if (error) throw error;
    const row = Array.isArray(data) ? data[0] : data;
    return { avg: Number(row?.avg_rating ?? 0), count: Number(row?.review_count ?? 0) };
  } catch (error) {
    logger.error("query.getRatingSummary",error);
    return { avg: 0, count: 0 };
  }
}

export async function getReviews(listingId: string) {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("reviews")
      .select("id, rating, comment, created_at, buyer_id")
      .eq("listing_id", listingId)
      .order("created_at", { ascending: false })
      .limit(10);
    if (error) throw error;
    const rows = data ?? [];
    const names = await getProfilesByIds(rows.map((r) => r.buyer_id as string));
    return rows.map((r) => ({
      id: r.id as string,
      rating: r.rating as number,
      comment: r.comment as string | null,
      created_at: r.created_at as string,
      buyer: names.get(r.buyer_id as string)?.full_name ?? "Người mua",
    }));
  } catch (error) {
    logger.error("query.getReviews",error);
    return [];
  }
}

export async function getLeaderboard(period: Period, party: Party, limit = 10): Promise<LeaderRow[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("get_leaderboard", { p_period: period, p_party: party, p_limit: limit });
    if (error) throw error;
    return ((data ?? []) as { rnk: number | string; display_name: string; co2e_kg: number | string; is_me: boolean }[]).map((r) => ({
      rnk: Number(r.rnk),
      display_name: r.display_name,
      co2e_kg: Number(r.co2e_kg),
      is_me: r.is_me,
    }));
  } catch (error) {
    logger.error("query.getLeaderboard",error);
    return [];
  }
}

export async function getPlatformImpact() {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("get_platform_impact");
    if (error) throw error;
    const r = Array.isArray(data) ? data[0] : data;
    if (!r || [r.total_co2e_kg, r.completed_items, r.farmers, r.buyers]
      .some(x => x == null || !Number.isFinite(Number(x)))) throw new Error("Missing impact row");
    return {
      totalCo2e: Number(r.total_co2e_kg),
      completedItems: Number(r.completed_items),
      farmers: Number(r.farmers),
      buyers: Number(r.buyers),
    };
  } catch (error) {
    logger.error("query.getPlatformImpact",error);
    return null;
  }
}
