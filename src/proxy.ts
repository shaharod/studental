/**
 * Runs before every page request (Next.js "proxy", formerly "middleware").
 *
 *  1. Refreshes the login session cookies.
 *  2. Logs the user out after the configured idle time.
 *  3. Sends people to the right place: login, 2FA setup, 2FA code, or the app.
 *  4. Tells the browser never to cache any response.
 *  5. Security: a fresh CSP nonce for every page (src/lib/security/headers.ts). Headers only,
 *     never a cookie: a cookie set on a server action makes Next.js redraw the whole page.
 *
 * This is only the first gate. The real protection is in the database (RLS)
 * and in requireUser() on every protected page.
 */
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { appConfig } from "@/config/app.config";
import { idleCookieAction, isIdleExpired, isPublicPath, redirectFor, ROUTES, sessionStateFrom, type SessionState } from "@/lib/auth/routes";
import { BOOKING_PATH_PREFIX } from "@/lib/app-routes";
import { AUTH_COOKIE_OPTIONS } from "@/lib/auth/cookie-options";
import { publicEnv } from "@/lib/env-public";
import { buildCsp, makeNonce } from "@/lib/security/headers";
import { tokenFromJoinPath, withJoinParam } from "@/lib/partners/invite";

const IDLE_COOKIE = "sd_last_activity";
/** Browsers keep a cookie at most ~400 days; longer than any idle timeout. */
const IDLE_COOKIE_MAX_AGE_SEC = 400 * 24 * 60 * 60;

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const csp = pageCsp(path, request.nextUrl);
  // Next.js reads the nonce from the request's CSP header and puts it on its own scripts;
  // x-nonce is for pages that load a script themselves (the Turnstile widget).
  const forward = () => {
    const headers = new Headers(request.headers); // includes cookies refreshed below
    headers.set("content-security-policy", csp.value);
    headers.set("x-nonce", csp.nonce);
    return NextResponse.next({ request: { headers } });
  };
  // Public pages (a patient's booking link) need no login: no session refresh, no idle logout,
  // no cookies of any kind. Only the security headers.
  if (isPublicPath(path)) return finish(forward(), "keep", Date.now(), csp.value);

  let response = forward();

  const supabase = createServerClient(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookieOptions: AUTH_COOKIE_OPTIONS,
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (toSet, headers) => {
          for (const { name, value } of toSet) request.cookies.set(name, value);
          response = forward();
          for (const { name, value, options } of toSet) response.cookies.set(name, value, options);
          for (const [key, value] of Object.entries(headers ?? {})) response.headers.set(key, value);
        },
      },
    },
  );

  // getClaims() verifies the login token's signature. Never trust a cookie unchecked.
  const { data } = await supabase.auth.getClaims();
  let loggedIn = Boolean(data?.claims);
  const now = Date.now();

  // Idle timeout.
  const lastActivity = Number(request.cookies.get(IDLE_COOKIE)?.value ?? NaN);
  // A server action (a POST from a button, not a page load) carries this header.
  const isServerAction = request.headers.has("next-action");
  const idle = (loggedInNow: boolean) =>
    idleCookieAction({
      loggedIn: loggedInNow,
      isServerAction,
      lastActivityMs: Number.isNaN(lastActivity) ? null : lastActivity,
      nowMs: now,
      timeoutMin: appConfig.auth.idleTimeoutMin,
      touchMin: appConfig.auth.idleTouchMin,
    });
  if (loggedIn && isIdleExpired(Number.isNaN(lastActivity) ? null : lastActivity, now, appConfig.auth.idleTimeoutMin)) {
    await supabase.auth.signOut({ scope: "local" });
    loggedIn = false;
    const url = new URL(ROUTES.login, request.url);
    url.searchParams.set("reason", "idle");
    return finish(redirectKeepingCookies(url, response), idle(false), now, csp.value);
  }

  let state: SessionState = "anonymous";
  if (loggedIn) {
    const { requireMfa } = appConfig.auth;
    const { data: aal } = requireMfa ? await supabase.auth.mfa.getAuthenticatorAssuranceLevel() : { data: null };
    state = sessionStateFrom(true, aal?.currentLevel ?? null, aal?.nextLevel ?? null, requireMfa);
  }

  let target = redirectFor(path, state);
  // An invite link opened while logged out: log in (or sign up), then come back to it.
  if (target === ROUTES.login) target = withJoinParam(ROUTES.login, tokenFromJoinPath(path));
  if (target && target !== path) {
    return finish(redirectKeepingCookies(new URL(target, request.url), response), idle(loggedIn), now, csp.value);
  }
  return finish(response, idle(loggedIn), now, csp.value);
}

/** A redirect that keeps any refreshed session cookies. */
function redirectKeepingCookies(url: URL, from: NextResponse): NextResponse {
  const redirect = NextResponse.redirect(url);
  for (const cookie of from.cookies.getAll()) redirect.cookies.set(cookie);
  return redirect;
}

/** This computer, asked for directly (a built app tested on the Mac). */
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** This request's CSP. The Turnstile widget's origin is allowed only on the public booking page. */
function pageCsp(path: string, url: URL): { nonce: string; value: string } {
  const nonce = makeNonce();
  const turnstileOrigin =
    appConfig.security.turnstileOn && path.startsWith(BOOKING_PATH_PREFIX)
      ? new URL(appConfig.security.turnstile.scriptUrl).origin
      : null;
  const localHttp = url.protocol === "http:" && LOCAL_HOSTS.has(url.hostname);
  return { nonce, value: buildCsp({ nonce, isDev: process.env.NODE_ENV === "development", localHttp, turnstileOrigin }) };
}

function finish(response: NextResponse, idleCookie: "set" | "delete" | "keep", now: number, csp: string): NextResponse {
  if (idleCookie === "set") {
    response.cookies.set(IDLE_COOKIE, String(now), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      // Kept across browser restarts (an installed iPhone app drops cookies without an age), so
      // the time of the last activity survives until idle logout can act on it.
      maxAge: IDLE_COOKIE_MAX_AGE_SEC,
    });
  } else if (idleCookie === "delete") {
    response.cookies.delete(IDLE_COOKIE);
  }
  response.headers.set("Cache-Control", "no-store, max-age=0");
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  // Every path except Next.js build files, static assets and the installable-app files
  // (src/lib/pwa/paths.ts: phones fetch those without a login). Must be written out here;
  // a test checks it against PWA_PATHS.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|pwa/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
