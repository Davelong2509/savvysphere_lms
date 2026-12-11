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
