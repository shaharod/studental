/**
 * Delete My Account (L3): first `deleteAppData` (delete_my_account, migration 30: server only, so
 * nobody can skip the password check by calling it directly), then the login record; what is left
 * (profile, courses, consents, ...) goes with the login record by cascade, and past appointments a
 * partner owns keep "a former partner".
 *
 * Only ever called by the deleteMyAccount action, for the logged-in user's own id.
 */
import "server-only";
import { createAdminClient } from "./supabase-admin";

export async function deleteAuthUser(userId: string): Promise<boolean> {
  const { error } = await createAdminClient().auth.admin.deleteUser(userId);
  return !error;
}

/** The app's part of Delete My Account (delete_my_account, server only). Only after the password check. */
export async function deleteAppData(userId: string): Promise<boolean> {
  const { error } = await createAdminClient().rpc("delete_my_account", { p_user_id: userId });
  if (error) console.error("[delete account] delete_my_account failed:", error.message);
  return !error;
}
