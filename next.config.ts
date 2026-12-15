import type { NextConfig } from "next";
import { appConfig } from "./src/config/app.config";
import { baseSecurityHeaders, staticFilesCsp } from "./src/lib/security/headers";

const isProd = process.env.NODE_ENV === "production";

const nextConfig: NextConfig = {
  /* config options here */
  // Off on purpose: authenticated pages are rendered fresh on every request and never
  // cached, so no user or patient data can end up in a server or prefetch cache.
  cacheComponents: false,
  // Phone testing over home Wi-Fi (`npm run dev:lan`): the dev server must accept pages
  // opened at the Mac's local address. Private network ranges and *.local names only.
  allowedDevOrigins: ["10.*.*.*", "192.168.*.*", "172.*.*.*", "*.local"],
  // Security headers (src/lib/security/headers.ts). The page CSP (with a fresh nonce) is set by
  // src/proxy.ts; here only the files the proxy skips get theirs.
  async headers() {
    return [
      { source: "/:path*", headers: baseSecurityHeaders({ isProd, hstsMaxAgeSec: appConfig.security.hstsMaxAgeSec }) },
      ...["/pwa/:path*", "/sw.js", "/manifest.webmanifest"].map((source) => ({
        source,
        headers: [{ key: "Content-Security-Policy", value: staticFilesCsp() }],
      })),
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
