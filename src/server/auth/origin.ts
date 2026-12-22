/**
 * This site's address ("https://studental.vercel.app", "http://localhost:3000"), for links in
 * emails. Online: Vercel's production address. Locally: from the request (the host the person used),
 * so phone tests over Wi-Fi get working links.
 */
import "server-only";
import { headers } from "next/headers";

export async function siteOrigin(): Promise<string> {
  // Online (Vercel production): always the real address, never what a request claims its host is.
  const production = process.env.VERCEL_ENV === "production" ? process.env.VERCEL_PROJECT_PRODUCTION_URL : undefined;
  if (production) return `https://${production}`;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) ? "http" : "https");
  return `${proto.split(",")[0].trim()}://${host.split(",")[0].trim()}`;
}
