import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { cn } from "@/lib/utils";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { getSiteUrl } from "@/lib/env";

const geistSans = localFont({
  src: "./fonts/GeistVF.woff",
  variable: "--font-geist-sans",
  weight: "100 900",
});
const geistMono = localFont({
  src: "./fonts/GeistMonoVF.woff",
  variable: "--font-geist-mono",
  weight: "100 900",
});

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  title: { default: "AgriCycle – Sàn giao dịch phụ phẩm nông nghiệp", template: "%s | AgriCycle" },
  description:
    "Kết nối nông dân và người mua phụ phẩm nông nghiệp (rơm rạ, trấu, bã cà phê, phân chuồng…), minh bạch ước tính giảm phát thải CO₂e.",
  applicationName: "AgriCycle",
  manifest: "/manifest.webmanifest",
  openGraph: { type: "website", siteName: "AgriCycle", locale: "vi_VN" },
};

export const viewport: Viewport = {
  themeColor: "#2f8f4e",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi">
      <body className={cn("flex min-h-screen flex-col font-sans antialiased", geistSans.variable, geistMono.variable)}>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-background focus:px-3 focus:py-2"
        >
          Bỏ qua điều hướng
        </a>
        <SiteHeader />
        <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
