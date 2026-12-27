/**
 * requireUser(): the check every protected page and action calls.
 * It verifies the login token and, when 2FA is required by the config,
 * insists on a finished 2FA (aal2); otherwise it redirects. Returns only what the app needs.
 */
import "server-only";
import { redirect } from "next/navigation";
import { appConfig } from "@/config/app.config";
import { cameFromRecentEmailLink } from "@/lib/auth/account-forms";
import { ROUTES } from "@/lib/auth/routes";
import { createSupabaseServerClient } from "@/server/supabase/server-client";

export type CurrentUser = { id: string; email: string };

export async function requireUser(): Promise<CurrentUser> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims) redirect(ROUTES.login);
  if (appConfig.auth.requireMfa && claims.aal !== "aal2") redirect(ROUTES.mfaVerify);
  return { id: claims.sub, email: String(claims.email ?? "") };
}

/** L6 M3: did this login come from a reset-email link opened in the last auth.resetWindowMin minutes? */
export async function cameFromFreshResetLink(): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  return cameFromRecentEmailLink(data?.claims?.amr, Math.floor(Date.now() / 1000), appConfig.auth.resetWindowMin);
}
