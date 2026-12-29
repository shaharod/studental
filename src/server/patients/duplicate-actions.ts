"use server";
/**
 * Server actions for duplicate patients (migration 13): merging two of MY patients, and the
 * "not the same person" marks that keep a pair out of Find Duplicates.
 *
 * PRIVACY: patient ids only. The look-alike check runs in the browser, on the names and
 * phones stored there; the kept name and phone are saved by the browser, locked.
 */
import { z } from "@/lib/zod";
import { getT } from "@/lib/i18n/server";
import type { ActionResult } from "@/lib/calendar/types";
import { requireUser } from "@/server/auth/session";
import { createSupabaseServerClient } from "@/server/supabase/server-client";

const twoIds = z.tuple([z.uuid(), z.uuid()]);

/** Pairs of my patients I said are not the same person, as [id, id]. */
export async function listNotSamePairs(): Promise<ActionResult<[string, string][]>> {
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("patient_not_same").select("patient_a, patient_b");
  if (error) return { ok: false, error: (await getT()).common.serverUnreachable };
  return { ok: true, data: (data ?? []).map((r) => [r.patient_a as string, r.patient_b as string]) };
}

/** Mark two of my patients as not the same person (notSame = true), or take the mark off. */
export async function setPatientsNotSame(one: string, two: string, notSame: boolean): Promise<ActionResult> {
  if (!twoIds.safeParse([one, two]).success) return { ok: false, error: (await getT()).common.serverUnreachable };
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("set_patients_not_same", { p_one: one, p_two: two, p_not_same: notSame === true });
  if (error?.code === "42501") return { ok: false, error: (await getT()).errors.patientsChanged };
  if (error) {
    console.error("set_patients_not_same failed", error.code, error.message);
    return { ok: false, error: (await getT()).common.serverUnreachable };
  }
  return { ok: true, data: null };
}

/**
 * Two of my patients are the same person: every appointment of `drop` moves to `keep`, and
 * `drop` is deleted (with its locked name/phone; my other devices forget it).
 */
export async function mergeMyPatients(keep: string, drop: string): Promise<ActionResult> {
  if (!twoIds.safeParse([keep, drop]).success || keep === drop) return { ok: false, error: (await getT()).common.serverUnreachable };
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("merge_my_patients", { p_keep: keep, p_drop: drop });
  if (error?.code === "42501") return { ok: false, error: (await getT()).errors.patientsChanged };
  if (error) {
    console.error("merge_my_patients failed", error.code, error.message);
    return { ok: false, error: (await getT()).common.serverUnreachable };
  }
  return { ok: true, data: null };
}
