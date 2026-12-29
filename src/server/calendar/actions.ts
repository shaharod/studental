"use server";
/**
 * Server actions for the calendar. The browser calls these like functions;
 * they run on the server, as the logged-in user (row-level security applies).
 *
 * Every change goes through the database functions in migration 3
 * (add_availability, create_appointment, move_appointment, ...), which enforce
 * all the rules. Here we only check the input's shape and translate errors.
 *
 * PRIVACY: none of these functions accepts a patient name or phone. They only
 * ever see patient ids and codes.
 */
import { FORMER_PARTNER, participantId } from "@/lib/partners/former";
import { z } from "@/lib/zod";
import { appConfig } from "@/config/app.config";
import { getT } from "@/lib/i18n/server";
import { friendlyError, type DbError } from "@/lib/calendar/errors";
import { parseTstzRange } from "@/lib/calendar/range";
import type { ActionResult, Appointment, AvailabilityBlock, CalendarData, PatientCode, Role, ShowChoice } from "@/lib/calendar/types";
import { requireUser } from "@/server/auth/session";
import { sendPushSoon } from "@/server/admin/push-send";
import { createSupabaseServerClient } from "@/server/supabase/server-client";

const isoTime = z.iso.datetime({ offset: true });
const timeRange = z.object({ start: isoTime, end: isoTime });


async function fail(error: DbError | null | undefined, myName?: string): Promise<{ ok: false; error: string }> {
  const { minDurationMin, maxDurationMin, titleMaxLength } = appConfig.appointment;
  return { ok: false, error: friendlyError(error ?? {}, { minDurationMin, maxDurationMin, titleMaxLength }, myName, await getT()) };
}

/** My display name (so error messages can say "you" instead of my own name). */
async function myDisplayName(supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>, userId: string) {
  const { data } = await supabase.from("profiles").select("display_name").eq("user_id", userId).single();
  return data?.display_name as string | undefined;
}

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

/**
 * Everything the calendar shows between two times: people, open slots, appointments.
 * Since migration 16 each person has their own calendar and partners are links: I read my own
 * open slots, the times I'm open TOGETHER with each partner (shared_open_slots), and the
 * slots each partner chose to show me (partner_open_slots, for the Open Slots screen).
 */
export async function fetchCalendar(from: string, to: string): Promise<ActionResult<CalendarData>> {
  const parsed = timeRange.safeParse({ start: from, end: to });
  if (!parsed.success) return { ok: false, error: (await getT()).errors.badTimes };
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  return loadRange(supabase, user.id, from, to);
}

/**
 * The dates before and after the ones shown, in ONE request (the browser sends server actions one
 * at a time, so two requests would make a week switch wait behind both).
 */
export async function fetchCalendarAround(
  before: { start: string; end: string },
  after: { start: string; end: string },
): Promise<ActionResult<{ before: CalendarData; after: CalendarData }>> {
  if (!timeRange.safeParse(before).success || !timeRange.safeParse(after).success) return { ok: false, error: (await getT()).errors.badTimes };
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const [b, a] = await Promise.all([
    loadRange(supabase, user.id, before.start, before.end),
    loadRange(supabase, user.id, after.start, after.end),
  ]);
  if (!b.ok) return b;
  if (!a.ok) return a;
  return { ok: true, data: { before: b.data, after: a.data } };
}

/** fetchCalendar's work, for a range already checked. Not exported: not a server action. */
async function loadRange(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  userId: string,
  from: string,
  to: string,
): Promise<ActionResult<CalendarData>> {
  const user = { id: userId };
  // All at once: one round trip to the database (my partners come with their names).
  const [me, partners, availability, shared, partnerSlots, appointments, titles] = await Promise.all([
    supabase.from("profiles").select("user_id, first_name, last_name").eq("user_id", userId).single(),
    supabase.rpc("my_partners"),
    supabase.from("availability").select("user_id, during, visible_to").overlaps("during", `[${from},${to})`),
    supabase.rpc("shared_open_slots", { p_from: from, p_to: to }),
    supabase.rpc("partner_open_slots", { p_from: from, p_to: to }),
    supabase
      .from("appointments")
      .select(
        "id, kind, owner_user_id, patient_id, starts_at, ends_at, status, patients(code), " +
          "appointment_participants(user_id, workspace_roles(key))",
      )
      // Waiting booking requests too (M2-F): they hold the time. A request whose end has passed
      // has lapsed and is left out below.
      .in("status", ["scheduled", "requested"])
      .lt("starts_at", to)
      .gt("ends_at", from)
      .order("starts_at"),
    // Titles only of the appointments I'm in (the database won't give out others).
    supabase.rpc("my_appointment_titles", { p_from: from, p_to: to }),
  ]);
  const failed = [me, partners, availability, shared, partnerSlots, appointments, titles].find((r) => r.error);
  if (failed) return fail(failed.error);
  const titleOf = new Map((titles.data as { appointment_id: string; title: string }[]).map((t) => [t.appointment_id, t.title]));

  type Profile = { user_id: string; first_name: string; last_name: string };
  const partnerRows = partners.data as Profile[];
  const partnerIds = partnerRows.map((p) => p.user_id);
  const ids = [user.id, ...partnerIds];
  // People in my appointments who aren't my partners now (a former partner, on past ones).
  const otherIds = [
    ...new Set(
      (appointments.data as unknown as { appointment_participants: { user_id: string | null }[] }[])
        .flatMap((a) => a.appointment_participants.map((p) => participantId(p.user_id)))
        .filter((id) => !ids.includes(id)),
    ),
  ];
  // Only for a former partner on an old appointment (rare): a second, small question.
  let others: Profile[] = [];
  if (otherIds.length > 0) {
    const realIds = otherIds.filter((id) => id !== FORMER_PARTNER.id);
    const { data, error } = realIds.length
      ? await supabase.from("profiles").select("user_id, first_name, last_name").in("user_id", realIds)
      : { data: [], error: null };
    if (error) return fail(error);
    others = data as Profile[];
  }
  const profiles = [me.data as Profile, ...partnerRows, ...others];
  const profileOf = (id: string) => profiles.find((p) => p.user_id === id);
  // A partner who deleted their account (L3): no profile any more.
  const nameOf = (id: string) => (id === FORMER_PARTNER.id ? FORMER_PARTNER.name : ((profileOf(id)?.first_name as string | undefined) ?? ""));
  const person = (id: string) => {
    const p = profileOf(id);
    return { id, name: nameOf(id), fullName: p ? `${p.first_name} ${p.last_name}`.trim() : nameOf(id) };
  };

  type Row = {
    id: string;
    kind: "patient" | "personal";
    owner_user_id: string;
    patient_id: string | null;
    starts_at: string;
    ends_at: string;
    status: "scheduled" | "requested";
    patients: { code: string } | null;
    appointment_participants: { user_id: string | null; workspace_roles: { key: string } | null }[];
  };
  const nowMs = Date.now();
  const rows = (appointments.data as unknown as Row[]).filter(
    (r) => r.status !== "requested" || Date.parse(r.ends_at) > nowMs,
  );

  return {
    ok: true,
    data: {
      me: person(user.id),
      partners: partnerIds.map(person),
      others: otherIds.map(person),
      availability: [
        ...(availability.data ?? []).flatMap((a) => {
          const r = parseTstzRange(String(a.during));
          return r ? [{ userId: a.user_id as string, ...r, visibleTo: (a.visible_to as string[] | null) ?? null }] : [];
        }),
        // A partner's slots they show me, minus their appointments.
        ...asBlocks(partnerSlots.data),
      ],
      shared: asBlocks(shared.data),
      appointments: rows.map((r): Appointment => {
        // An appointment I'm not in (my partner's own): I only need to know the time is taken.
        const mine = r.appointment_participants.some((p) => p.user_id === user.id);
        return {
          id: r.id,
          kind: r.kind,
          ownerUserId: r.owner_user_id,
          patientId: mine ? r.patient_id : null,
          patientCode: mine ? (r.patients?.code ?? null) : null,
          title: mine ? (titleOf.get(r.id) ?? null) : null,
          start: r.starts_at,
          end: r.ends_at,
          status: r.status,
          participants: r.appointment_participants.map((p) => ({
            userId: participantId(p.user_id),
            role: (p.workspace_roles?.key === "assistant" ? "assistant" : "main") as Role,
          })),
        };
      }),
    },
  };
}

/** Rows of shared_open_slots / partner_open_slots as blocks (userId = the partner). */
function asBlocks(rows: unknown): AvailabilityBlock[] {
  return ((rows ?? []) as { partner_id: string; starts_at: string; ends_at: string }[]).map((b) => ({
    userId: b.partner_id,
    start: b.starts_at,
    end: b.ends_at,
  }));
}

/** My patient codes (each person's patients live in their own calendar). Codes only. */
export async function listPatientCodes(): Promise<ActionResult<PatientCode[]>> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  // Only my own calendar's patients: a partner's codes stay readable on the appointments we
  // share, but they are not offered for new bookings.
  const { data: member, error: memberError } = await supabase
    .from("workspace_members")
    .select("workspace_id")
    .eq("user_id", user.id)
    .eq("status", "active")
    .single();
  if (memberError) return fail(memberError);
  const { data, error } = await supabase
    .from("patients")
    .select("id, code, owner_user_id")
    .eq("workspace_id", member.workspace_id)
    .order("created_at", { ascending: false });
  if (error) return fail(error);
  return { ok: true, data: data.map((p) => ({ id: p.id, code: p.code, ownerUserId: p.owner_user_id })) };
}

// ---------------------------------------------------------------------------
// The "Show" panel (M2-B3): saved to my account, the same on every device
// ---------------------------------------------------------------------------

/** My Show choice. Nothing saved yet: the default (everything but "Just Mine"). */
export async function loadCalendarShow(): Promise<ShowChoice> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("calendar_show")
    .select("hidden_shared, show_just_mine, hidden_with, hide_solo")
    .eq("user_id", user.id)
    .maybeSingle();
  return {
    hiddenShared: (data?.hidden_shared as string[] | undefined) ?? [],
    showJustMine: (data?.show_just_mine as boolean | undefined) ?? false,
    hiddenWith: (data?.hidden_with as string[] | undefined) ?? [],
    hideSolo: (data?.hide_solo as boolean | undefined) ?? false,
  };
}

const showInput = z.object({
  hiddenShared: z.array(z.uuid()).max(appConfig.partners.max),
  showJustMine: z.boolean(),
  hiddenWith: z.array(z.uuid()).max(appConfig.partners.max),
  hideSolo: z.boolean(),
});

/** Saves my Show choice (the database keeps only current partners in the lists). */
export async function saveCalendarShow(choice: ShowChoice): Promise<ActionResult> {
  const parsed = showInput.safeParse(choice);
  if (!parsed.success) return { ok: false, error: (await getT()).errors.badTimes };
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("set_calendar_show", {
    p_hidden_shared: parsed.data.hiddenShared,
    p_show_just_mine: parsed.data.showJustMine,
    p_hidden_with: parsed.data.hiddenWith,
    p_hide_solo: parsed.data.hideSolo,
  });
  return error ? await fail(error) : { ok: true, data: null };
}

// ---------------------------------------------------------------------------
// Free time
// ---------------------------------------------------------------------------

/** Add an open slot (or change who sees that time). visibleTo: null = all my partners; a list = only them.
 *  actionId (M2-D): the same id for every call of one user action, so partners get one notice per action. */
export async function addAvailability(
  start: string,
  end: string,
  visibleTo: string[] | null = null,
  actionId?: string,
): Promise<ActionResult> {
  if (visibleTo !== null && !z.array(z.uuid()).safeParse(visibleTo).success) return { ok: false, error: (await getT()).errors.badTimes };
  return rangeRpc("add_availability", start, end, actionId, visibleTo === null ? {} : { p_visible_to: visibleTo });
}

export async function removeAvailability(start: string, end: string, actionId?: string): Promise<ActionResult> {
  return rangeRpc("remove_availability", start, end, actionId);
}

async function rangeRpc(
  fn: "add_availability" | "remove_availability",
  start: string,
  end: string,
  actionId: string | undefined,
  extra: Record<string, unknown> = {},
): Promise<ActionResult> {
  if (!timeRange.safeParse({ start, end }).success) return { ok: false, error: (await getT()).errors.badTimes };
  if (actionId !== undefined && !z.uuid().safeParse(actionId).success) return { ok: false, error: (await getT()).errors.badTimes };
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const action = actionId === undefined ? {} : { p_action: actionId };
  const { error } = await supabase.rpc(fn, { p_start: start, p_end: end, ...extra, ...action });
  if (error) return fail(error);
  sendPushSoon(); // partners who can see the change got a notice
  return { ok: true, data: null };
}

// ---------------------------------------------------------------------------
// Appointments
// ---------------------------------------------------------------------------

const title = z.string().trim().min(1).max(appConfig.appointment.titleMaxLength);

const createInput = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("patient"),
    start: isoTime,
    end: isoTime,
    myRole: z.enum(["main", "assistant"]),
    withPartner: z.boolean(),
    /** Which partner ("With"). Missing: my first partner, when withPartner or as assistant. */
    partnerId: z.uuid().nullable().optional(),
    /** null = make a new patient code */
    patientId: z.uuid().nullable(),
    /** The procedure, e.g. "Composite filling". Never a patient's name. */
    title,
    /** Optional: one of MY courses (personal; my partner's link is their own). */
    courseId: z.uuid().nullable().optional(),
  }),
]);
export type CreateAppointmentInput = z.infer<typeof createInput>;

/** Who isn't free for a patient booking. `partner` is their name when they aren't free. */
export type NotFree = { me: boolean; partner: string | null };
export type CreateResult =
  | { ok: true; data: { appointmentId: string; patient: PatientCode | null } }
  | { ok: false; error: string; notFree?: NotFree };

/**
 * Books an appointment. For a patient appointment, returns the patient's code.
 * A normal booking needs everyone in it to be free. Before booking we check who isn't,
 * so the screen can offer the right choice:
 *   - I'm not free: pick another time (or add an open slot first).
 *   - only my partner isn't free: ask them, pick another time, or book without them.
 * No private bookings for now (2026-12-12, user's decision); the database still supports them.
 */
export async function createAppointment(input: CreateAppointmentInput): Promise<CreateResult> {
  const parsed = createInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: (await getT()).errors.badTimes };
  const v = parsed.data;
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();

  const partnerId = await pickPartner(supabase, v);
  if (v.myRole === "assistant" && !partnerId) {
    return { ok: false, error: (await getT()).errors.assistantNeedsPartner };
  }
  const notFree = await whoIsNotFree(supabase, { ...v, partnerId });
  if (notFree.me) return { ok: false, notFree, error: (await getT()).errors.noSlotShort };
  if (notFree.partner) {
    return {
      ok: false,
      notFree,
      error: `${notFree.partner} has no open slot at that time. Ask them to open one, pick another time, or book without them.`,
    };
  }

  const { data: appointmentId, error } = await supabase.rpc("create_appointment", {
    p_kind: v.kind,
    p_start: v.start,
    p_end: v.end,
    p_my_role: v.myRole,
    p_patient_id: v.patientId,
    p_partner: partnerId,
    p_title: v.title,
    p_private: false,
  });
  if (error) return fail(error, await myDisplayName(supabase, user.id));

  // My course for it (stage D2). The booking stands even if this fails; the course can be set later.
  if (v.courseId) {
    const linked = await supabase.rpc("set_appointment_course", { p_appointment_id: appointmentId, p_course_id: v.courseId });
    if (linked.error) console.error("set_appointment_course failed", linked.error.code, linked.error.message);
  }

  let patient: PatientCode | null = null;
  const { data } = await supabase
    .from("appointments")
    .select("patients(id, code, owner_user_id)")
    .eq("id", appointmentId)
    .single();
  const p = (data as unknown as { patients: { id: string; code: string; owner_user_id: string } | null } | null)
    ?.patients;
  if (p) patient = { id: p.id, code: p.code, ownerUserId: p.owner_user_id };
  return { ok: true, data: { appointmentId: String(appointmentId), patient } };
}

/** Procedures I've used before, most used first (suggestions for the title field). */
export async function listPastTitles(): Promise<ActionResult<string[]>> {
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("my_past_titles");
  if (error) return fail(error);
  return { ok: true, data: (data as { title: string }[]).map((r) => r.title) };
}

/** Change an appointment's title (any participant). */
export async function renameAppointment(id: string, newTitle: string): Promise<ActionResult> {
  const parsedTitle = title.safeParse(newTitle);
  if (!z.uuid().safeParse(id).success || !parsedTitle.success) return { ok: false, error: (await getT()).errors.badTimes };
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("rename_appointment", { p_id: id, p_title: parsedTitle.data });
  return error ? await fail(error) : { ok: true, data: null };
}

type Db = Awaited<ReturnType<typeof createSupabaseServerClient>>;

/** The partner in this booking: the one picked ("With" in New Appointment), else my first partner. Null = none. */
async function pickPartner(
  supabase: Db,
  v: { myRole: Role; withPartner: boolean; partnerId?: string | null },
): Promise<string | null> {
  if (v.partnerId) return v.partnerId;
  if (v.myRole === "main" && !v.withPartner) return null;
  const { data } = await supabase.rpc("my_partners");
  return (data as { user_id: string }[] | null)?.[0]?.user_id ?? null;
}

/**
 * Checks whether I and (if booked too) my partner are open for the whole time, each in slots
 * the other may see (the database checks the same when booking).
 */
async function whoIsNotFree(
  supabase: Db,
  v: { start: string; end: string; partnerId: string | null },
): Promise<NotFree> {
  const range = { p_start: v.start, p_end: v.end };
  const [me, partner] = await Promise.all([
    supabase.rpc("me_open_for", { p_partner: v.partnerId, ...range }),
    v.partnerId ? supabase.rpc("partner_is_open", { p_partner: v.partnerId, ...range }) : Promise.resolve({ data: true }),
  ]);

  let partnerName: string | null = null;
  if (v.partnerId && partner.data !== true) {
    const { data } = await supabase.from("profiles").select("display_name").eq("user_id", v.partnerId).single();
    partnerName = (data?.display_name as string | undefined) ?? (await getT()).errors.yourPartner;
  }
  return { me: me.data !== true, partner: partnerName };
}

/**
 * New Appointment's "With" list: my partners who are open with me for this whole time
 * (each of us in slots the other may see; the same check as booking).
 */
export async function openPartnersAt(start: string, end: string): Promise<ActionResult<string[]>> {
  if (!timeRange.safeParse({ start, end }).success) return { ok: false, error: (await getT()).errors.badTimes };
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("my_partners");
  if (error) return fail(error);
  const ids = (data as { user_id: string }[]).map((p) => p.user_id);
  const open = await Promise.all(
    ids.map(async (id) => {
      const notFree = await whoIsNotFree(supabase, { start, end, partnerId: id });
      return !notFree.me && !notFree.partner;
    }),
  );
  return { ok: true, data: ids.filter((_, i) => open[i]) };
}

/** Move or resize (drag on the calendar, or new times in the form). */
export async function moveAppointment(id: string, start: string, end: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success || !timeRange.safeParse({ start, end }).success) {
    return { ok: false, error: (await getT()).errors.badTimes };
  }
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("move_appointment", { p_id: id, p_start: start, p_end: end });
  return error ? await fail(error, await myDisplayName(supabase, user.id)) : { ok: true, data: null };
}

export async function cancelAppointment(id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: (await getT()).errors.badTimes };
  await requireUser();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("cancel_appointment", { p_id: id });
  return error ? await fail(error) : { ok: true, data: null };
}
