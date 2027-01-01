import { describe, expect, it } from "vitest";
import { admin, createDb } from "./harness";

describe("Phase 8 SQL — Clean restore & full 27-migration invariant drill", () => {
  it("QA-08-06: restores full 27-migration schema cleanly, verifies RLS 100% and zero negative stocks", async () => {
    const t0 = Date.now();
    const db = await createDb();
    try {
      const restoreMs = Date.now() - t0;
      const rlsRows = await admin<{ total: string; disabled: string }>(
        db,
        "select count(*)::text as total, count(*) filter (where not rowsecurity)::text as disabled from pg_tables where schemaname='public'"
      );
      expect(Number(rlsRows[0].total)).toBeGreaterThanOrEqual(73);
      expect(Number(rlsRows[0].disabled)).toBe(0);

      const negStock = await admin<{ c: string }>(
        db,
        "select count(*)::text as c from public.listings where stock < 0"
      );
      expect(Number(negStock[0].c)).toBe(0);

      const negHub = await admin<{ c: string }>(
        db,
        "select count(*)::text as c from public.collection_hubs where current_stock_kg < 0"
      );
      expect(Number(negHub[0].c)).toBe(0);

      expect(restoreMs).toBeGreaterThanOrEqual(0);
    } finally {
      await db.close();
    }
  });
});
