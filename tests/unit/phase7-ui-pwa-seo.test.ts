import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import robots from "@/app/robots";
import manifest from "@/app/manifest";

const root = process.cwd();

describe("Phase 7 Unit — Mobile overflow CSS, reduced motion, privacy-safe PWA & SEO", () => {
  it("QA-07-01 & QA-07-07: fixes BUG-014 .ledger/.chip wrapping on mobile and respects prefers-reduced-motion", () => {
    const css = fs.readFileSync(path.join(root, "src/app/globals.css"), "utf8");
    expect(css).toContain(".ledger{grid-template-columns:minmax(0,1fr)");
    expect(css).toContain(".chip{max-width:100%;white-space:normal");
    expect(css).toContain("prefers-reduced-motion:reduce");
  });

  it("QA-07-06: service worker caches only public static assets and bypasses private/auth/API routes", () => {
    const sw = fs.readFileSync(path.join(root, "public/sw.js"), "utf8");
    for (const p of ["/api/", "/admin", "/profile", "/checkout", "/farmer", "/rfq", "/messages", "/auth"]) {
      expect(sw).toContain(`"${p}"`);
    }
    expect(sw).toContain('if (req.method !== "GET") return;');
    expect(sw).toContain("caches.delete");
  });

  it("QA-07-07: robots.ts disallows private routes and manifest.ts exports standalone PWA metadata", () => {
    const r = robots();
    const rules = Array.isArray(r.rules) ? r.rules[0] : r.rules;
    const disallow = Array.isArray(rules.disallow) ? rules.disallow : [rules.disallow];
    expect(disallow).toContain("/admin");
    expect(disallow).toContain("/rfq");
    expect(disallow).toContain("/messages");
    expect(disallow).toContain("/notifications");

    const m = manifest();
    expect(m.display).toBe("standalone");
    expect(m.lang).toBe("vi");
  });
});
