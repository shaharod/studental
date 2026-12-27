/**
 * L6 L1: a push address must belong to one of the browsers' push services (config
 * push.allowedHosts), so nobody can register their own server as "a device" and have ours POST to
 * it. The database checks the same (migration 30). Pure, tested in endpoint.test.ts.
 */
import { appConfig } from "@/config/app.config";
import { z } from "@/lib/zod";

export function isAllowedPushEndpoint(endpoint: string, hosts: readonly string[] = appConfig.push.allowedHosts): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password) return false;
  const host = url.hostname.toLowerCase();
  return hosts.some((h) => host === h || host.endsWith(`.${h}`));
}

/** A push address from the browser: https, not too long, at a real push service. */
export const pushEndpointSchema = z.url().startsWith("https://").max(2000).refine((e) => isAllowedPushEndpoint(e), "not a push service");
