"use server";
/**
 * Passkey login and the passkey list (Revision 4 step 2): Supabase's own passkeys, called from
 * OUR server only (the browser never talks to Supabase; it only runs navigator.credentials).
 *
 * Log in:   startPasskeyLogin() → runPasskeyGet(options) → finishPasskeyLogin(challengeId, credential, joinToken)
 *           (finish redirects into the app on success; returns an error otherwise)
 * Add one:  startAddPasskey()   → runPasskeyCreate(options) → finishAddPasskey(challengeId, credential, name)
 *
 * Only APPROVED passkeys log in: ones added here, from a full login (migration 32). Supabase can
 * be reached directly, so someone with only the password could register a passkey there; that
 * one is never approved, is refused at login and disappears from the list.
 */
import { redirect } from "next/navigation";
import { getT } from "@/lib/i18n/server";
import { appConfig } from "@/config/app.config";
import type { MyPasskey, PasskeyCredentialJson, PasskeyResult, PasskeyStart } from "@/lib/auth/passkey-types";
import { ROUTES } from "@/lib/auth/routes";
import { isInviteToken, joinRoute } from "@/lib/partners/invite";
import { auditEvent } from "@/server/admin/audit";
import { createAdminClient } from "@/server/admin/supabase-admin";
import { currentLoginSession, markFullyLoggedIn } from "@/server/auth/full-login";
import { loginFinished } from "@/server/auth/login-finished";
import { requireUser } from "@/server/auth/session";
import { createSupabaseServerClient } from "@/server/supabase/server-client";


type Json = Record<string, unknown>;

/** The browser's credential id, only when it is consistent (id = rawId), so the check below is about the key that signed. */
function credentialId(credential: PasskeyCredentialJson): string | null {
  const id = credential?.id;
  if (typeof id !== "string" || id !== credential.rawId) return null;
  return /^[A-Za-z0-9_-]{16,1400}$/.test(id) ? id : null;
}

/** "iPhone" → "iPhone"; trims, removes control characters, cuts to nameMaxLength. null = empty. */
function cleanName(name: unknown): string | null {
  if (typeof name !== "string") return null;
  const clean = name.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, appConfig.auth.passkey.nameMaxLength);
  return clean || null;
}

// ---------------------------------------------------------------------------
// Log in with a passkey
// ---------------------------------------------------------------------------
export async function startPasskeyLogin(): Promise<PasskeyStart> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.passkey.startAuthentication();
  if (error || !data) return { ok: false, error: (await getT()).errors.passkeyTryAgain };
  return { ok: true, challengeId: data.challenge_id, options: data.options as unknown as Json };
}

/** On success: redirect (Home with the welcome message, or the invite link joinToken came from). */
export async function finishPasskeyLogin(
  challengeId: string,
  credential: PasskeyCredentialJson,
  joinToken?: string,
): Promise<PasskeyResult> {
  const id = credentialId(credential);
  if (typeof challengeId !== "string" || !id) return { ok: false, error: (await getT()).errors.passkeyTryAgain };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.passkey.verifyAuthentication({
    challengeId,
    credential: credential as never,
  });
  if (error || !data?.session || !data.user) {
    await auditEvent("login_failed", { extra: { step: "passkey" } });
    return { ok: false, error: error?.code === "webauthn_challenge_expired" ? (await getT()).errors.passkeyTryAgain : (await getT()).errors.passkeyNotSetUp };
  }

  const session = await currentLoginSession(supabase);
  const { data: approved } = await createAdminClient().rpc("passkey_approved_id", {
    p_user: data.user.id,
    p_credential: id,
  });
  if (!session || !approved) {
    // A passkey made outside the app (or a broken session): no login.
    await supabase.auth.signOut({ scope: "local" });
    await auditEvent("login_failed", { userId: data.user.id, extra: { step: "passkey", reason: "not_approved" } });
    return { ok: false, error: (await getT()).errors.passkeyNotSetUp };
  }

  await markFullyLoggedIn(supabase, session, "passkey");
  await loginFinished(session.userId, session.email, data.user.user_metadata, "passkey");
  redirect(isInviteToken(joinToken) ? joinRoute(joinToken) : ROUTES.homeAfterPasskeyLogin);
}

// ---------------------------------------------------------------------------
// My passkeys (fully logged in only)
// ---------------------------------------------------------------------------
export async function startAddPasskey(): Promise<PasskeyStart> {
  await requireUser();
  const supabase = await createSupabaseServerClient();
  if ((await listMyPasskeys()).length >= appConfig.auth.passkey.maxPerUser) {
    return { ok: false, error: (await getT()).errors.passkeysMax(appConfig.auth.passkey.maxPerUser) };
  }
  const { data, error } = await supabase.auth.passkey.startRegistration();
  if (error || !data) return { ok: false, error: (await getT()).errors.passkeyTryAgain };
  return { ok: true, challengeId: data.challenge_id, options: data.options as unknown as Json };
}

/** name: e.g. "iPhone" (the screens suggest one from the browser; ≤ auth.passkey.nameMaxLength). */
export async function finishAddPasskey(
  challengeId: string,
  credential: PasskeyCredentialJson,
  name: string,
): Promise<PasskeyResult> {
  const user = await requireUser();
  const id = credentialId(credential);
  if (typeof challengeId !== "string" || !id) return { ok: false, error: (await getT()).errors.passkeyTryAgain };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.passkey.verifyRegistration({ challengeId, credential: credential as never });
  if (error || !data) return { ok: false, error: (await getT()).errors.passkeyTryAgain };

  const { data: ok, error: approveError } = await createAdminClient().rpc("passkey_approve", {
    p_user: user.id,
    p_passkey: data.id,
    p_credential: id,
    p_max: appConfig.auth.passkey.maxPerUser,
  });
  if (approveError || ok !== true) {
    await supabase.auth.passkey.delete({ passkeyId: data.id });
    return { ok: false, error: (await getT()).errors.passkeysMax(appConfig.auth.passkey.maxPerUser) };
  }
  const clean = cleanName(name);
  if (clean) await supabase.auth.passkey.update({ passkeyId: data.id, friendlyName: clean });
  return { ok: true };
}

/** Newest first. Passkeys that weren't added through the app are removed here, never shown. */
export async function listMyPasskeys(): Promise<MyPasskey[]> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const [{ data, error }, { data: approvedIds, error: idsError }] = await Promise.all([
    supabase.auth.passkey.list(),
    createAdminClient().rpc("passkey_approved_ids", { p_user: user.id }),
  ]);
  if (error || idsError) throw new Error(`listing passkeys failed: ${(error ?? idsError)?.message}`);
  const approved = new Set<string>((approvedIds ?? []) as string[]);
  const mine: MyPasskey[] = [];
  for (const p of data ?? []) {
    if (!approved.has(p.id)) {
      await supabase.auth.passkey.delete({ passkeyId: p.id });
      continue;
    }
    mine.push({ id: p.id, name: p.friendly_name || "Passkey", createdAt: p.created_at, lastUsedAt: p.last_used_at ?? null });
  }
  return mine.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** How many passkeys I have (for Account Settings' list), or null if it can't be read now. */
export async function countMyPasskeys(): Promise<number | null> {
  const user = await requireUser();
  const { data, error } = await createAdminClient().rpc("passkey_approved_ids", { p_user: user.id });
  return error ? null : ((data ?? []) as string[]).length;
}

export async function renamePasskey(id: string, name: string): Promise<PasskeyResult> {
  await requireUser();
  const clean = cleanName(name);
  if (!clean) return { ok: false, error: (await getT()).errors.enterName };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.passkey.update({ passkeyId: String(id), friendlyName: clean });
  return error ? { ok: false, error: (await getT()).errors.passkeyTryAgain } : { ok: true };
}

export async function deletePasskey(id: string): Promise<PasskeyResult> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.passkey.delete({ passkeyId: String(id) });
  if (error) return { ok: false, error: (await getT()).errors.passkeyTryAgain };
  await createAdminClient().rpc("passkey_forget", { p_user: user.id, p_passkey: String(id) });
  return { ok: true };
}

