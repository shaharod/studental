/**
 * Studental central configuration.
 *
 * Every tunable number in the app lives in `defaults` below. Business logic,
 * UI and tests must read values from `appConfig`, never from literals.
 * Some values can be overridden by environment variables (see ENV_OVERRIDES).
 * Full documentation: docs/configuration.md
 */
import { z } from "zod";

// ---------------------------------------------------------------------------
// 1. Default values: the only place these numbers are written down.
// ---------------------------------------------------------------------------
export const defaults = {
  members: {
    /** A workspace is "ready" for partner features at this many members. */
    min: 1,
    /** Hard limit, also enforced by the database. Set min = max = 2 to require pairs. */
    max: 2,
  },
  appointment: {
    /** Length of a patient booking made through a booking link. */
    defaultDurationMin: 120,
    /** Calendar snap grid: start/end times must be multiples of this. */
    gridMin: 15,
    minDurationMin: 15,
    maxDurationMin: 480,
    /** "participant": a person can't be in two appointments at once.
     *  "workspace": no two appointments in a workspace may overlap at all. */
    noOverlapScope: "participant" as "participant" | "workspace",
  },
  patients: {
    /** Patient codes look like "P-7K2M": prefix + random characters. The server only ever
     *  knows the code; the name and phone stay on the owner's device. */
    codePrefix: "P-",
    codeLength: 4,
    /** No look-alike characters (0/O, 1/I/L) so codes are easy to read aloud. */
    codeAlphabet: "ABCDEFGHJKMNPQRSTUVWXYZ23456789",
    /** Name of the on-device database (IndexedDB) that keeps names/phones. The user id is appended. */
    localDbName: "studental-patients",
    /** Start of the backup file name; the date is appended. */
    backupFilePrefix: "studental-patients-backup",
  },
  invite: {
    expiryHours: 48,
  },
  retention: {
    /** Days after the visit before patient data of a LOGGED appointment is purged. */
    loggedDays: 90,
    /** Same, for an appointment that was never logged. */
    unloggedDays: 90,
    /** Same, for a cancelled appointment. */
    cancelledDays: 30,
  },
  auth: {
    /** Minimum password length. Must equal minimum_password_length in supabase/config.jsonc
     *  (and in the hosted Supabase dashboard); a test checks the local file. */
    passwordMinLength: 10,
    /** Require a second login step (authenticator code). Off for now: the server holds
     *  no patient names or phones (see docs/PLAN.md, Revision 2). Also enforced by the database. */
    requireMfa: false,
    /** Log out after this many minutes without activity. 0 = never (stay logged in). */
    idleTimeoutMin: 0,
    lockout: {
      /** Failed attempts (password or 2FA code) per account within windowMin before locking. */
      maxAttempts: 5,
      /** Failed attempts from one IP address (any accounts) within windowMin before blocking it. */
      maxAttemptsPerIp: 20,
      windowMin: 15,
      /** How long the account stays locked. */
      durationMin: 15,
    },
  },
  rateLimit: {
    booking: {
      /** Max booking requests per IP address within windowMin. */
      maxRequests: 5,
      windowMin: 10,
    },
  },
  calendar: {
    timeZone: "Asia/Jerusalem",
    /** 0 = Sunday … 6 = Saturday */
    weekStart: 0,
    workingDays: [0, 1, 2, 3, 4],
    /** Visible hours in day/week views, "HH:MM". */
    dayStart: "07:00",
    dayEnd: "20:00",
    /** Screens narrower than this open in day view; wider ones in week view. */
    dayViewBelowPx: 768,
    /** Touch: hold this long (ms) before dragging an appointment or selecting a time range. */
    longPressMs: 350,
    /** Reload the calendar this often (seconds) to pick up the partner's changes. */
    refreshSec: 60,
  },
  i18n: {
    locales: ["he", "en"] as ("he" | "en")[],
    defaultLocale: "he" as "he" | "en",
  },
  consent: {
    /** Bump when the booking-page consent text changes. Stored with each booking. */
    version: "1",
  },
};

// ---------------------------------------------------------------------------
// 2. Environment overrides: env variable name -> path in the config.
// ---------------------------------------------------------------------------
export const ENV_OVERRIDES: Record<string, string[]> = {
  STUDENTAL_MEMBERS_MIN: ["members", "min"],
  STUDENTAL_MEMBERS_MAX: ["members", "max"],
  STUDENTAL_DEFAULT_DURATION_MIN: ["appointment", "defaultDurationMin"],
  STUDENTAL_GRID_MIN: ["appointment", "gridMin"],
  STUDENTAL_INVITE_EXPIRY_HOURS: ["invite", "expiryHours"],
  STUDENTAL_RETENTION_LOGGED_DAYS: ["retention", "loggedDays"],
  STUDENTAL_RETENTION_UNLOGGED_DAYS: ["retention", "unloggedDays"],
  STUDENTAL_RETENTION_CANCELLED_DAYS: ["retention", "cancelledDays"],
  STUDENTAL_IDLE_TIMEOUT_MIN: ["auth", "idleTimeoutMin"],
  STUDENTAL_REQUIRE_MFA: ["auth", "requireMfa"],
  STUDENTAL_TIME_ZONE: ["calendar", "timeZone"],
};

// ---------------------------------------------------------------------------
// 3. Validation rules: the app refuses to start with an invalid config.
// ---------------------------------------------------------------------------
const positiveInt = z.coerce.number().int().positive();
/** true/false, also accepting the strings "true"/"false" from environment variables. */
const booleanFlag = z.union([z.boolean(), z.enum(["true", "false"]).transform((v) => v === "true")]);
const weekday = z.coerce.number().int().min(0).max(6);
const clockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "must be HH:MM");

export const configSchema = z
  .object({
    members: z.object({ min: positiveInt, max: positiveInt }),
    appointment: z.object({
      defaultDurationMin: positiveInt,
      gridMin: positiveInt,
      minDurationMin: positiveInt,
      maxDurationMin: positiveInt,
      noOverlapScope: z.enum(["participant", "workspace"]),
    }),
    patients: z.object({
      codePrefix: z.string().max(5),
      codeLength: positiveInt,
      codeAlphabet: z.string().min(10),
      localDbName: z.string().regex(/^[a-z][a-z0-9-]*$/),
      backupFilePrefix: z.string().regex(/^[a-z][a-z0-9-]*$/),
    }),
    invite: z.object({ expiryHours: positiveInt }),
    retention: z.object({
      loggedDays: positiveInt,
      unloggedDays: positiveInt,
      cancelledDays: positiveInt,
    }),
    auth: z.object({
      passwordMinLength: positiveInt,
      requireMfa: booleanFlag,
      idleTimeoutMin: z.coerce.number().int().min(0),
      lockout: z.object({
        maxAttempts: positiveInt,
        maxAttemptsPerIp: positiveInt,
        windowMin: positiveInt,
        durationMin: positiveInt,
      }),
    }),
    rateLimit: z.object({
      booking: z.object({ maxRequests: positiveInt, windowMin: positiveInt }),
    }),
    calendar: z.object({
      timeZone: z.string().refine(isValidTimeZone, "unknown time zone"),
      weekStart: weekday,
      workingDays: z.array(weekday).min(1),
      dayStart: clockTime,
      dayEnd: clockTime,
      dayViewBelowPx: positiveInt,
      longPressMs: z.coerce.number().int().min(0),
      refreshSec: positiveInt,
    }),
    i18n: z.object({
      locales: z.array(z.enum(["he", "en"])).min(1),
      defaultLocale: z.enum(["he", "en"]),
    }),
    consent: z.object({ version: z.string().min(1) }),
  })
  // Rules that involve more than one value:
  .refine(
    (c) => c.auth.lockout.maxAttempts <= c.auth.lockout.maxAttemptsPerIp,
    "auth.lockout.maxAttempts must be <= maxAttemptsPerIp",
  )
  .refine((c) => c.members.min <= c.members.max, "members.min must be <= members.max")
  .refine(
    (c) =>
      [c.appointment.defaultDurationMin, c.appointment.minDurationMin, c.appointment.maxDurationMin].every(
        (v) => v % c.appointment.gridMin === 0,
      ),
    "appointment durations must be multiples of gridMin",
  )
  .refine(
    (c) =>
      c.appointment.minDurationMin <= c.appointment.defaultDurationMin &&
      c.appointment.defaultDurationMin <= c.appointment.maxDurationMin,
    "appointment durations must satisfy min <= default <= max",
  )
  .refine((c) => c.i18n.locales.includes(c.i18n.defaultLocale), "defaultLocale must be in locales")
  .refine((c) => c.calendar.dayStart < c.calendar.dayEnd, "calendar.dayStart must be before dayEnd");

export type AppConfig = z.infer<typeof configSchema>;

function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// 4. Build the final config: defaults + env overrides, then validate.
// ---------------------------------------------------------------------------
export function loadConfig(env: Record<string, string | undefined> = process.env): AppConfig {
  const merged = structuredClone(defaults) as Record<string, unknown>;
  for (const [envName, path] of Object.entries(ENV_OVERRIDES)) {
    const value = env[envName];
    if (value === undefined || value === "") continue;
    let target = merged;
    for (const key of path.slice(0, -1)) target = target[key] as Record<string, unknown>;
    target[path[path.length - 1]] = value; // the schema converts "120" -> 120
  }
  const result = configSchema.safeParse(merged);
  if (!result.success) {
    throw new Error(`Invalid Studental configuration:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}

/** The app-wide config. Import this everywhere: `import { appConfig } from "@/config/app.config"`. */
export const appConfig: AppConfig = loadConfig();
