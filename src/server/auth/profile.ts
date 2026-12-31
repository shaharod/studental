/**
 * My names: `display` ("Callie", what partners see; the Home greeting uses its first word) and
 * `full` ("Callie Torres", for the account circle's initials and the sidebar).
 * cache(): the app frame and Home ask in the same page load; this reads the database once.
 */
import "server-only";
import { cache } from "react";
import { CODES_ONLY_SUFFIX } from "@/config/app.config";
import { createSupabaseServerClient } from "@/server/supabase/server-client";

export type MyNames = { display: string; full: string };

export const myNames = cache(async (userId: string): Promise<MyNames> => {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("profiles").select("display_name, first_name, last_name").eq("user_id", userId).single();
  const display = (data?.display_name as string | null)?.trim() ?? "";
  const full = [data?.first_name, data?.last_name].map((s) => (s as string | null)?.trim()).filter(Boolean).join(" ");
  return { display, full: full || display };
});

/** Did I ever accept the codes-only texts (config patients.namesOn off)? Then my devices are checked when names come back. */
export async function acceptedCodesOnly(userId: string): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("legal_consents").select("version").eq("user_id", userId).like("version", `%${CODES_ONLY_SUFFIX}`).limit(1);
  return (data?.length ?? 0) > 0;
}
