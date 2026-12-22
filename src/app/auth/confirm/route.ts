/**
 * Where email links land (L2): sign-up confirmation, password reset, email change.
 * The address must match email.confirmPath in app.config.ts (a test checks it).
 *
 * Our email templates send ?token_hash=…&type=…; Supabase's default emails come back with ?code=….
 * Either way the person is logged in here, then sent on to one of our own pages only.
 */
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { afterEmailLink, emailLinkType } from "@/lib/auth/account-forms";
import { ROUTES } from "@/lib/auth/routes";
import { auditEvent } from "@/server/admin/audit";
import { createSupabaseServerClient } from "@/server/supabase/server-client";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const tokenHash = params.get("token_hash");
  const code = params.get("code");
  const type = emailLinkType(params.get("type"));
  const supabase = await createSupabaseServerClient();

  let ok = false;
  if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    ok = !error;
  } else if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    ok = !error;
  }

  if (ok && type === "email_change") {
    const { data } = await supabase.auth.getClaims();
    await auditEvent("email_change", { userId: data?.claims?.sub });
  }

  // redirect() (not a new response) keeps the login cookies set above.
  redirect(ok ? afterEmailLink(type, params.get("next")) : `${ROUTES.login}?reason=link`);
}
