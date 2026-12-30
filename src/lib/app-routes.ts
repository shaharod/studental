/** Pages inside the app (after login). */
/** Web-address name and value saying a page was opened from Home (its back link then goes to Home). */
export const BACK_FROM = { param: "from", home: "home" } as const;

function withFrom(path: string, from?: typeof BACK_FROM.home): string {
  return from ? `${path}?${new URLSearchParams({ [BACK_FROM.param]: from })}` : path;
}

export const APP_ROUTES = {
  home: "/",
  calendar: "/calendar",
  patients: "/patients",
  courses: "/courses",
  account: "/account",
  /** Account Settings → My Devices (device keys), and its two screens: Add This Device, Approve a Device. */
  accountDevices: "/account/devices",
  accountDevicesAdd: "/account/devices/add",
  accountDevicesApprove: "/account/devices/approve",
  /** Start Over: every device I used before is gone (opened from Add This Device). */
  accountDevicesStartOver: "/account/devices/start-over",
  /** Revision 4 step 2: my passkeys (Face ID / fingerprint login). */
  accountPasskeys: "/account/passkeys",
  /** Account Settings → This Device (its own screen). */
  accountDevice: "/account/device",
  /** Account Settings → Language (HE stage). */
  accountLanguage: "/account/language",
  accountColorTheme: "/account/color-theme",
  /** Account Settings → Finish Setting Up (the setup steps still to do). */
  accountSetup: "/account/setup",
  /** Account Settings → Partner (its own screen), and its two screens: Add a Partner, Join a Partner. */
  accountPartners: "/account/partners",
  accountPartnersAdd: "/account/partners/add",
  accountPartnersJoin: "/account/partners/join",
  /** The user guide (book icon in the header). */
  guide: "/guide",
  /** The Inbox page (M2-H redesign: like Gmail; header icon with the red count). */
  inbox: "/inbox",
} as const;

/** OLD web-address name (N1 notifications, before the Inbox page): "/?inbox=bookings",
 *  "/?inbox=schedule" or "/?inbox=1". A page that gets it moves on to `inboxRoute(...)` (the value
 *  "bookings" / "schedule" picks that part; anything else lets the Inbox pick). */
export const INBOX_PARAM = "inbox";

/** What the Inbox page shows: one of the two boxes, or the Archive (both boxes together). */
export type InboxView = "schedule" | "bookings" | "archive";
export const INBOX_VIEWS: readonly InboxView[] = ["schedule", "bookings", "archive"];

/** Web-address names the Inbox page reads: `view` = InboxView (missing or unknown: the Inbox picks
 *  "bookings" if only Bookings has unread messages, else "schedule"); `open` = the open message as
 *  "<box>.<id>" (e.g. "bookings.3f2c…"). On the phone, open = the message screen, so the browser's
 *  Back goes from the message to the list. */
export const INBOX_QUERY = { view: "view", open: "open" } as const;

/** The Inbox page; a tapped notification uses `inboxRoute(box)`. The Inbox is its own screen (like
 *  Account Settings, user 2026-12-22): `from` = the page it was opened from, where its "‹ Back" goes
 *  (SETTINGS_FROM; checked with settingsBackPath). */
export function inboxRoute(view?: InboxView, open?: { box: "schedule" | "bookings"; id: string }, from?: string): string {
  const q = new URLSearchParams();
  if (view) q.set(INBOX_QUERY.view, view);
  if (open) q.set(INBOX_QUERY.open, `${open.box}.${open.id}`);
  if (from) q.set(SETTINGS_FROM, from);
  const s = q.toString();
  return s ? `${APP_ROUTES.inbox}?${s}` : APP_ROUTES.inbox;
}

/** Reads `open` back ("bookings.<id>"); null if it isn't one. */
export function parseInboxOpen(value: string | null | undefined): { box: "schedule" | "bookings"; id: string } | null {
  const m = /^(schedule|bookings)\.([0-9a-f-]{36})$/i.exec(value ?? "");
  return m ? { box: m[1] as "schedule" | "bookings", id: m[2] } : null;
}

/** The PUBLIC booking page a patient opens (M2-F). No login; the code in it is the only key. */
export const BOOKING_PATH_PREFIX = "/b/";
export function bookingRoute(token: string): string {
  return `${BOOKING_PATH_PREFIX}${encodeURIComponent(token)}`;
}

/** One of my patients' page, by code. Opened from Home, its back link says "Home". */
export function patientRoute(code: string, from?: typeof BACK_FROM.home): string {
  return withFrom(`${APP_ROUTES.patients}/${encodeURIComponent(code)}`, from);
}

/** One of my courses' page, by id. */

/** One of my courses' page. Opened from Home, its back link says "Home". */
export function courseRoute(id: string, from?: typeof BACK_FROM.home): string {
  return withFrom(`${APP_ROUTES.courses}/${encodeURIComponent(id)}`, from);
}

/** Web-address names the calendar reads to open one appointment (from a patient's page). */
export const CALENDAR_FOCUS = { appointment: "appointment", at: "at", patient: "patient", course: "course" } as const;

/** The calendar, on the week of this appointment, with its box open and a way back to the patient. */
export function calendarFocusRoute(appointmentId: string, start: string, patientCode: string): string {
  const q = new URLSearchParams({
    [CALENDAR_FOCUS.appointment]: appointmentId,
    [CALENDAR_FOCUS.at]: start,
    [CALENDAR_FOCUS.patient]: patientCode,
  });
  return `${APP_ROUTES.calendar}?${q}`;
}

/** The calendar, on the day of this appointment, with its box open (from Home). */
export function calendarFocusFromHome(appointmentId: string, start: string): string {
  return `${APP_ROUTES.calendar}?${new URLSearchParams({ [CALENDAR_FOCUS.appointment]: appointmentId, [CALENDAR_FOCUS.at]: start })}`;
}

/** The calendar, on the week of this appointment, with its box open and a way back to the course. */
export function calendarFocusFromCourse(appointmentId: string, start: string, courseId: string): string {
  const q = new URLSearchParams({
    [CALENDAR_FOCUS.appointment]: appointmentId,
    [CALENDAR_FOCUS.at]: start,
    [CALENDAR_FOCUS.course]: courseId,
  });
  return `${APP_ROUTES.calendar}?${q}`;
}

/** Web-address name for "the page Account Settings was opened from" (its "‹ Back" goes there). */
export const SETTINGS_FROM = "from";

/** Account Settings, remembering the page it was opened from (path + query, e.g. "/calendar?x=1"). */
export function accountSettingsRoute(from?: string): string {
  return accountScreenRoute(APP_ROUTES.account, from);
}

/**
 * One of Account Settings' own screens (My Devices, This Device), passing on the page
 * Account Settings was opened from, so its "‹ Back" still goes there after "‹ Account Settings".
 */
export function accountScreenRoute(
  screen: (typeof APP_ROUTES)["account" | "accountDevice" | "accountLanguage" | "accountColorTheme" | "accountSetup" | "accountDevices" | "accountDevicesAdd" | "accountDevicesApprove" | "accountDevicesStartOver" | "accountPasskeys" | "accountPartners" | "accountPartnersAdd" | "accountPartnersJoin"],
  from?: string,
): string {
  return from ? `${screen}?${new URLSearchParams({ [SETTINGS_FROM]: from })}` : screen;
}

/** The user guide, remembering the page it was opened from (its "‹ Back" goes there). */
export function guideRoute(from?: string): string {
  return from ? `${APP_ROUTES.guide}?${new URLSearchParams({ [SETTINGS_FROM]: from })}` : APP_ROUTES.guide;
}

/** The "from" a settings screen got, if it is a page of this app (else none). */
export function settingsFrom(from: string | string[] | undefined): string | undefined {
  return typeof from === "string" && settingsBackPath(from) === from ? from : undefined;
}

/**
 * Where "‹ Back" on Account Settings goes: the page it came from, but only a page of this app
 * (starts with one "/", not Account Settings itself). Anything else goes Home.
 */
export function settingsBackPath(from: string | string[] | undefined): string {
  if (typeof from !== "string" || !from.startsWith("/") || from.startsWith("//") || from.startsWith("/\\")) return APP_ROUTES.home;
  const path = from.split(/[?#]/)[0];
  return path === APP_ROUTES.account || path.startsWith(`${APP_ROUTES.account}/`) ? APP_ROUTES.home : from;
}
