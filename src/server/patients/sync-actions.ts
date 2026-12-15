"use server";
/**
 * Server actions for syncing patient names between MY devices (Revision 3).
 *
 * PRIVACY: these only ever receive LOCKED text (made in the browser with the owner's
 * recovery key, see lib/patients/sync-crypto.ts). The server has no key and can't read it.
 * Every write goes through the database functions in migration 7, which allow only
 * the patient's owner.
 */
import { z } from "@/lib/zod";
import { appConfig } from "@/config/app.config";
import type { ActionResult } from "@/lib/calendar/types";
import { requireUser } from "@/server/auth/session";
import { createSupabaseServerClient } from "@/server/supabase/server-client";

/** Locked text as made by sync-crypto: "v1.<iv>.<sealed>", base64 parts. */
const locked = z
  .string()
  .max(appConfig.patients.lockedMaxChars)
  .regex(/^v1\.[A-Za-z0-9+/=]+\.[A-Za-z0-9+/=]+$/);
const lockedRows = z.array(z.object({ patientId: z.uuid(), locked })).max(1000);

const FAILED = "Couldn't reach the server. Your names are still saved on this device; try again later.";

export type SyncState = { on: false } | { on: true; keyCheck: string };
/** One patient's locked details, with the patient's code (codes aren't locked). */
export type LockedRow = { patientId: string; code: string; locked: string };

/** Is sync on for my account? If so, the key check (to test a key against). */
export async function getPatientSync(): Promise<ActionResult<SyncState>> {
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("patient_sync").select("key_check").maybeSingle();
  if (error) return { ok: false, error: FAILED };
  return { ok: true, data: data ? { on: true, keyCheck: data.key_check as string } : { on: false } };
}

/** Turn sync on for my account, with the key check made from my new recovery key. */
export async function startPatientSync(keyCheck: string): Promise<ActionResult> {
  if (!locked.safeParse(keyCheck).success) return { ok: false, error: FAILED };
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("start_patient_sync", { p_key_check: keyCheck });
  if (error?.code === "23505") {
    return { ok: false, error: "Sync is already on for your account (turned on on another device)." };
  }
  if (error) {
    console.error("start_patient_sync failed", error.code, error.message);
    return { ok: false, error: FAILED };
  }
  return { ok: true, data: null };
}

/**
 * Save the locked details of some of MY patients (adds or replaces). A patient the server
 * doesn't let me save (not mine, or no longer in my workspace) is skipped, so one leftover
 * can't stop the rest.
 */
export async function savePatientDetails(rows: { patientId: string; locked: string }[]): Promise<ActionResult> {
  const parsed = lockedRows.safeParse(rows);
  if (!parsed.success) return { ok: false, error: FAILED };
  await requireUser();
  const supabase = await createSupabaseServerClient();
  for (const r of parsed.data) {
    const { error } = await supabase.rpc("save_patient_details", { p_patient_id: r.patientId, p_locked: r.locked });
    if (error?.code === "42501") continue; // not one of my current patients: skip it
    if (error) {
      console.error("save_patient_details failed", error.code, error.message); // codes only, never names
      return { ok: false, error: FAILED };
    }
  }
  return { ok: true, data: null };
}

/** Remove the locked details of one of MY patients. */
export async function removePatientDetails(patientId: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(patientId).success) return { ok: false, error: FAILED };
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("remove_patient_details", { p_patient_id: patientId });
  if (error) return { ok: false, error: FAILED };
  return { ok: true, data: null };
}

/** All my locked details (still locked: the browser unlocks them). */
export async function listPatientDetails(): Promise<ActionResult<LockedRow[]>> {
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("patient_details").select("patient_id, locked, patients(code)");
  if (error) return { ok: false, error: FAILED };
  return {
    ok: true,
    data: (data ?? []).map((r) => ({
      patientId: r.patient_id as string,
      code: (r.patients as unknown as { code: string } | null)?.code ?? "",
      locked: r.locked as string,
    })),
  };
}
