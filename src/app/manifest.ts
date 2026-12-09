import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "AgriCycle – Chợ phụ phẩm nông nghiệp",
    short_name: "AgriCycle",
    description: "Mua bán phụ phẩm nông nghiệp và theo dõi CO₂e giảm được.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#2e8b4e",
    lang: "vi",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
