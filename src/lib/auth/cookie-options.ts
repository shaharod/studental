/**
 * L6 L2: the login cookies. httpOnly = page scripts can't read them (the browser never talks to
 * Supabase itself, so nothing on the page needs them). Secure (https only) on Vercel; not on the
 * Mac, where the app also runs on plain http (phone over Wi-Fi, local builds in Safari).
 */
export const AUTH_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.VERCEL === "1",
  path: "/",
} as const;
