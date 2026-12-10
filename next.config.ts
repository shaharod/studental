import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Off on purpose: authenticated pages are rendered fresh on every request and never
  // cached, so no user or patient data can end up in a server or prefetch cache.
  cacheComponents: false,
  // Phone testing over home Wi-Fi (`npm run dev:lan`): the dev server must accept pages
  // opened at the Mac's local address. Private network ranges and *.local names only.
  allowedDevOrigins: ["10.*.*.*", "192.168.*.*", "172.*.*.*", "*.local"],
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
