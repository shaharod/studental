/**
 * Week templates + shared-slot notices (M2-D): shapes shared by the server and the browser.
 * No patient data here at all.
 */

/** One row of a week template: a weekday, local times, and who sees the slot. */
export type TemplateRow = {
  /** 0 = Sunday … 6 = Saturday (the calendar's numbering). */
  weekday: number;
  /** Local time "HH:MM" (calendar time zone). */
  from: string;
  /** Local time "HH:MM", after `from` ("24:00" = midnight at the end). */
  to: string;
  /** null = all my partners (also ones added later); a list = only them. Same as on a single slot. */
  visibleTo: string[] | null;
};

/** A named week of open slots ("Semester A"). Personal: only its owner sees it. */
export type WeekTemplate = { id: string; name: string; rows: TemplateRow[]; updatedAt: string };

export type SaveTemplateInput = { id: string | null; name: string; rows: TemplateRow[] };

/** Apply a template to every week from `from` to `to` (local dates "YYYY-MM-DD", both included). */
export type ApplyTemplateInput = { templateId: string; from: string; to: string };

/** Counted per date × row: added = slots written (even if only part of the row's time was free);
 *  skipped = rows with nothing written (all past, booked, or already open). */
export type ApplyResult = { added: number; skipped: number };

/** A time span (ISO with offset), like everywhere else in the calendar. */
export type Span = { start: string; end: string };

/** What I did with a schedule notice. null = not answered yet (it is in the Schedule section). */
export type NoticeOutcome = "opened_same" | "removed_mine" | "stopped_showing" | "ok";
// ("not_now" is gone since migration 26: Not Now was removed, old answers became "ok".)

/**
 * One partner action on slots shared with me (never one per slot). A single action can both open
 * and remove (e.g. changed hours): then both lists have spans.
 */
export type ScheduleNotice = {
  id: string;
  /** "change" = the partner changed slots shared with me; "approved" = the partner tapped Open the
   *  Same on my notice ("<name> approved your open slots …", only OK); "name_change" = the partner
   *  changed their name (M5 anti-scam: "<old> changed their name to <new>.", no times, no buttons);
   *  "device_added" = one of MY devices approved a new one (Revision 4: "New device added: <name>",
   *  sent to the same user, no partner, no times, no buttons). */
  kind: "change" | "approved" | "name_change" | "device_added" | "start_over";
  /** For "name_change": the partner's full name before and after (null for other kinds). */
  names?: { old: string; new: string } | null;
  /** For "device_added" / "start_over" (my account started over on a new device): the device's name (null for other kinds). */
  deviceName?: string | null;
  actorId: string;
  /** The partner's first name ("Meredith"). */
  actorName: string;
  createdAt: string;
  /** Times the partner opened that I can now see (merged, sorted). */
  opened: Span[];
  /** Times the partner removed (or stopped showing me), merged, sorted. */
  removed: Span[];
  /** I have opened the inbox since it arrived (it no longer counts). */
  seen: boolean;
  outcome: NoticeOutcome | null;
  /** Some of `opened` is still in the future and not yet open for me in a slot the partner can see:
   *  show Open the Same. */
  canOpenSame: boolean;
  /** For `removed`, what my matching slots allow now:
   *  "remove_mine"  = some are visible only to this partner (Remove Mine Too);
   *  "stop_showing" = they are also visible to other partners (Stop Showing It to <name>);
   *  null = nothing of mine matches (only OK). */
  removeChoice: "remove_mine" | "stop_showing" | null;
};

/** The Schedule section (not answered yet, newest first) and the archive (answered, kept
 *  schedule.noticeKeepDays days, newest first). */
export type ScheduleNotices = { current: ScheduleNotice[]; past: ScheduleNotice[] };
