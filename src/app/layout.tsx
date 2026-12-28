import type { Metadata, Viewport } from "next";
import { StoreHeader } from "@/components/store-header";
import { StoreFooter } from "@/components/store-footer";
import { NoticeRegion } from "@/components/notice-region";
import { SupportChatWidget } from "@/components/support-chat-widget";
import "./globals.css";
import "./auth-security.css";
import { getPublishedStorefrontContent } from "@/lib/storefront/content";
import { normalizeStoreNavigationConfig } from "@/lib/storefront/navigation";

export const metadata: Metadata = {
  title: { default: "Naffeez — Modern Menswear", template: "%s | Naffeez" },
  description: "Discover your style. Explore every detail. Shop with confidence.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://naffeezz.com"),
  applicationName: "Naffeez",
  robots: { index: true, follow: true }
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f5f5f5"
};

const themeBootstrap = `(() => {
  try {
    const saved = localStorage.getItem("naffeez-theme");
    const preference = saved === "dark" ? "dark" : "light";
    document.documentElement.dataset.theme = preference;
    document.documentElement.dataset.themePreference = preference;
  } catch {
    document.documentElement.dataset.theme = "light";
    document.documentElement.dataset.themePreference = "light";
  }
})();`;

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const [announcement, navigationSetting] = await Promise.all([
    getPublishedStorefrontContent("announcement", {
      text: "THE NAFFEEZ EDIT · MODERN MENSWEAR",
      enabled: true
    }),
    getPublishedStorefrontContent("store_navigation", {
      items: []
    })
  ]);
  const navigationConfig = normalizeStoreNavigationConfig(navigationSetting);
  const navigationItems = navigationConfig.items;
  const announcementText = announcement.enabled === false
    ? ""
    : typeof announcement.text === "string" && announcement.text.trim()
      ? announcement.text.trim().slice(0, 120)
      : "THE NAFFEEZ EDIT · MODERN MENSWEAR";

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font -- App Router root layout: this stylesheet is loaded globally for every route. */}
        <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Space+Grotesk:wght@400;500;600;700&display=swap" rel="stylesheet" />
        <script dangerouslySetInnerHTML={{ __html: themeBootstrap }} />
      </head>
      <body>
        <a className="skip-link" href="#main-content">Skip to content</a>
        <StoreHeader
          announcementText={announcementText}
          navigationItems={navigationItems}
          aiStyleStudioEnabled={navigationConfig.aiStyleStudioEnabled}
        />
        <main id="main-content">{children}</main>
        <StoreFooter />
        <NoticeRegion />
        <SupportChatWidget />
      </body>
    </html>
  );
}