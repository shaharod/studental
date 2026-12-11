// The offline helper script, served at /sw.js. Content: src/lib/pwa/service-worker.ts
import { appConfig } from "@/config/app.config";
import { PWA_PATHS } from "@/lib/pwa/paths";
import { buildServiceWorker } from "@/lib/pwa/service-worker";

// A new deployment = a new storage name, so phones drop the old app files.
// (Vercel sets these; locally the name stays the same.)
const version = process.env.VERCEL_DEPLOYMENT_ID ?? process.env.VERCEL_GIT_COMMIT_SHA ?? "local";

// Made once at build time (the same for everyone; no user data).
export const dynamic = "force-static";

export function GET() {
  const { cachePrefix } = appConfig.pwa;
  const script = buildServiceWorker({
    cacheName: `${cachePrefix}-${version}`,
    cachePrefix,
    precache: [PWA_PATHS.offline],
    offlinePath: PWA_PATHS.offline,
  });
  return new Response(script, {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      // The browser must always check for a newer helper.
      "Cache-Control": "no-cache, no-store, must-revalidate",
    },
  });
}
