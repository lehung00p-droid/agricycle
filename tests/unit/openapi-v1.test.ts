import { describe, expect, it } from "vitest";
import { buildOpenApiSpec } from "@/modules/openapi/envelope";

describe("Open API v1 specification", () => {
  it("generates a valid OpenAPI 3.1.0 document covering all public read-only endpoints", () => {
    const spec = buildOpenApiSpec("https://agricycle-vn.vercel.app/");
    expect(spec.openapi).toBe("3.1.0");
    expect(spec.servers[0].url).toBe("https://agricycle-vn.vercel.app/api/v1");
    expect(Object.keys(spec.paths)).toEqual([
      "/categories",
      "/listings",
      "/impact",
      "/passport/{batchCode}",
    ]);
  });
});
