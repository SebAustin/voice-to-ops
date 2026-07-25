import type { NextConfig } from "next";

/**
 * Minimal security header set (PLAN.md §10 — "a basic `next.config.ts` header
 * set is included anyway — it is three lines"). Authn/authz, CSRF and rate
 * limiting are explicitly out of scope for this throwaway prototype (NG-1).
 */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
