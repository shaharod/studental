"use server";
/** My name (first + last): read it, change it (Account Settings, the pencil next to the name). */
import type { ActionResult } from "@/lib/calendar/types";
import { nameSchema } from "@/lib/auth/validation";
import { requireUser } from "@/server/auth/session";
import { createSupabaseServerClient } from "@/server/supabase/server-client";

const FAILED = "Couldn't reach the server. Please try again.";

export type MyName = { firstName: string; lastName: string };

export async function getMyName(): Promise<ActionResult<MyName>> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("profiles").select("first_name, last_name").eq("user_id", user.id).single();
  if (error) return { ok: false, error: FAILED };
  return { ok: true, data: { firstName: data.first_name as string, lastName: data.last_name as string } };
}

export async function setMyName(firstName: string, lastName: string): Promise<ActionResult> {
  const parsed = nameSchema.safeParse({ firstName, lastName });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check the name." };
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("set_my_name", { p_first: parsed.data.firstName, p_last: parsed.data.lastName });
  return error ? { ok: false, error: FAILED } : { ok: true, data: null };
}
