/**
 * requireUser(): the check every protected page and action calls.
 * It verifies the login token and insists on a finished 2FA (aal2);
 * otherwise it redirects. Returns only what the app needs.
 */
import "server-only";
import { redirect } from "next/navigation";
import { ROUTES } from "@/lib/auth/routes";
import { createSupabaseServerClient } from "@/server/supabase/server-client";

export type CurrentUser = { id: string; email: string };

export async function requireUser(): Promise<CurrentUser> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims) redirect(ROUTES.login);
  if (claims.aal !== "aal2") redirect(ROUTES.mfaVerify);
  return { id: claims.sub, email: String(claims.email ?? "") };
}
