import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  experimental: {
    serverActions: {
      bodySizeLimit: "50mb"
    },
    // Proxy buffers matching request bodies so the Server Action can read them.
    // Keep this aligned with the Server Actions limit for the controlled admin media form.
    proxyClientMaxBodySize: "50mb"
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "**.supabase.co", pathname: "/storage/v1/object/**" }
    ],
    formats: ["image/webp"],
    minimumCacheTTL: 3600,
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    imageSizes: [32, 48, 64, 96, 128, 256]
  }
};

export default nextConfig;
