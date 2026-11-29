import type { Metadata, Viewport } from "next";
import { StoreHeader } from "@/components/store-header";
import { StoreFooter } from "@/components/store-footer";
import { NoticeRegion } from "@/components/notice-region";
import { SupportChatWidget } from "@/components/support-chat-widget";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Naffeez — Modern Menswear", template: "%s | Naffeez" },
  description: "Discover your style. Explore every detail. Shop with confidence.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://naffeez.com"),
  applicationName: "Naffeez",
  robots: { index: true, follow: true }
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#080808"
};

const themeBootstrap = `(() => {
  try {
    const saved = localStorage.getItem("naffeez-theme");
    const preference = saved === "dark" || saved === "system" ? saved : "light";
    const dark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    document.documentElement.dataset.theme = preference === "system" ? (dark ? "dark" : "light") : preference;
    document.documentElement.dataset.themePreference = preference;
  } catch {
    document.documentElement.dataset.theme = "light";
    document.documentElement.dataset.themePreference = "light";
  }
})();`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Jost:wght@400;500;600;700&display=swap" rel="stylesheet" />
        <script dangerouslySetInnerHTML={{ __html: themeBootstrap }} />
      </head>
      <body>
        <a className="skip-link" href="#main-content">Skip to content</a>
        <StoreHeader />
        <main id="main-content">{children}</main>
        <StoreFooter />
        <NoticeRegion />
        <SupportChatWidget />
      </body>
    </html>
  );
}