import { cookies } from "next/headers";
import { i18n } from "@/lib/i18n/server";
import { LocaleProvider } from "@/lib/i18n/client";
import { ToastProvider } from "@/components/ui/toast";
import { Workspace } from "@/components/domain/workspace";
import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { cn } from "@/lib/utils";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { PwaOfflineBanner } from "@/components/pwa-offline-banner";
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
    "Kết nối nhà vườn và người thu mua phụ phẩm xoài Cam Lâm (vỏ xoài, hạt xoài, cành tỉa, lá và bã xoài), minh bạch ước tính giảm phát thải CO₂e.",
  applicationName: "AgriCycle",
  manifest: "/manifest.webmanifest",
  openGraph: { type: "website", siteName: "AgriCycle", locale: "vi_VN" },
};

export const viewport: Viewport = {
  themeColor: "#153e35",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const {locale,t}=await i18n();
  const dark=(await cookies()).get("agri-theme")?.value==="dark";
  return (
    <html lang={locale} className={dark?"dark":undefined}>
      <body className={cn("flex min-h-screen flex-col font-sans antialiased", geistSans.variable, geistMono.variable)}>
        <LocaleProvider value={locale}><ToastProvider>
        <a
          href="#main"
          className="skip-link"
        >
          {t("Bỏ qua điều hướng")}
        </a>
        <SiteHeader dark={dark}/>
        <PwaOfflineBanner />
        <main id="main" className="shell page flex-1">
          <Workspace>{children}</Workspace>
        </main>
        <SiteFooter />
        </ToastProvider></LocaleProvider>
      </body>
    </html>
  );
}
