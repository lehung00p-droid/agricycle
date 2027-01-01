import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/env";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/api/",
        "/admin",
        "/checkout",
        "/cart",
        "/profile",
        "/dashboard",
        "/farmer",
        "/rfq",
        "/messages",
        "/notifications",
        "/payment",
        "/auth",
      ],
    },
    sitemap: `${getSiteUrl()}/sitemap.xml`,
  };
}
