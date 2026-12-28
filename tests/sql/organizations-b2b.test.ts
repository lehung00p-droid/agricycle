import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "node:crypto";
import type { PGlite } from "@electric-sql/pglite";
import { ADDRESS, admin, asUser, createDb, createUser, expectError } from "./harness";

let db: PGlite;
let owner: string;
let sales: string;
let viewer: string;
let outsider: string;
let buyer: string;
let sysAdmin: string;
let orgId: string;
let otherOrgId: string;
let listingId: string;

beforeAll(async () => {
  db = await createDb();
  owner = await createUser(db, "farmer", "Org Owner");
  sales = await createUser(db, "farmer", "Org Sales");
  viewer = await createUser(db, "buyer", "Org Viewer");
  outsider = await createUser(db, "farmer", "Outsider");
  buyer = await createUser(db, "buyer", "B2B Buyer");
  sysAdmin = await createUser(db, "buyer", "Platform Admin");
  await admin(db, "update public.users set role='admin' where id=$1", [sysAdmin]);

  orgId = (
    await asUser<{ id: string }>(
      db,
      owner,
      "select public.create_organization($1,$2,$3,$4,$5,$6) id",
      ["HTX Lúa Xanh", "htx-lua-xanh", "cooperative", "1800123456", "Cần Thơ", "Hợp tác xã phụ phẩm lúa gạo"]
    )
  )[0].id;

  otherOrgId = (
    await asUser<{ id: string }>(
      db,
      outsider,
      "select public.create_organization($1,$2,$3,$4,$5,$6) id",
      ["Công ty Cà Phê B", "cong-ty-ca-phe-b", "agribusiness", "6000999888", "Đắk Lắk", "Cà phê"]
    )
  )[0].id;
});

afterAll(async () => {
  await db?.close();
});

describe("organizations RBAC & verification", () => {
  it("invites via SHA-256 token hash, enforces roles and prevents self-verification", async () => {
    const rawToken = crypto.randomBytes(24).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const expires = new Date(Date.now() + 86400_000).toISOString();

    await asUser(db, owner, "select public.invite_org_member($1,$2,$3,$4,$5)", [
      orgId,
      "sales@htx.local",
      "sales_manager",
      tokenHash,
      expires,
    ]);

    // Wrong token rejected
    await expectError(
      asUser(db, sales, "select public.accept_org_invitation($1)", ["bad-token-0000000000000000"]),
      /INVALID_INVITE/
    );

    // Valid token accepted once
    await asUser(db, sales, "select public.accept_org_invitation($1)", [rawToken]);
    await expectError(
      asUser(db, outsider, "select public.accept_org_invitation($1)", [rawToken]),
      /INVALID_INVITE/
    );

    // Cross-org member list isolation
    const outsiderView = await asUser(db, outsider, "select * from public.organization_members where org_id=$1", [orgId]);
    expect(outsiderView).toHaveLength(0);
    const salesView = await asUser(db, sales, "select * from public.organization_members where org_id=$1", [orgId]);
    expect(salesView).toHaveLength(2);

    // Cannot remove or demote last owner
    await expectError(
      asUser(db, owner, "select public.update_org_member_role($1,$2,'admin')", [orgId, owner]),
      /LAST_OWNER/
    );
    await expectError(
      asUser(db, owner, "select public.remove_org_member($1,$2)", [orgId, owner]),
      /LAST_OWNER/
    );

    // Non-admin cannot verify org
    await expectError(
      asUser(db, owner, "select public.admin_verify_organization($1,'verified')", [orgId]),
      /FORBIDDEN/
    );
    await asUser(db, owner, "select public.request_org_verification($1)", [orgId]);
    await asUser(db, sysAdmin, "select public.admin_verify_organization($1,'verified')", [orgId]);

    const verifiedRow = (
      await admin<{ verification_status: string }>(db, "select verification_status from public.organizations where id=$1", [orgId])
    )[0];
    expect(verifiedRow.verification_status).toBe("verified");

    // Audit log is immutable
    await expectError(admin(db, "delete from public.organization_audit_logs where org_id=$1", [orgId]), /AUDIT_LOG_IMMUTABLE/);
  });

  it("supports finance_viewer read-only audit access and blocks outsider audit reads", async () => {
    const rawToken = crypto.randomBytes(24).toString("hex");
    const hash = crypto.createHash("sha256").update(rawToken).digest("hex");
    await asUser(db, owner, "select public.invite_org_member($1,$2,$3,$4,$5)", [
      orgId,
      "viewer@htx.local",
      "finance_viewer",
      hash,
      new Date(Date.now() + 86400_000).toISOString(),
    ]);
    await asUser(db, viewer, "select public.accept_org_invitation($1)", [rawToken]);

    const viewerLogs = await asUser(db, viewer, "select * from public.organization_audit_logs where org_id=$1", [orgId]);
    expect(viewerLogs.length).toBeGreaterThanOrEqual(3);

    const outsiderLogs = await asUser(db, outsider, "select * from public.organization_audit_logs where org_id=$1", [orgId]);
    expect(outsiderLogs).toHaveLength(0);

    // finance_viewer cannot bulk import
    await expectError(
      asUser(db, viewer, "select public.bulk_create_listings($1,$2::jsonb)", [
        orgId,
        JSON.stringify([{ title: "Forbidden", price: 1000, unit: "kg", stock: 10 }]),
      ]),
      /FORBIDDEN/
    );
    // cross-org sales_manager cannot import into other org
    await expectError(
      asUser(db, sales, "select public.bulk_create_listings($1,$2::jsonb)", [
        otherOrgId,
        JSON.stringify([{ title: "Cross org", price: 1000, unit: "kg", stock: 10 }]),
      ]),
      /FORBIDDEN/
    );
  });
});

describe("B2B bulk CSV import, MOQ, tiered pricing & trust score", () => {
  let b2bOrgId: string;
  let b2bSales: string;
  let b2bListingId: string;

  async function ensureVerifiedB2bOrg() {
    if (b2bOrgId) return;
    b2bSales = await createUser(db, "farmer", "B2B Sales Isolated");
    b2bOrgId = (
      await asUser<{ id: string }>(
        db,
        owner,
        "select public.create_organization($1,$2,$3,$4,$5,$6) id",
        ["HTX B2B Độc Lập", "htx-b2b-doc-lap", "cooperative", "1800999777", "Cần Thơ", "Tổ chức thử nghiệm độc lập"]
      )
    )[0].id;

    const rawToken = crypto.randomBytes(24).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    await asUser(db, owner, "select public.invite_org_member($1,$2,$3,$4,$5)", [
      b2bOrgId,
      "b2b-sales@htx.local",
      "sales_manager",
      tokenHash,
      new Date(Date.now() + 86400_000).toISOString(),
    ]);
    await asUser(db, b2bSales, "select public.accept_org_invitation($1)", [rawToken]);
    await asUser(db, owner, "select public.request_org_verification($1)", [b2bOrgId]);
    await asUser(db, sysAdmin, "select public.admin_verify_organization($1,'verified')", [b2bOrgId]);
  }

  async function ensurePrimaryB2bListing(): Promise<string> {
    await ensureVerifiedB2bOrg();
    if (b2bListingId) return b2bListingId;
    const ids = (
      await asUser<{ ids: string[] }>(db, b2bSales, "select public.bulk_create_listings($1,$2::jsonb) ids", [
        b2bOrgId,
        JSON.stringify([
          {
            title: "Rơm cuộn chuẩn B2B",
            price: 2000,
            unit: "kg",
            stock: 500,
            region: "Cần Thơ",
            min_order_qty: 10,
            moisture_pct: 12.5,
            packaging_type: "Ép kiện 20kg",
            harvest_window: "Vụ Đông Xuân",
            bulk_tiers: [
              { min_qty: 50, unit_price: 1800 },
              { min_qty: 100, unit_price: 1500 },
            ],
          },
          {
            title: "Vỏ trấu sạch B2B",
            price: 1000,
            unit: "kg",
            stock: 200,
            region: "Cần Thơ",
          },
        ]),
      ])
    )[0].ids;
    b2bListingId = ids[0];
    listingId = ids[0];
    return b2bListingId;
  }

  it("imports valid rows atomically and enforces MOQ and bulk tier pricing in place_order", async () => {
    const id = await ensurePrimaryB2bListing();
    const totalBefore = await admin<{ c: string }>(db, "select count(*)::text c from public.listings where organization_id=$1", [b2bOrgId]);
    expect(totalBefore[0].c).toBe("2");

    // Below MOQ rejected
    await expectError(
      asUser(db, buyer, "select public.place_order($1,$2,'cod','pickup')", [
        JSON.stringify([{ listing_id: id, quantity: 5 }]),
        JSON.stringify(ADDRESS),
      ]),
      /MIN_ORDER_QTY/
    );

    // Qty 100 applies lowest matching bulk tier (1500 VND instead of 2000 VND)
    const orderId = (
      await asUser<{ id: string }>(db, buyer, "select public.place_order($1,$2,'cod','pickup') id", [
        JSON.stringify([{ listing_id: id, quantity: 100 }]),
        JSON.stringify(ADDRESS),
      ])
    )[0].id;
    const item = (
      await admin<{ price: string; quantity: number }>(
        db,
        "select price, quantity from public.order_items where order_id=$1",
        [orderId]
      )
    )[0];
    expect(Number(item.price)).toBe(1500);
    expect(item.quantity).toBe(100);

    // Atomic rollback if any row invalid
    await expectError(
      asUser(db, b2bSales, "select public.bulk_create_listings($1,$2::jsonb)", [
        b2bOrgId,
        JSON.stringify([
          { title: "Valid row", price: 1000, unit: "kg", stock: 10 },
          { title: "x", price: 0, unit: "kg", stock: -1 },
        ]),
      ]),
      /INVALID_LISTING/
    );
    const totalListings = await admin<{ c: string }>(db, "select count(*)::text c from public.listings where organization_id=$1", [b2bOrgId]);
    expect(totalListings[0].c).toBe("2");
  });

  it("computes transparent trust score from real orders only", async () => {
    const id = await ensurePrimaryB2bListing();
    const before = (
      await asUser<{ t: { sufficient_data: boolean; score: number | null; completed_orders: number } }>(
        db,
        null,
        "select public.get_supplier_trust_score(null, $1) t",
        [b2bOrgId]
      )
    )[0].t;
    expect(before.sufficient_data).toBe(false);
    expect(before.score).toBeNull();

    // Complete 3 orders
    for (let i = 0; i < 3; i++) {
      const oid = (
        await asUser<{ id: string }>(db, buyer, "select public.place_order($1,$2,'cod','pickup') id", [
          JSON.stringify([{ listing_id: id, quantity: 10 }]),
          JSON.stringify(ADDRESS),
        ])
      )[0].id;
      const itemId = (await admin<{ id: string }>(db, "select id from public.order_items where order_id=$1", [oid]))[0].id;
      for (const st of ["confirmed", "shipping", "completed"]) {
        await asUser(db, b2bSales, "select public.update_order_item_status($1,$2)", [itemId, st]);
      }
      await asUser(db, buyer, "select public.submit_review($1,5,'Đúng độ ẩm')", [itemId]);
    }

    const after = (
      await asUser<{ t: { sufficient_data: boolean; score: number; completed_orders: number; verified_org: boolean; avg_rating: number } }>(
        db,
        null,
        "select public.get_supplier_trust_score(null, $1) t",
        [b2bOrgId]
      )
    )[0].t;
    expect(after.sufficient_data).toBe(true);
    expect(after.completed_orders).toBe(3);
    expect(after.verified_org).toBe(true);
    expect(after.avg_rating).toBe(5);
    expect(after.score).toBe(100);
  });
});
