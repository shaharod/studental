"use server";
/**
 * Server actions for partners (M2-A, migration 14): invite, join, remove.
 * The rules live in the database functions; these only check the input and pass it on.
 */
import { z } from "zod";
import type { ActionResult } from "@/lib/calendar/types";
import { isInviteToken } from "@/lib/partners/invite";
import { requireUser } from "@/server/auth/session";
import { createSupabaseServerClient } from "@/server/supabase/server-client";

const FAILED = "Couldn't reach the server. Please try again.";
const BAD_LINK = "That isn't a valid invite link.";

export type PartnerState = {
  /** My partner, or null. */
  /** name = first name; fullName = first + last. */
  partner: { name: string; fullName: string; since: string } | null;
  /** When my open invite link expires (ISO), or null if none is open. */
  inviteExpiresAt: string | null;
};

/** My partner (if any) and my open invite. */
export async function getPartnerState(): Promise<ActionResult<PartnerState>> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const [members, invite] = await Promise.all([
    supabase.from("workspace_members").select("user_id, joined_at").eq("status", "active").neq("user_id", user.id),
    supabase.rpc("my_open_invite_expires_at"),
  ]);
  if (members.error || invite.error) return { ok: false, error: FAILED };
  const other = members.data[0];
  let partner: PartnerState["partner"] = null;
  if (other) {
    const { data } = await supabase.from("profiles").select("first_name, last_name").eq("user_id", other.user_id).single();
    const first = (data?.first_name as string | undefined) ?? "Your partner";
    partner = { name: first, fullName: `${first} ${data?.last_name ?? ""}`.trim(), since: other.joined_at as string };
  }
  return { ok: true, data: { partner, inviteExpiresAt: (invite.data as string | null) ?? null } };
}

/** A new one-time invite: its token (the page builds the link) and when it expires. */
export async function createInvite(): Promise<ActionResult<{ token: string; expiresAt: string }>> {
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data: token, error } = await supabase.rpc("create_partner_invite");
  if (error) {
    return { ok: false, error: error.code === "23514" ? "You already have a partner." : FAILED };
  }
  const { data: expiresAt, error: e2 } = await supabase.rpc("my_open_invite_expires_at");
  if (e2 || !expiresAt) return { ok: false, error: FAILED };
  return { ok: true, data: { token: token as string, expiresAt: expiresAt as string } };
}

export type InviteStatus = "ok" | "invalid" | "used" | "expired" | "own" | "has_partner" | "full";

/** Where an invite link leads, before joining. */
export async function getInviteInfo(token: string): Promise<ActionResult<{ status: InviteStatus; inviterName: string | null }>> {
  if (!isInviteToken(token)) return { ok: true, data: { status: "invalid", inviterName: null } };
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("partner_invite_info", { p_token: token });
  if (error) return { ok: false, error: FAILED };
  const row = (data as { status: InviteStatus; inviter_name: string | null }[])[0];
  return { ok: true, data: { status: row?.status ?? "invalid", inviterName: row?.inviter_name ?? null } };
}

/** Join the calendar of the person who sent the link. */
export async function joinPartner(token: string): Promise<ActionResult> {
  if (!isInviteToken(token)) return { ok: false, error: BAD_LINK };
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("join_partner", { p_token: token });
  if (!error) return { ok: true, data: null };
  const m = error.message ?? "";
  if (m.includes("already used")) return { ok: false, error: "This link was already used. Ask your partner for a new one." };
  if (m.includes("expired")) return { ok: false, error: "This link has expired. Ask your partner for a new one." };
  if (m.includes("own invite")) return { ok: false, error: "This is your own invite link. Send it to your partner." };
  if (m.includes("leave your current partner")) return { ok: false, error: "You already have a partner. Remove them first." };
  if (m.includes("upcoming appointments")) return { ok: false, error: "Cancel your upcoming appointments before joining." };
  if (m.includes("member limit")) return { ok: false, error: "This person already has a partner." };
  if (m.includes("not valid")) return { ok: false, error: BAD_LINK };
  return { ok: false, error: FAILED };
}

/** How many upcoming appointments my partner and I share (for the warning before removing). */
export async function upcomingWithPartner(): Promise<ActionResult<number>> {
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("upcoming_with_partner");
  if (error) return { ok: false, error: FAILED };
  return { ok: true, data: z.number().int().catch(0).parse(data) };
}

/** End the partnership (the partner is taken out; see migration 14 for what happens). */
export async function removePartner(): Promise<ActionResult> {
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("remove_partner");
  return error ? { ok: false, error: FAILED } : { ok: true, data: null };
}
