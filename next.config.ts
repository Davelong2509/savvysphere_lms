import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
  serverExternalPackages: ["pdfkit"],
  outputFileTracingIncludes: { "/api/certificates/*": ["./assets/certificates/Lato-Regular.ttf"] },
  poweredByHeader: false,
  devIndicators: false,
  agentRules: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "object-src 'none'; base-uri 'self'; frame-ancestors 'none'; frame-src 'self' https://player.mediadelivery.net" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
      { source: "/account/:path*", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
      { source: "/onboarding", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
      { source: "/sign-in", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
    ];
  },
};

export default nextConfig;
