export const ORG_TYPES = [
  "cooperative",
  "agribusiness",
  "processing_plant",
  "buyer_enterprise",
  "supplier_enterprise",
  "logistics_partner",
] as const;

export type OrgType = (typeof ORG_TYPES)[number];

export const ORG_ROLES = [
  "owner",
  "admin",
  "sales_manager",
  "procurement_manager",
  "logistics_operator",
  "finance_viewer",
  "member",
] as const;

export type OrgRole = (typeof ORG_ROLES)[number];

export const INVITE_ROLES = [
  "admin",
  "sales_manager",
  "procurement_manager",
  "logistics_operator",
  "finance_viewer",
  "member",
] as const;

export type VerificationStatus = "unverified" | "pending" | "verified" | "rejected";

export interface Organization {
  id: string;
  slug: string;
  name: string;
  org_type: OrgType;
  tax_code: string | null;
  region: string | null;
  description: string | null;
  verification_status: VerificationStatus;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface OrganizationMember {
  org_id: string;
  user_id: string;
  role: OrgRole;
  status: "active" | "suspended";
  joined_at: string;
}

export interface OrganizationAuditLog {
  id: string;
  org_id: string;
  actor_id: string | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export interface BulkTier {
  min_qty: number;
  unit_price: number;
}

export interface SupplierTrustScore {
  sufficient_data: boolean;
  score: number | null;
  completed_orders: number;
  cancelled_items: number;
  avg_rating: number;
  review_count: number;
  verified_org: boolean;
}
