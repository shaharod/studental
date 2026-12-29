"use server";
/** My name (first + last): read it, change it (Account Settings, the pencil next to the name). */
import type { ActionResult } from "@/lib/calendar/types";
import { getT } from "@/lib/i18n/server";
import { NAME_LETTERS_ONLY, nameSchema } from "@/lib/auth/validation";
import { sendPushSoon } from "@/server/admin/push-send";
import { requireUser } from "@/server/auth/session";
import { createSupabaseServerClient } from "@/server/supabase/server-client";


export type MyName = { firstName: string; lastName: string };

export async function getMyName(): Promise<ActionResult<MyName>> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("profiles").select("first_name, last_name").eq("user_id", user.id).single();
  if (error) return { ok: false, error: (await getT()).common.serverUnreachable };
  return { ok: true, data: { firstName: data.first_name as string, lastName: data.last_name as string } };
}

export async function setMyName(firstName: string, lastName: string): Promise<ActionResult> {
  const parsed = nameSchema.safeParse({ firstName, lastName });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? (await getT()).errors.checkName };
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("set_my_name", { p_first: parsed.data.firstName, p_last: parsed.data.lastName });
  if (error) return { ok: false, error: error.message?.includes("only have letters") ? NAME_LETTERS_ONLY : (await getT()).common.serverUnreachable };
  // A real change made a notice for each partner (migration 27): push it.
  sendPushSoon();
  return { ok: true, data: null };
}
