/**
 * Shapes shared by the server (which loads calendar data) and the browser
 * (which draws it). There are no patient names or phones here: only codes.
 */

export type Role = "main" | "assistant";
/** name = the first name (how the app speaks of people); fullName = first + last (for initials). */
export type Person = { id: string; name: string; fullName?: string };

/**
 * An open slot (ISO times). My own come with visibleTo (null = all my partners, a list = only
 * them). A partner's are only the slots they show me, minus their appointments (migration 16).
 */
export type AvailabilityBlock = { userId: string; start: string; end: string; visibleTo?: string[] | null };

export type Appointment = {
  id: string;
  kind: "patient" | "personal";
  ownerUserId: string;
  patientId: string | null;
  patientCode: string | null;
  /** The procedure ("Composite filling"). Null for old appointments and ones I'm not in. */
  title: string | null;
  start: string;
  end: string;
  participants: { userId: string; role: Role }[];
  /** "requested" = a patient picked this time on a booking link; it waits for the main's Approve
   *  (M2-F). It holds the time like any appointment. Missing = "scheduled". */
  status?: "scheduled" | "requested";
};

export type CalendarData = {
  me: Person;
  /** My partners (none, one or several), oldest link first. */
  partners: Person[];
  /** Other people in my appointments shown: a former partner, on our past appointments. */
  others?: Person[];
  availability: AvailabilityBlock[];
  /** Times I'm open together with each partner (userId = the partner), minus their appointments. */
  shared?: AvailabilityBlock[];
  /** Scheduled (not cancelled) appointments in the requested range. */
  appointments: Appointment[];
};

/**
 * The calendar's "Show" panel (M2-B3), saved to my account (table calendar_show). The lists hold
 * what is UNticked, so a new partner shows up ticked.
 */
export type ShowChoice = {
  /** Partners whose "Both open" (green) is hidden. */
  hiddenShared: string[];
  /** "Just Mine": my open slots no partner shares (pale grey). Off by default. */
  showJustMine: boolean;
  /** Partners whose appointments with me are hidden. */
  hiddenWith: string[];
  /** "Without a Partner" hidden. */
  hideSolo: boolean;
};

/** A patient code known to the server, in my calendar. */
export type PatientCode = { id: string; code: string; ownerUserId: string };

/** How alike two patients must be to ask "Already in My Patients?" (config patients.lookAlike). */
export type LookAlikeSettings = {
  minPhoneDigits: number;
  minNameLetters: number;
  lettersPerTypo: number;
  maxTypos: number;
  maxShown: number;
};

/** Values the calendar screen needs from the central config (passed down from the server). */
export type CalendarSettings = {
  /** "Add to Calendar" (config calendar.addToCalendar). */
  addToCalendar: { googleUrl: string; uidDomain: string; fileUrlKeepMs: number };
  /** Week templates + shared-slot notices (M2-D): config schedule.*, sent to the browser. */
  schedule: {
    templateNameMaxLength: number;
    maxTemplates: number;
    maxTemplateRows: number;
    maxApplyDays: number;
    noticeKeepDays: number;
    noticeTextMaxGroups: number;
  };
  /** The Inbox (M2-H): config inbox.*, sent to the browser. */
  inbox: { keepDays: number; archiveKeepDays: number };
  /** Offline (O1): config offline.*, sent to the browser. */
  offline: import("@/lib/offline/types").OfflineSettings;
  timeZone: string;
  locale: "he" | "en";
  /** Language code for writing dates/times (e.g. "en-gb": day/month/year, 24-hour). */
  formatLocale: string;
  weekStart: number;
  /** Weekdays that are not weekend (0 = Sunday … 6 = Saturday); the others get a faint shade. */
  workingDays: number[];
  dayStart: string;
  dayEnd: string;
  /** The calendar opens scrolled to this time. */
  openAt: string;
  minGridHeightPx: number;
  scrollbarHideMs: number;
  gridMin: number;
  /** Length of new free time / a new appointment made on the calendar. */
  newItemDurationMin: number;
  minDurationMin: number;
  maxDurationMin: number;
  titleMaxLength: number;
  nameCheckMinLetters: number;
  /** "Already in My Patients?" check (config patients.lookAlike). */
  lookAlike: LookAlikeSettings;
  longPressMs: number;
  phoneWeekNameOnly: boolean;
  wheelQuietMs: number;
  partnerCheckDelayMs: number;
  refreshSec: number;
  /** Dates loaded less than this long ago (seconds) aren't asked for again. */
  freshSec: number;
  rowMin: number;
  /** Width of the hours column (px). */
  axisPx: number;
  /** The same on a computer (px). */
  axisWidePx: number;
  /** The hours column turns to glass while the weeks slide. */
  glassHours: boolean;
  /** Move the "now" line this often (seconds). */
  clockTickSec: number;
  /** Patient names and phones are used (config patients.namesOn); off = codes only. */
  namesOn: boolean;
  localDbName: string;
  backupFilePrefix: string;
  /** Start of the Export file name (config patients.exportFilePrefix). */
  exportFilePrefix: string;
  /** Show the backup file (config patients.backupFileOn). */
  backupFileOn: boolean;
  /** The app's short name (config pwa.shortName), for the install steps. */
  appName: string;
  /** Device keys (Revision 4, config devices.*): the short code's format, Add This Device timing, device name length. */
  devices: DeviceClientSettings;
  /** Booking links (M2-F). */
  booking: BookingClientSettings;
};

/** The device-key values the browser needs (config devices.*), sent as CalendarSettings.devices. */
export type DeviceClientSettings = {
  codeChars: number;
  codeGroup: number;
  codeAlphabet: string;
  approvalCheckSec: number;
  requestMin: number;
  nameMaxLength: number;
  secretBytes: number;
  codeIterations: number;
  pendingSlackSec: number;
  checkTimeoutMs: number;
  candidatesKept: number;
};

/** What every calendar server action answers. */
export type ActionResult<T = null> = { ok: true; data: T } | { ok: false; error: string };

/**
 * The booking-link values the screens need (config booking.* + appointment.defaultDurationMin),
 * sent to the browser as CalendarSettings.booking.
 */
export type BookingClientSettings = {
  /** The Length a new link starts with (minutes). */
  defaultDurationMin: number;
  /** Longest From–To range (days). */
  maxRangeDays: number;
  /** Past requests stay in the inbox's archive this many days. */
  pastKeepDays: number;
  /** A window must start at least this many hours from now. */
  minNoticeHours: number;
  addressMaxLength: number;
  noteMaxLength: number;
  /** wa.me link start, and the country a local (leading 0) number belongs to. */
  whatsappUrl: string;
  phoneCountryCode: string;
};
