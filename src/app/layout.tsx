import type { Metadata, Viewport } from "next";
import { DM_Sans, Plus_Jakarta_Sans, Space_Grotesk } from "next/font/google";
import { StoreHeader } from "@/components/store-header";
import { StoreFooter } from "@/components/store-footer";
import { NoticeRegion } from "@/components/notice-region";
import { SupportChatWidget } from "@/components/support-chat-widget";
import "./globals.css";
import { getPublishedStorefrontContent } from "@/lib/storefront/content";

const dmSans = DM_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700"], display: "swap", variable: "--font-dm-sans" });
const plusJakartaSans = Plus_Jakarta_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"], display: "swap", variable: "--font-plus-jakarta-sans" });
const spaceGrotesk = Space_Grotesk({ subsets: ["latin"], weight: ["400", "500", "600", "700"], display: "swap", variable: "--font-space-grotesk" });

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
  const announcement = await getPublishedStorefrontContent("announcement", {
    text: "THE NAFFEEZ EDIT · MODERN MENSWEAR",
    enabled: true
  });
  const announcementText = announcement.enabled === false
    ? ""
    : typeof announcement.text === "string" && announcement.text.trim()
      ? announcement.text.trim().slice(0, 120)
      : "THE NAFFEEZ EDIT · MODERN MENSWEAR";

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootstrap }} />
      </head>
      <body className={`${dmSans.variable} ${plusJakartaSans.variable} ${spaceGrotesk.variable}`}>
        <a className="skip-link" href="#main-content">Skip to content</a>
        <StoreHeader announcementText={announcementText} />
        <main id="main-content">{children}</main>
        <StoreFooter />
        <NoticeRegion />
        <SupportChatWidget />
      </body>
    </html>
  );
}