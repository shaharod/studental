/**
 * Security headers (M2-F, F5): what the browser is told about every page of the app.
 *
 *  - Content-Security-Policy (CSP): which scripts, styles, pictures and frames a page may load.
 *    App pages get a fresh random "nonce" on every request (src/proxy.ts): only scripts that carry
 *    it run, so text injected into a page can't run as code. Next.js adds the nonce to its own
 *    scripts by itself (it reads it from the request's CSP header). This needs every page to be
 *    rendered per request, never at build time (the root layout makes sure).
 *  - The rest (next.config.ts, every response): no framing by other sites, no guessing of file
 *    types, no Referer sent to other sites (a booking link's code is in its address), HTTPS only
 *    (production), and no camera / microphone / location for anyone.
 *
 * Pure functions (no Next.js imports), so they can be tested and used by both next.config.ts and
 * the proxy.
 */
import { createHash } from "node:crypto";

export type CspOptions = {
  /** Fresh per request (makeNonce). */
  nonce: string;
  /** `next dev`: React needs eval for its error overlay; the hot-reload socket is ws://. */
  isDev: boolean;
  /**
   * The page was asked for over plain http on this computer (a built app on http://localhost).
   * No https upgrade then: Safari-type (WebKit) browsers would ask for https://localhost and get
   * no styles or scripts. Chrome already skips localhost by itself.
   */
  localHttp: boolean;
  /** Origin of the Turnstile widget (scripts + its frame) on pages that show it, else null. */
  turnstileOrigin: string | null;
};

/** One CSP header value from a list of directives. */
function join(directives: (string | false)[]): string {
  return directives.filter(Boolean).join("; ");
}

/** The CSP for app pages (everything the proxy runs on). */
export function buildCsp({ nonce, isDev, localHttp, turnstileOrigin }: CspOptions): string {
  const turnstile = turnstileOrigin ? ` ${turnstileOrigin}` : "";
  return join([
    "default-src 'self'",
    // 'strict-dynamic': a script with the nonce may load further scripts (Next.js code chunks,
    // the Turnstile script). The host after it only matters to old browsers that ignore it.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${turnstile}${isDev ? " 'unsafe-eval'" : ""}`,
    // Inline styles stay allowed: React style={…} attributes and FullCalendar set them all the
    // time, and they can't carry a nonce. A style can't run code.
    "style-src 'self' 'unsafe-inline'",
    // blob: and data: for pictures made in the browser.
    "img-src 'self' blob: data:",
    // data: for FullCalendar's arrow icons (a small font inside its stylesheet).
    "font-src 'self' data:",
    // The browser talks only to our own server (never to Supabase directly).
    `connect-src 'self'${isDev ? " ws: wss:" : ""}`,
    `frame-src ${turnstileOrigin ?? "'none'"}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    // Not in dev: phone testing runs over plain http on the home Wi-Fi. Not on http://localhost.
    !isDev && !localHttp && "upgrade-insecure-requests",
  ]);
}

/**
 * The offline page's only script: its "Try again" button (src/app/pwa/offline/route.ts,
 * `onclick="location.reload()"`). A test checks the page still says exactly this.
 */
export const OFFLINE_RETRY_HANDLER = "location.reload()";

function sha256Source(text: string): string {
  return `'sha256-${createHash("sha256").update(text, "utf8").digest("base64")}'`;
}

/**
 * The CSP for the installable-app files the proxy skips (offline page, service worker, manifest,
 * icons). They are made once at build time, so no nonce: the offline page may run exactly its
 * one button handler (by its hash) and use its inline style; nothing else.
 */
export function staticFilesCsp(): string {
  return join([
    "default-src 'self'",
    `script-src 'self' 'unsafe-hashes' ${sha256Source(OFFLINE_RETRY_HANDLER)}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ]);
}

/** Headers for every response (next.config.ts). HSTS only in production (HTTPS). */
export function baseSecurityHeaders({ isProd, hstsMaxAgeSec }: { isProd: boolean; hstsMaxAgeSec: number }) {
  const headers: { key: string; value: string }[] = [
    { key: "X-Content-Type-Options", value: "nosniff" },
    // same-origin, not no-referrer: with no-referrer Safari sends "Origin: null" on a form POST made before
    // the page's code loads, and Next.js refuses the action. Other sites still get no Referer at all.
    { key: "Referrer-Policy", value: "same-origin" },
    // Old-browser twin of CSP frame-ancestors 'none'.
    { key: "X-Frame-Options", value: "DENY" },
    // A page opened from ours (e.g. WhatsApp) can't reach back into our window.
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    {
      key: "Permissions-Policy",
      value: [
        "camera=()",
        "microphone=()",
        "geolocation=()",
        "payment=()",
        "usb=()",
        "serial=()",
        "hid=()",
        "bluetooth=()",
        "midi=()",
        "display-capture=()",
        "accelerometer=()",
        "gyroscope=()",
        "magnetometer=()",
        "browsing-topics=()",
      ].join(", "),
    },
  ];
  if (isProd) {
    headers.push({ key: "Strict-Transport-Security", value: `max-age=${hstsMaxAgeSec}; includeSubDomains` });
  }
  return headers;
}

/** A fresh, unguessable value for one response (16 random bytes, base64). */
export function makeNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes));
}
