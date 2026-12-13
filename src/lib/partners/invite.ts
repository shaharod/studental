/**
 * Invite links (M2-A): "Add a Partner" makes a one-time link, https://<app>/join/<token>.
 * The token is random (made by the database, 128 bits); the server keeps only its hash.
 * Pure functions, so they're easy to test.
 */

/** The page a link opens: /join/<token>. */
export const JOIN_PATH = "/join";

/** Web-address name that carries a token through login or sign-up (/login?join=<token>). */
export const JOIN_PARAM = "join";

/** What a token looks like (URL-safe letters, digits, - and _). */
const TOKEN = /^[A-Za-z0-9_-]{16,64}$/;

export function isInviteToken(text: unknown): text is string {
  return typeof text === "string" && TOKEN.test(text);
}

/** The link to send: this app's address + /join/<token>. */
export function inviteLink(origin: string, token: string): string {
  return `${origin.replace(/\/+$/, "")}${JOIN_PATH}/${token}`;
}

/** The join page for a token. */
export function joinRoute(token: string): string {
  return `${JOIN_PATH}/${token}`;
}

/**
 * The token inside what someone pasted: the whole link (any address, as long as the path
 * is /join/<token>), or the token alone. Null if it isn't one.
 */
export function tokenFromText(text: string): string | null {
  const t = text.trim();
  if (TOKEN.test(t)) return t;
  const match = t.match(new RegExp(`${JOIN_PATH}/([A-Za-z0-9_-]+)\\/?(?:[?#].*)?$`));
  return match && isInviteToken(match[1]) ? match[1] : null;
}

/** The token in a join page's path (/join/<token>), or null for any other path. */
export function tokenFromJoinPath(path: string): string | null {
  const match = path.match(new RegExp(`^${JOIN_PATH}/([^/]+)$`));
  return match && isInviteToken(match[1]) ? match[1] : null;
}

/** Login or sign-up, remembering the invite to come back to afterwards. */
export function withJoinParam(page: string, token: string | null): string {
  return token ? `${page}?${new URLSearchParams({ [JOIN_PARAM]: token })}` : page;
}

/** "14 minutes" / "1 minute" left until the link expires (rounded up), or null once expired. */
export function minutesLeft(expiresAtMs: number, nowMs: number): number | null {
  const ms = expiresAtMs - nowMs;
  return ms > 0 ? Math.ceil(ms / 60_000) : null;
}
