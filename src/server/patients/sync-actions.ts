"use server";
/**
 * Server actions for syncing patient names between MY devices (Revision 4).
 *
 * PRIVACY: these only ever receive LOCKED text (made in the browser with my data key, which
 * only my devices hold: see lib/devices/device-crypto.ts). The server can't read it.
 * Every write goes through the database functions (migrations 7 and 31), which allow only
 * the patient's owner, and only with my current key version.
 */
import { z } from "@/lib/zod";
import { getT } from "@/lib/i18n/server";
import { appConfig } from "@/config/app.config";
import type { ActionResult } from "@/lib/calendar/types";
import { KEY_CHANGED_ERROR } from "@/lib/devices/types";
import { requireUser } from "@/server/auth/session";
import { createSupabaseServerClient } from "@/server/supabase/server-client";

/** Locked text as made by sync-crypto: "v1.<iv>.<sealed>", base64 parts. */
const locked = z
  .string()
  .max(appConfig.patients.lockedMaxChars)
  .regex(/^v1\.[A-Za-z0-9+/=]+\.[A-Za-z0-9+/=]+$/);
const lockedRows = z.array(z.object({ patientId: z.uuid(), locked })).max(1000);

/** keyProof() from device-crypto: 32 bytes, base64url. */
const keyProof = z.string().regex(/^[A-Za-z0-9_-]{43}$/);


/** One patient's locked details, with the patient's code (codes aren't locked). */
export type LockedRow = { patientId: string; code: string; locked: string };

/**
 * Save the locked details of some of MY patients (adds or replaces), locked with data key
 * `keyVersion`. A patient the server doesn't let me save (not mine, or no longer in my
 * workspace) is skipped, so one leftover can't stop the rest. Another device changed the key
 * → { ok: false, error: KEY_CHANGED_ERROR }: fetch this device's key again, lock again, retry.
 * `proof` = keyProof(dataKey, userId, keyVersion) from device-crypto (a password alone can't save).
 */
export async function savePatientDetails(rows: { patientId: string; locked: string }[], keyVersion: number, proof: string): Promise<ActionResult> {
  const parsed = lockedRows.safeParse(rows);
  if (!parsed.success || !Number.isInteger(keyVersion) || keyVersion < 1 || !keyProof.safeParse(proof).success) return { ok: false, error: (await getT()).errors.syncFailed };
  await requireUser();
  const supabase = await createSupabaseServerClient();
  for (const r of parsed.data) {
    const { error } = await supabase.rpc("save_patient_details", {
      p_patient_id: r.patientId,
      p_locked: r.locked,
      p_key_version: keyVersion,
      p_proof: proof,
    });
    if (error?.code === "42501" && error.message.includes("key proof")) return { ok: false, error: (await getT()).errors.noProof };
    if (error?.code === "42501") continue; // not one of my current patients: skip it
    if (error?.code === "55000") return { ok: false, error: KEY_CHANGED_ERROR };
    if (error) {
      console.error("save_patient_details failed", error.code, error.message); // codes only, never names
      return { ok: false, error: (await getT()).errors.syncFailed };
    }
  }
  return { ok: true, data: null };
}

/** Remove the locked details of one of MY patients. `proof` = keyProof of my current data key. */
export async function removePatientDetails(patientId: string, proof: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(patientId).success || !keyProof.safeParse(proof).success) return { ok: false, error: (await getT()).errors.syncFailed };
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("remove_patient_details", { p_patient_id: patientId, p_proof: proof });
  if (error?.code === "42501" && error.message.includes("key proof")) return { ok: false, error: (await getT()).errors.noProof };
  if (error) return { ok: false, error: (await getT()).errors.syncFailed };
  return { ok: true, data: null };
}

/** All my locked details (still locked: the browser unlocks them). */
export async function listPatientDetails(): Promise<ActionResult<LockedRow[]>> {
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("patient_details").select("patient_id, locked, patients(code)");
  if (error) return { ok: false, error: (await getT()).errors.syncFailed };
  return {
    ok: true,
    data: (data ?? []).map((r) => ({
      patientId: r.patient_id as string,
      code: (r.patients as unknown as { code: string } | null)?.code ?? "",
      locked: r.locked as string,
    })),
  };
}
