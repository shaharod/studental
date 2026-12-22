/**
 * Delete My Account (L3), the last step: removes the login record with the admin API. The app's
 * data was already removed by `delete_my_account()` (migration 28) as the user; what is left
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
