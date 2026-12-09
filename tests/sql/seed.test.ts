import { describe, it, expect } from "vitest";
import { createDb, admin } from "./harness";

describe("seed.sql", () => {
  it("chạy được và idempotent", async () => {
    const db = await createDb({ seed: true });
    const q = async () => Number((await admin<{ n: string }>(db, `select count(*) n from public.categories`))[0].n);
    const n1 = await q();
    expect(n1).toBeGreaterThanOrEqual(5);
    const { readFileSync } = await import("node:fs");
    await db.exec(readFileSync("supabase/seed.sql", "utf8"));
    expect(await q()).toBe(n1);
    const l = await admin<{ n: string }>(db, `select count(*) n from public.listings`);
    expect(Number(l[0].n)).toBe(5);
    const a = await admin<{ role: string }>(db, `select role from public.users where id='00000000-0000-0000-0000-0000000000c1'`);
    expect(a[0].role).toBe("admin");
  });
});