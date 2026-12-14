"use server";
/**
 * Server actions for partners (M2-A, migrations 14 + 16): invite, join, remove.
 * Since migration 16 a partner is a LINK between two people (none, one or several); each keeps
 * their own calendar. The rules live in the database functions; these only check the input
 * and pass it on.
 */
import { z } from "zod";
import type { ActionResult } from "@/lib/calendar/types";
import { isInviteToken } from "@/lib/partners/invite";
import { requireUser } from "@/server/auth/session";
import { createSupabaseServerClient } from "@/server/supabase/server-client";

const FAILED = "Couldn't reach the server. Please try again.";
const BAD_LINK = "That isn't a valid invite link.";

/** name = first name; fullName = first + last. */
export type PartnerInfo = { id: string; name: string; fullName: string; since: string };

export type PartnerState = {
  /** My partners, oldest link first (none, one or several). */
  partners: PartnerInfo[];
  /** The first of them, or null (the Partner screen shows one until M2-B1's list). */
  partner: PartnerInfo | null;
  /** When my open invite link expires (ISO), or null if none is open. */
  inviteExpiresAt: string | null;
};

/** My partners and my open invite. */
export async function getPartnerState(): Promise<ActionResult<PartnerState>> {
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const [list, invite] = await Promise.all([supabase.rpc("my_partners"), supabase.rpc("my_open_invite_expires_at")]);
  if (list.error || invite.error) return { ok: false, error: FAILED };
  const partners = (list.data as { user_id: string; first_name: string; last_name: string; since: string }[]).map(
    (p): PartnerInfo => ({
      id: p.user_id,
      name: p.first_name,
      fullName: `${p.first_name} ${p.last_name ?? ""}`.trim(),
      since: p.since,
    }),
  );
  return {
    ok: true,
    data: { partners, partner: partners[0] ?? null, inviteExpiresAt: (invite.data as string | null) ?? null },
  };
}

/** A new one-time invite: its token (the page builds the link) and when it expires. */
export async function createInvite(): Promise<ActionResult<{ token: string; expiresAt: string }>> {
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data: token, error } = await supabase.rpc("create_partner_invite");
  if (error) {
    return { ok: false, error: error.code === "23514" ? "You have the most partners allowed." : FAILED };
  }
  const { data: expiresAt, error: e2 } = await supabase.rpc("my_open_invite_expires_at");
  if (e2 || !expiresAt) return { ok: false, error: FAILED };
  return { ok: true, data: { token: token as string, expiresAt: expiresAt as string } };
}

/** has_partner = I have the most partners allowed; full = the inviter has; already = we're partners. */
export type InviteStatus = "ok" | "invalid" | "used" | "expired" | "own" | "already" | "has_partner" | "full";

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

/** Become partners with the person who sent the link (nothing moves; each keeps their calendar). */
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
  if (m.includes("already partners")) return { ok: false, error: "You're already partners." };
  if (m.includes("partner limit")) return { ok: false, error: "This person has the most partners allowed." };
  if (m.includes("most partners")) return { ok: false, error: "You have the most partners allowed." };
  if (m.includes("not valid")) return { ok: false, error: BAD_LINK };
  return { ok: false, error: FAILED };
}

/** Which partner: the one given, or (until the Partners list, M2-B1) my first. */
async function partnerOrFirst(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  partnerId?: string,
): Promise<string | null> {
  if (partnerId) return z.uuid().safeParse(partnerId).success ? partnerId : null;
  const { data } = await supabase.rpc("my_partners");
  return (data as { user_id: string }[] | null)?.[0]?.user_id ?? null;
}

/** How many upcoming appointments this partner and I share (for the warning before removing). */
export async function upcomingWithPartner(partnerId?: string): Promise<ActionResult<number>> {
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const id = await partnerOrFirst(supabase, partnerId);
  if (!id) return { ok: true, data: 0 };
  const { data, error } = await supabase.rpc("upcoming_with_partner", { p_partner: id });
  if (error) return { ok: false, error: FAILED };
  return { ok: true, data: z.number().int().catch(0).parse(data) };
}

/** Stop being partners with this person (see migration 16 for what happens). */
export async function removePartner(partnerId?: string): Promise<ActionResult> {
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const id = await partnerOrFirst(supabase, partnerId);
  if (!id) return { ok: false, error: FAILED };
  const { error } = await supabase.rpc("remove_partner", { p_partner: id });
  return error ? { ok: false, error: FAILED } : { ok: true, data: null };
}
