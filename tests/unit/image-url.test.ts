import { describe, expect, it } from "vitest";
import { publicImageUrl } from "../../src/lib/queries";

describe("publicImageUrl", () => {
  it("passes through safe static /images paths and rejects traversal attempts", () => {
    expect(publicImageUrl("/harvest.webp")).toBe("/harvest.webp");
    expect(publicImageUrl("/images/mango/vo-xoai-tuoi.jpg")).toBe("/images/mango/vo-xoai-tuoi.jpg");
    expect(publicImageUrl("/images/mango/hat-xoai-kho.png")).toBe("/images/mango/hat-xoai-kho.png");
    expect(publicImageUrl("/images/../secret.png")).not.toBe("/images/../secret.png");
    expect(publicImageUrl("https://example.com/a.jpg")).toBe("https://example.com/a.jpg");
    expect(publicImageUrl(null)).toBeNull();
  });
});
