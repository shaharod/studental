// The offline helper script, served at /sw.js. Content: src/lib/pwa/service-worker.ts
import { appConfig } from "@/config/app.config";
import { APP_ROUTES, CALENDAR_FOCUS, INBOX_PARAM, INBOX_QUERY, inboxRoute } from "@/lib/app-routes";
import { ROUTES, WELCOME_PARAM } from "@/lib/auth/routes";
import { PUSH_RENEW_PATH } from "@/lib/push/types";
import { iconPath, PWA_PATHS } from "@/lib/pwa/paths";
import { buildServiceWorker } from "@/lib/pwa/service-worker";

// A new deployment = new storage names, so phones drop the old app files and page copies.
// (Vercel sets these. Locally: the build's time, so an older local build's saved files on the same
// address are dropped too; before, every local build shared the name "local" and kept them.)
const version = process.env.VERCEL_DEPLOYMENT_ID ?? process.env.VERCEL_GIT_COMMIT_SHA ?? `local-${Date.now()}`;

// Made once at build time (the same for everyone; no user data).
export const dynamic = "force-static";

export function GET() {
  const { cachePrefix } = appConfig.pwa;
  const { pageCachePrefix, serverTimeoutMs, localDbName } = appConfig.offline;
  const script = buildServiceWorker({
    cacheName: `${cachePrefix}-${version}`,
    cachePrefix,
    precache: [PWA_PATHS.offline, PWA_PATHS.notSaved, PWA_PATHS.notSavedScript],
    offlinePath: PWA_PATHS.offline,
    notSavedPath: PWA_PATHS.notSaved,
    pageCacheName: `${pageCachePrefix}-${version}`,
    pageCachePrefix,
    // The logged-in app pages kept for offline (each patient's and course's page once opened).
    pagePaths: [APP_ROUTES.home, APP_ROUTES.calendar, APP_ROUTES.patients, APP_ROUTES.courses, APP_ROUTES.inbox],
    pagePrefixes: [`${APP_ROUTES.patients}/`, `${APP_ROUTES.courses}/`],
    // One-off states (the welcome message, an appointment opened from a patient's page, an old
    // ?inbox= notification address, an Inbox view / open message): not kept. Copies are keyed by the
    // path alone, so /inbox?view=…&open=… offline shows the plain saved /inbox, which reads the
    // address itself.
    skipSaveParams: [WELCOME_PARAM, INBOX_PARAM, ...Object.values(CALENDAR_FOCUS), ...Object.values(INBOX_QUERY)],
    loginPath: ROUTES.login,
    timeoutMs: serverTimeoutMs,
    localDbName,
    // Push notifications (N1): the app icon in the notification; a tap opens the Inbox.
    notificationIcon: iconPath(String(appConfig.pwa.iconSizes[0])),
    inboxPath: inboxRoute(),
    renewPath: PUSH_RENEW_PATH,
  });
  return new Response(script, {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      // The browser must always check for a newer helper.
      "Cache-Control": "no-cache, no-store, must-revalidate",
    },
  });
}
