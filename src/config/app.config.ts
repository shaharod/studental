/**
 * Studental central configuration.
 *
 * Every tunable number in the app lives in `defaults` below. Business logic,
 * UI and tests must read values from `appConfig`, never from literals.
 * Some values can be overridden by environment variables (see ENV_OVERRIDES).
 * Full documentation: docs/configuration.md
 */
// Relative, not "@/": next.config.ts loads this file outside the app's path shortcuts.
import { z } from "../lib/zod.ts"; // with ".ts": scripts/config-sync-db.ts loads this file with plain Node

// ---------------------------------------------------------------------------
// 1. Default values: the only place these numbers are written down.
// ---------------------------------------------------------------------------
/** Every color palette the app can show (src/app/palettes.css has one block per id). */
const PALETTE_IDS = ["classic", "espresso", "teal", "navy", "bw", "burgundy", "dusk", "leopard", "darkleo", "eli1", "eli2", "eli3", "eli4"] as const;
export type PaletteId = (typeof PALETTE_IDS)[number];

/** Idle logout, in days (user, 2026-12-27, L6 M4). The guide shows this number. */
const IDLE_LOGOUT_DAYS = 14;

/** See pwa.installedUaMark: what the tests and the guide pictures put in their phone browsers' name. A production
 *  build for them needs STUDENTAL_INSTALLED_UA_MARK set to it when it starts. */
export const TEST_INSTALLED_UA_MARK = "StudentalInstalled";

export const defaults = {
  partners: {
    /** Most partners one person can have at a time (a safety limit; also enforced by the database). */
    max: 10,
  },
  appointment: {
    /** Length of a patient booking made through a booking link. */
    defaultDurationMin: 120,
    /** Length of new free time or a new appointment made on the calendar (a tap or the + button). */
    newItemDurationMin: 60,
    /** Calendar drag/resize step and where a new item starts (now, rounded up). NOT a rule:
     *  any minute can be typed (user, 2026-12-21). */
    gridMin: 15,
    minDurationMin: 15,
    maxDurationMin: 480,
    /** "participant": a person can't be in two appointments at once.
     *  "workspace": no two appointments in a workspace may overlap at all. */
    noOverlapScope: "participant" as "participant" | "workspace",
    /** Longest appointment title (the procedure, e.g. "Composite filling"). Also enforced by the database. */
    titleMaxLength: 60,
  },
  patients: {
    /** THE SWITCH for patient names and phones (user, 2026-12-31: off until the lawyer and the university approve).
     *  false = codes only: no name or phone is typed, shown, saved or synced anywhere, no WhatsApp button (Copy
     *  Message instead), no Find Duplicates; the server refuses them and each device deletes the ones it has.
     *  Mirrored to the DB: after changing it, run `npm run config:sync-db` and apply supabase/app_settings.sql online.
     *  The Privacy Policy and Terms follow it, and everyone accepts them again (legalVersion below).
     *  TURNING IT BACK ON: also bump legal.version, or people who accepted the old names version are not asked
     *  again and never see the check of their devices. */
    namesOn: false,
    /** Patient codes look like "P-7K2M": prefix + random characters. The server only ever
     *  knows the code; the name and phone stay on the owner's device. */
    codePrefix: "P-",
    codeLength: 4,
    /** No look-alike characters (0/O, 1/I/L) so codes are easy to read aloud. */
    codeAlphabet: "ABCDEFGHJKMNPQRSTUVWXYZ23456789",
    /** Name of the on-device database (IndexedDB) that keeps names/phones. The user id is appended. */
    localDbName: "studental-patients",
    /** Wiping the names on this device (it was removed from my devices) waits at most this long for other
     *  open copies of the app to let go of them; if it can't finish, it tries again on the next start. */
    wipeWaitMs: 5000,
    /** Start of the backup file name; the date is appended. */
    backupFilePrefix: "studental-patients-backup",
    /** Start of the Export file name (My Patients → Export); the date is appended. */
    exportFilePrefix: "Studental patients",
    /** Show the backup file (save/load on My Patients, and the hints that mention it).
     *  Hidden for now (user, 2026-12-12); the code stays. */
    backupFileOn: false,
    /** An appointment title may not contain a word of one of my patients' names that is at least
     *  this many letters long (shorter words are too likely to be ordinary words). */
    nameCheckMinLetters: 3,
    /** "Already in My Patients?" warning when a new patient looks like one I have (user, 2026-12-13).
     *  Runs only on the device, on the names and phones stored there. */
    lookAlike: {
      /** Phones match when their digits are the same (+972 counts as 0) and at least this many. */
      minPhoneDigits: 7,
      /** Name words shorter than this are ignored when only part of a name was typed. */
      minNameLetters: 3,
      /** One typo allowed per this many letters of a name word ("Lexie" 1, "Montgomery" 2). */
      lettersPerTypo: 4,
      /** At most this many typos in the whole name. */
      maxTypos: 2,
      /** Show at most this many look-alike patients. */
      maxShown: 3,
    },
    /** Longest locked (encrypted) text the server accepts for one patient's name + phone. The server can't
     *  read this text; the limit only stops junk. Also enforced by the database. */
    lockedMaxChars: 2000,
  },
  profile: {
    /** Longest first name, and longest last name (characters). */
    nameMaxLength: 40,
  },
  /** Device keys (Revision 4): each device has its own key pair; a new device is approved by one I
   *  already have (QR code or short code). No recovery key. */
  devices: {
    /** On-device database (IndexedDB) that keeps THIS device's private key (never exportable). User id appended. */
    localDbName: "studental-device-key",
    /** An "Add This Device" request (QR / short code) works for this many minutes. Mirrored to the DB. */
    requestMin: 10,
    /** At most this many open (not expired) requests per user at once. Mirrored to the DB. */
    maxOpenRequests: 5,
    /** At most this many devices per user. Mirrored to the DB. */
    maxDevices: 10,
    /** While "Add This Device" is open, it checks this often whether it was approved. */
    approvalCheckSec: 3,
    /** Short code (no camera): characters made from the device's public key (5 bits each; 10 = 50 bits). */
    codeChars: 10,
    /** Short code is shown in groups of this many characters, with a dash between. */
    codeGroup: 5,
    /** 32 characters, no look-alikes (0/O, 1/I). */
    codeAlphabet: "ABCDEFGHJKLMNPQRSTUVWXYZ23456789",
    /** Longest device name (characters), e.g. "iPhone · Safari". Mirrored to the DB. */
    nameMaxLength: 40,
    /** Longest locked data-key text the server accepts (also a device's secret box). Mirrored to the DB. */
    wrappedMaxChars: 400,
    /** A device's random secret (seals, step 3), and the one-time secret in the QR code: this many random bytes. */
    secretBytes: 32,
    /** The typed code is stretched with this many PBKDF2-SHA256 rounds (each guess costs that much; ~0.5 s on a phone). */
    codeIterations: 600000,
    /** The new device stops accepting its code this many seconds after the request's minutes (clocks differ a little). */
    pendingSlackSec: 60,
    /** A device remembers this many of its login sessions (all are logged out when it's removed). Mirrored to the DB. */
    sessionsKept: 10,
    /** At most this many Start Over code emails per person per hour (all logins together). Mirrored to the DB. */
    startOverCodesPerHour: 5,
    /** The device-key engine waits at most this long for the server's answer about this device (then tries later). */
    checkTimeoutMs: 10000,
    /** Secrets saved before a call whose answer may still come (see device-key.tsx): keep at most this many. */
    candidatesKept: 5,
  },
  invite: {
    /** An invite link (to become my partner) works once, for this many minutes. */
    expiryMin: 15,
    /** While "Add a Partner" is open, it checks this often whether the partner has joined. */
    joinCheckSec: 3,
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
    /** Log out after this many minutes without activity. 0 = never (stay logged in).
     *  IDLE_LOGOUT_DAYS (user, 2026-12-27, L6 M4): a lost or forgotten phone doesn't stay logged in for good. */
    idleTimeoutMin: IDLE_LOGOUT_DAYS * 24 * 60,
    /** The same, in days, for the user guide's text. */
    idleLogoutDays: IDLE_LOGOUT_DAYS,
    /** With idle logout on: a server action (a click that saves or loads data) renews the
     *  "last activity" cookie only if it is older than this. Each renewal makes Next.js redraw
     *  the whole page, which cancels a drag in progress, so it must not happen on every click. */
    idleTouchMin: 5,
    /** Choose a New Password works only this long after the reset-email link was opened (L6 M3). */
    resetWindowMin: 15,
    /** The 6-digit code we email after a password login (Revision 4 step 2). A passkey login
     *  never needs it. */
    loginCode: {
      /** Digits in the code. */
      length: 6,
      /** The code works this long after it was sent. */
      validMin: 10,
      /** Wrong tries on one code before it stops working (a new one must be sent). */
      maxTries: 5,
      /** "Send a New Code" waits this long after the last one. */
      resendSec: 60,
      /** A browser that passed the code skips it for this many days (user, 2026-12-28), then
       *  asks once more. A new browser always gets the code. */
      trustDays: 14,
    },
    /** Passkey login: Face ID / fingerprint / phone PIN (Supabase's own passkeys). */
    passkey: {
      /** Longest passkey name ("iPhone"). */
      nameMaxLength: 40,
      /** Most passkeys one person may keep. */
      maxPerUser: 10,
      /** "Log in with Face ID next time?": after Not Now, this device asks again only after this many days. */
      offerAgainDays: 30,
      /** Where this device remembers Not Now (localStorage). */
      offerDismissKey: "sd-passkey-offer",
    },
    lockout: {
      /** Failed attempts (password or emailed code) per account within windowMin before locking. */
      maxAttempts: 5,
      /** Failed attempts from one IP address (any accounts) within windowMin before blocking it. */
      maxAttemptsPerIp: 20,
      windowMin: 15,
      /** How long the account stays locked. */
      durationMin: 15,
    },
  },
  /** Week templates + shared-slot notices (M2-D). */
  schedule: {
    /** Longest name of a week template ("Semester A"). */
    templateNameMaxLength: 40,
    /** Most templates one person may keep. */
    maxTemplates: 20,
    /** Most rows (day · from–to · Visible To) in one template. */
    maxTemplateRows: 50,
    /** Longest From–To range one Apply may cover (days). */
    maxApplyDays: 200,
    /** Schedule notices that were answered stay in the inbox archive this many days, then are removed on their own. */
    noticeKeepDays: 30,
    /** A notice sentence lists at most this many weekday / date groups, then ends with "and more". */
    noticeTextMaxGroups: 3,
  },
  /** The Inbox (M2-H): Schedule | Bookings, read / unread like Gmail. */
  inbox: {
    /** A message stays in the inbox this many days after its last change (arrived, answered,
     *  decided), then moves to the archive by itself. A booking request still waiting for
     *  Approve / Decline stays until decided or its time passes. */
    keepDays: 7,
    /** The archive keeps a message this many days after it got there, then it is removed. */
    archiveKeepDays: 30,
  },
  /** Push notifications + app badge (N1). Turned on per device (Account Settings → This Device).
   *  A notification never has a patient name, phone or procedure. Keys: env VAPID_PUBLIC_KEY /
   *  VAPID_PRIVATE_KEY (server only); without them push is simply unavailable. */
  push: {
    /** Who sends (the push services may contact this address about problems): the live site. */
    subject: "https://studental.vercel.app",
    /** A push service keeps an undelivered notification (phone off) this long, then drops it (seconds). */
    ttlSec: 86400,
    /** Most waiting notifications sent in one go (the rest go next time). */
    maxPerSend: 50,
    /** A notification that still couldn't be sent after this many tries is dropped. */
    maxTries: 5,
    /** Waiting or sent rows older than this are removed (hours). */
    queueKeepHours: 48,
    /** Most devices with notifications on, per person (the oldest is dropped beyond this). */
    maxDevicesPerUser: 10,
    /** Give up on one push service's answer after this long (ms). */
    sendTimeoutMs: 5000,
    /** On-device note (localStorage) of which user turned notifications on here: another person
     *  logging in on this device turns them off instead of getting the first person's. */
    deviceOwnerKey: "studental-push-owner",
    /** Push addresses must be at one of these hosts (or a sub-host): the browsers' push services
     *  (Chrome/Android, Firefox, Safari/iPhone, Edge/Windows). Anything else is refused (L6 L1). */
    allowedHosts: ["fcm.googleapis.com", "android.googleapis.com", "push.services.mozilla.com", "push.apple.com", "notify.windows.com"],
  },
  /** Booking links (M2-F): Meredith sends a patient a link; the patient requests one of the windows she offers. */
  booking: {
    /** Longest date range one link may cover (From–To, in days). */
    maxRangeDays: 60,
    /** A window must start at least this many hours from now to be offered or requested. */
    minNoticeHours: 24,
    /** Random bytes in a link's code (more = harder to guess). */
    tokenBytes: 24,
    /** Most windows one link may offer. */
    maxWindows: 100,
    addressMaxLength: 200,
    noteMaxLength: 300,
    /** How many past addresses are suggested in the Send Booking Link window. */
    savedAddressesMax: 10,
    /** Start of a WhatsApp chat link; the phone digits and ?text=… follow. */
    whatsappUrl: "https://wa.me/",
    /** A local phone number starting with 0 becomes this code + the number without the 0. */
    phoneCountryCode: "972",
    /** Past booking requests (Approved / Declined / Expired) stay in the inbox this many days, then
     *  are removed on their own (no warning, no archive). */
    pastKeepDays: 30,
  },
  security: {
    /** The invisible "are you a human" check (Cloudflare Turnstile) on the public booking page.
     *  Off until the user has a Turnstile account and its keys are set. */
    turnstileOn: false,
    /** HSTS (browsers use https only for this site), in seconds; production only. */
    hstsMaxAgeSec: 63072000,
    turnstile: {
      scriptUrl: "https://challenges.cloudflare.com/turnstile/v0/api.js",
      verifyUrl: "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      /** Give up on Cloudflare's answer after this long (ms). */
      verifyTimeoutMs: 5000,
    },
  },
  /** Anti-scam text rules (M5 L1). */
  text: {
    /** Besides letters (any language), a name may have only these: space, hyphen, apostrophe
     *  (straight and curly), Hebrew geresh and maqaf. No digits, dots or other signs, so a name
     *  can't carry a web address or a phone number. */
    nameSeparators: " -'\u2019\u05F3\u05BE",
    /** First name given to an account made with no name at all (e.g. in the Supabase dashboard). */
    defaultFirstName: "Student",
    /** Endings that make "word.ending" count as a web address (procedure names, the booking link's
     *  note and address are seen by partners or patients, so links are refused there). Anything
     *  with http://, https:// or www. counts too, and "word.word/…". */
    linkTlds: [
      "com", "net", "org", "info", "biz", "io", "co", "me", "ly", "to", "gl", "gg", "app", "dev", "page",
      "site", "online", "link", "click", "top", "xyz", "live", "shop", "store", "club", "vip", "ai", "tv",
      "cc", "ws", "sh", "tk", "ml", "ga", "cf", "ru", "cn", "uk", "us", "de", "fr", "in", "il",
    ],
  },
  /** Audit log (L4): who logged in, failed, changed a password… (Data Security Regulations, medium level). */
  audit: {
    /** Rows older than this are removed (also old login attempts). */
    keepMonths: 24,
    /** The removal runs at most this often, from inside an audit write (no cron on the free plan). */
    purgeEveryHours: 24,
    /** A random id per browser, so a login from a new device can be told apart. Only its hash is logged. */
    deviceCookie: "sd_device",
    /** How long that cookie lives (browsers cap it at 400 days). */
    deviceCookieDays: 400,
    /** The browser description kept with a login is cut to this many characters. */
    userAgentMaxLength: 200,
  },
  /** Nightly database backup + "keep awake" ping (GitHub Actions; L4). The workflow files repeat
   *  these values (GitHub reads only literals there); a test checks they match. */
  backup: {
    /** Days GitHub keeps each backup (public repos allow at most 90). */
    keepDays: 30,
    /** When the backup runs, in UTC (cron). 01:30 UTC = 03:30/04:30 in Israel. */
    cronUtc: "30 1 * * *",
    /** The free plan pauses a database after 7 quiet days: ping it twice a week (Mon + Thu, UTC). */
    keepAwakeCronUtc: "0 6 * * 1,4",
  },
  rateLimit: {
    booking: {
      /** Max booking requests per IP address within windowMin. */
      maxRequests: 5,
      windowMin: 10,
    },
    /** Emails strangers can make the app send (Forgot Password, sign-up), L6 M2. Beyond these,
     *  nothing is sent (Forgot Password still says "check your email"). */
    email: {
      /** Per visitor address (one home or phone network) within windowMin. */
      perIpMax: 10,
      /** Per email address within windowMin. */
      perEmailMax: 3,
      /** Forgot Password emails per email address within windowMin: their own count, apart from sign-up. */
      resetPerEmailMax: 5,
      windowMin: 60,
    },
  },
  calendar: {
    timeZone: "Asia/Jerusalem",
    /** 0 = Sunday … 6 = Saturday */
    weekStart: 0,
    workingDays: [0, 1, 2, 3, 4],
    /** Visible hours in day/week views, "HH:MM" ("24:00" = midnight at the end): the whole day. */
    dayStart: "00:00",
    dayEnd: "24:00",
    /** The calendar opens scrolled to this time, "HH:MM" (also the start of a new item in another week). */
    openAt: "07:00",
    /** The calendar fills the screen below its toolbar (only the hours scroll), but is never shorter than this (px). */
    minGridHeightPx: 320,
    /** The hours' scroll bar shows only while they move, and fades this long (ms) after they stop. */
    scrollbarHideMs: 900,
    /** Phone week view: under an appointment's title only the partner's name ("Lexie", not "with Lexie"),
     *  so the narrow column shows more of the name. Day view and computers keep the whole line. */
    phoneWeekNameOnly: true,
    /** Touch: hold this long (ms) before dragging an appointment or selecting a time range. */
    longPressMs: 350,
    /** Sliding between weeks has come to rest when no scroll events came for this long (ms; for
     *  browsers that don't say so themselves). */
    wheelQuietMs: 160,
    /** New Appointment: after the times change, wait this long (ms) before asking which partners are open. */
    partnerCheckDelayMs: 250,
    /** Reload the calendar this often (seconds) to pick up the partner's changes. */
    refreshSec: 60,
    /** Dates loaded less than this long ago (seconds: ahead of a swipe, or with the page) show without
     *  asking the server again. Older ones show at once and are refreshed. */
    freshSec: 30,
    /** Width of the hours column at the left (px). It stays put while the days slide. */
    axisPx: 48,
    /** The same on a computer. */
    axisWidePx: 60,
    /** The hours column is see-through glass while the weeks slide under it (at rest it has the same color, but
     *  hides the last week next to it). false: always solid, if sliding ever stutters on a phone. */
    glassHours: true,
    /** Height of one row in the grid (minutes). Dragging still snaps to appointment.gridMin. */
    rowMin: 60,
    /** Greeting by local hour: "Good morning" from `morning` until `afternoon`, and so on. */
    greetingHours: { morning: 5, afternoon: 12, evening: 17, night: 21 },
    /** "Add to Calendar" on an appointment: Android opens Google Calendar's "new event" page
     *  (this address); every other device gets a calendar file (.ics) made in the browser. */
    addToCalendar: {
      googleUrl: "https://calendar.google.com/calendar/render",
      /** The event id in the file ends with "@" + this, so adding it again updates it. */
      uidDomain: "studental",
      /** The downloaded file's temporary address is freed this long (ms) after the tap. iPhone's
       *  home-screen app can be slow to pick it up, so not too short. */
      fileUrlKeepMs: 60000,
    },
  },
  home: {
    /** With no patients today, the Home screen shows the next appointment within this many days. */
    nextLookaheadDays: 30,
    /** Move the "now" line and grey out finished appointments this often (seconds). */
    clockTickSec: 60,
  },
  nav: {
    /** Switching tabs (Home, Calendar, Patients, Courses): the pages fade into each other, taking this long (ms). */
    tabFadeMs: 200,
    /** Opening a card (a patient, a course, an appointment): it grows into its page, taking this long (ms). */
    openMs: 350,
    /** The red circle on the booking-requests inbox counts up to this, then says "9+". */
    requestBadgeMax: 9,
    /** Size (px) of the icon inside the phone's round Inbox button (top row). */
    headerIconSize: 22,
    /** Size (px) of the icons in the phone's bottom tab bar. */
    tabIconSize: 26,
    /** Size (px) of the icons in the computer's sidebar rows. */
    sidebarIconSize: 20,
  },
  guide: {
    /** Web folder (in public/) with the user guide's pictures (shots/, Hebrew: shots/he/) and its PDFs. The guide's
     *  text is docs/manual/manual.html (Hebrew: manual.he.html); the in-app page shows it in the user's language. */
    filesPath: "/manual",
    /** The ready-made PDF in that folder, per language (the download icon on the guide page). */
    pdfFileName: { he: "Studental-User-Guide-Hebrew.pdf", en: "Studental-User-Guide.pdf" },
  },
  i18n: {
    locales: ["he", "en"] as ("he" | "en")[],
    defaultLocale: "en" as "he" | "en",
    /** How dates and times are written per language: "en-gb" = 10/12/2026 (day first) and 24-hour times. */
    formatLocale: { he: "he", en: "en-gb" },
    /** Cookie with the chosen language (works before login; after login the profile wins and is copied here). */
    localeCookie: "sd-lang",
    /** Cookie with how Hebrew addresses the user (profile choice, copied here like the language). */
    addressAsCookie: "sd-address",
    /** Set when the language is picked on a page without an account (login, sign-up): the newest choice,
     *  so after the login it is saved to the account instead of being replaced by the account's language. */
    pickedCookie: "sd-lang-picked",
    /** How long the two cookies last. */
    cookieMaxAgeDays: 400,
    /** "Address me as" choices (Hebrew verbs/adjectives differ). Not chosen = neutral wording. */
    addressAs: ["m", "f"] as ("m" | "f")[],
  },
  /** Color palettes (redesign 2): each user picks one for the whole app (Account Settings → Color Theme). */
  appearance: {
    /** In the order of the Color Theme list. The colors themselves: src/app/palettes.css, one block per id.
     *  page = its --sd-page, for the phone's status bar and the installed app's window (a test compares them).
     *  The names shown are in the text catalog (settings.colorTheme.names). */
    palettes: [
      { id: "classic", page: "#f2f2f7" },
      { id: "espresso", page: "#f5f1ed" },
      { id: "teal", page: "#f1f5f4" },
      { id: "navy", page: "#f2f3f7" },
      { id: "bw", page: "#f4f4f5" },
      { id: "burgundy", page: "#f7f2f3" },
      { id: "dusk", page: "#f3f2f8" },
      { id: "leopard", page: "#faf5f0" },
      { id: "darkleo", page: "#141414" },
      { id: "eli1", page: "#b8b1f1" },
      { id: "eli2", page: "#c4f54f" },
      { id: "eli3", page: "#e842d6" },
      { id: "eli4", page: "#f07c28" },
    ] as { id: PaletteId; page: string }[],
    /** Until the user picks one, and before login on a new device. */
    defaultPalette: "classic" as PaletteId,
    /** Cookie with this device's last palette (login pages use it; after login the profile wins and is copied here). */
    paletteCookie: "sd-palette",
    cookieMaxAgeDays: 400,
  },
  /** Small display choices saved on the account (profiles.ui_prefs): the values allowed for each key.
   *  Also enforced by the database. */
  uiPrefs: {
    /** Home's Ongoing Courses: checklist or rings. The first is the default. */
    homeCoursesView: ["checklist", "rings"] as ("checklist" | "rings")[],
    /** What of "Finish Setting Up" can be taken off Home on every device: single tips, or the whole section. */
    hiddenTips: ["secondDevice", "invitePartner", "addCourses", "section"] as ("secondDevice" | "invitePartner" | "addCourses" | "section")[],
  },
  consent: {
    /** Bump when the booking-page consent text changes. Stored with each booking. */
    version: "1",
  },
  /** Privacy Policy + Terms (L3). */
  legal: {
    /** Version of the Privacy Policy and Terms together. Bump it when either text changes: everyone is
     *  asked to accept again at their next visit (sign-up saves the version + time). Also read by the database. */
    version: "1",
    /** Public pages (no login needed). */
    privacyPath: "/privacy",
    termsPath: "/terms",
    /** Start of the Download My Data file name; the date is appended. */
    exportFilePrefix: "Studental my data",
    /** Where people write about privacy, their data, or deleting it (the app's own address, shown on
     *  the Privacy Policy). Also the sender of the app's emails online. */
    contactEmail: "app.studental@gmail.com",
    /** Date shown as "Last updated" on both pages (change with version). */
    updatedOn: "2026-12-31",
  },
  /** Emails (L2): sign-up confirmation and password reset come from Supabase Auth (its SMTP settings);
   *  the "New login to your account" email comes from the app's own SMTP settings (env, see docs/configuration.md). */
  email: {
    /** Send "New login to your account" when someone logs in from a device not seen before (the audit log knows the devices, L4). */
    newLoginOn: true,
    /** Send "New device added" when one of my devices approves a new one (Revision 4). */
    newDeviceOn: true,
    /** Give up sending an email after this long (the login itself never waits longer). */
    sendTimeoutMs: 8000,
    /** The sender's display name ("Studental <app address>"). */
    fromName: "Studental",
    /** Where email links land (sign-up confirmation, password reset); the page logs the person in. */
    confirmPath: "/auth/confirm",
  },
  pwa: {
    /** The installed app's name (under the home-screen icon: shortName). */
    name: "Studental",
    shortName: "Studental",
    description: "Scheduling and requirement tracking for dental students",
    /** App icon: a white tooth on this fade, top to bottom (slate grey; user, 2026-12-30). */
    iconBackground: { from: "#3a4046", to: "#2a2f34" },
    iconForeground: "#ffffff",
    /** Icon sizes (pixels) listed in the install file. Android needs 192 and 512. */
    iconSizes: [192, 512],
    /** iPhone home-screen icon size (pixels). */
    appleIconSize: 180,
    /** Name start of the offline helper's storage. Only app files go there, never data. */
    cachePrefix: "studental-shell",
    /** A phone browser (not the installed app) shows patient codes only. For tests and guide pictures: a phone
     *  browser whose name (user agent) contains this text counts as the installed app there. "" = off (the live app). */
    installedUaMark: process.env.NODE_ENV === "development" ? TEST_INSTALLED_UA_MARK : "",
  },
  courses: {
    /** Longest course name ("Operative Dentistry 4"). Also enforced by the database.
     *  A requirement's procedure uses appointment.titleMaxLength, so the two can be matched later. */
    nameMaxLength: 60,
    /** Biggest number of procedures one requirement can ask for. Also enforced by the database. */
    maxRequiredCount: 500,
    /** A requirement's bar turns green at this share done (100 = only when complete). */
    doneAtPercent: 100,
    /** How many requirement colors there are (--sd-req-1 … --sd-req-N in globals.css). A course's
     *  requirements take them in order (the bars on Home, Courses and the course page); after N they repeat. */
    requirementColors: 6,
  },
  offline: {
    /** A page or data request that takes longer than this counts as "server down": the saved copy shows. */
    serverTimeoutMs: 4000,
    /** While offline, check the connection again this often (seconds). */
    recheckSec: 15,
    /** Calendar weeks kept on the device for offline: this many weeks before the current one... */
    weeksBack: 2,
    /** ...and this many after it. */
    weeksAhead: 4,
    /** Most single patient / course pages saved for offline at each app start (all of them, up to this). */
    warmMaxPages: 300,
    /** Name start of the saved-pages storage (the service worker's page copies). Wiped on logout. */
    pageCachePrefix: "studental-pages",
    /** On-device database for saved data (calendar weeks, lists). Wiped on logout. */
    localDbName: "studental-offline",
    /**
     * Offline changes (O2): on-device database for changes waiting to be sent, per user. Kept when
     * the session simply ends (sent after the next login); deleted only by Log out (which warns first).
     */
    outboxDbName: "studental-outbox",
    /** Offline changes (O2): while changes wait and the app is online, try sending again this often (seconds). */
    outboxRetrySec: 30,
    /** The Offline bar also shows the details (last updated, "N changes waiting to send"): only for us, while
     *  developing. The live app shows just "Offline" (user, 2026-12-31). */
    showDetails: process.env.NODE_ENV === "development",
  },
};

// ---------------------------------------------------------------------------
// 2. Environment overrides: env variable name -> path in the config.
// ---------------------------------------------------------------------------
export const ENV_OVERRIDES: Record<string, string[]> = {
  STUDENTAL_PATIENT_NAMES_ON: ["patients", "namesOn"],
  STUDENTAL_PARTNERS_MAX: ["partners", "max"],
  STUDENTAL_TURNSTILE_ON: ["security", "turnstileOn"],
  STUDENTAL_PUSH_SUBJECT: ["push", "subject"],
  STUDENTAL_DEFAULT_DURATION_MIN: ["appointment", "defaultDurationMin"],
  STUDENTAL_GRID_MIN: ["appointment", "gridMin"],
  STUDENTAL_INVITE_EXPIRY_MIN: ["invite", "expiryMin"],
  STUDENTAL_RETENTION_LOGGED_DAYS: ["retention", "loggedDays"],
  STUDENTAL_RETENTION_UNLOGGED_DAYS: ["retention", "unloggedDays"],
  STUDENTAL_RETENTION_CANCELLED_DAYS: ["retention", "cancelledDays"],
  STUDENTAL_IDLE_TIMEOUT_MIN: ["auth", "idleTimeoutMin"],
  STUDENTAL_IDLE_TOUCH_MIN: ["auth", "idleTouchMin"],
  STUDENTAL_LOGIN_CODE_TRUST_DAYS: ["auth", "loginCode", "trustDays"],
  STUDENTAL_TIME_ZONE: ["calendar", "timeZone"],
  STUDENTAL_PHONE_WEEK_NAME_ONLY: ["calendar", "phoneWeekNameOnly"],
  STUDENTAL_NEW_LOGIN_EMAIL_ON: ["email", "newLoginOn"],
  STUDENTAL_NEW_DEVICE_EMAIL_ON: ["email", "newDeviceOn"],
  STUDENTAL_OFFLINE_SHOW_DETAILS: ["offline", "showDetails"],
  STUDENTAL_INSTALLED_UA_MARK: ["pwa", "installedUaMark"],
  STUDENTAL_AUDIT_KEEP_MONTHS: ["audit", "keepMonths"],
};

// ---------------------------------------------------------------------------
// 3. Validation rules: the app refuses to start with an invalid config.
// ---------------------------------------------------------------------------
const positiveInt = z.coerce.number().int().positive();
/** true/false, also accepting the strings "true"/"false" from environment variables. */
const booleanFlag = z.union([z.boolean(), z.enum(["true", "false"]).transform((v) => v === "true")]);
const weekday = z.coerce.number().int().min(0).max(6);
const clockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "must be HH:MM");
/** An end time: like clockTime, or "24:00" (midnight at the end of the day). */
const endClockTime = z.string().regex(/^(([01]\d|2[0-3]):[0-5]\d|24:00)$/, "must be HH:MM or 24:00");
const hour = z.coerce.number().int().min(0).max(23);
const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "must be #RRGGBB");

export const configSchema = z
  .object({
    partners: z.object({ max: positiveInt }),
    appointment: z.object({
      defaultDurationMin: positiveInt,
      newItemDurationMin: positiveInt,
      gridMin: positiveInt,
      minDurationMin: positiveInt,
      maxDurationMin: positiveInt,
      noOverlapScope: z.enum(["participant", "workspace"]),
      titleMaxLength: positiveInt,
    }),
    patients: z.object({
      namesOn: booleanFlag,
      codePrefix: z.string().max(5),
      codeLength: positiveInt,
      codeAlphabet: z.string().min(10),
      localDbName: z.string().regex(/^[a-z][a-z0-9-]*$/),
      wipeWaitMs: positiveInt,
      backupFilePrefix: z.string().regex(/^[a-z][a-z0-9-]*$/),
      exportFilePrefix: z.string().regex(/^[A-Za-z][A-Za-z0-9 -]*$/),
      backupFileOn: z.boolean(),
      nameCheckMinLetters: positiveInt,
      lookAlike: z.object({
        minPhoneDigits: positiveInt,
        minNameLetters: positiveInt,
        lettersPerTypo: positiveInt,
        maxTypos: positiveInt,
        maxShown: positiveInt,
      }),
      lockedMaxChars: positiveInt,
    }),
    profile: z.object({ nameMaxLength: positiveInt }),
    devices: z.object({
      localDbName: z.string().regex(/^[a-z][a-z0-9-]*$/),
      requestMin: positiveInt,
      maxOpenRequests: positiveInt,
      maxDevices: positiveInt,
      approvalCheckSec: positiveInt,
      codeChars: positiveInt,
      codeGroup: positiveInt,
      codeAlphabet: z.string().length(32),
      nameMaxLength: positiveInt,
      wrappedMaxChars: positiveInt,
      secretBytes: z.number().int().min(16).max(64),
      codeIterations: z.number().int().min(100000),
      pendingSlackSec: positiveInt,
      sessionsKept: positiveInt,
      startOverCodesPerHour: positiveInt,
      checkTimeoutMs: positiveInt,
      candidatesKept: positiveInt,
    }),
    invite: z.object({ expiryMin: positiveInt, joinCheckSec: positiveInt }),
    retention: z.object({
      loggedDays: positiveInt,
      unloggedDays: positiveInt,
      cancelledDays: positiveInt,
    }),
    auth: z.object({
      passwordMinLength: positiveInt,
      idleTimeoutMin: z.coerce.number().int().min(0),
      idleTouchMin: positiveInt,
      resetWindowMin: positiveInt,
      idleLogoutDays: positiveInt,
      loginCode: z.object({
        length: positiveInt.min(6).max(10),
        validMin: positiveInt,
        maxTries: positiveInt,
        resendSec: positiveInt,
        trustDays: positiveInt,
      }),
      passkey: z.object({
        nameMaxLength: positiveInt,
        maxPerUser: positiveInt,
        offerAgainDays: positiveInt,
        offerDismissKey: z.string().regex(/^[a-z][a-z0-9-]*$/),
      }),
      lockout: z.object({
        maxAttempts: positiveInt,
        maxAttemptsPerIp: positiveInt,
        windowMin: positiveInt,
        durationMin: positiveInt,
      }),
    }),
    schedule: z.object({
      templateNameMaxLength: positiveInt,
      maxTemplates: positiveInt,
      maxTemplateRows: positiveInt,
      maxApplyDays: positiveInt,
      noticeKeepDays: positiveInt,
      noticeTextMaxGroups: positiveInt,
    }),
    inbox: z.object({ keepDays: positiveInt, archiveKeepDays: positiveInt }),
    audit: z.object({
      keepMonths: positiveInt,
      purgeEveryHours: positiveInt,
      deviceCookie: z.string().regex(/^[a-z][a-z0-9_]*$/),
      deviceCookieDays: positiveInt.max(400),
      userAgentMaxLength: positiveInt,
    }),
    backup: z.object({
      keepDays: positiveInt.max(90),
      cronUtc: z.string().regex(/^(\S+ ){4}\S+$/, "must be a 5-field cron"),
      keepAwakeCronUtc: z.string().regex(/^(\S+ ){4}\S+$/, "must be a 5-field cron"),
    }),
    push: z.object({
      subject: z.string().regex(/^(https:\/\/|mailto:)/),
      ttlSec: positiveInt,
      maxPerSend: positiveInt,
      maxTries: positiveInt,
      queueKeepHours: positiveInt,
      maxDevicesPerUser: positiveInt,
      sendTimeoutMs: positiveInt,
      deviceOwnerKey: z.string().regex(/^[a-z][a-z0-9-]*$/),
      allowedHosts: z.array(z.string().regex(/^[a-z0-9.-]+\.[a-z]+$/)).min(1),
    }),
    booking: z.object({
      maxRangeDays: positiveInt,
      minNoticeHours: z.coerce.number().int().min(0),
      tokenBytes: z.coerce.number().int().min(16),
      maxWindows: positiveInt,
      addressMaxLength: positiveInt,
      noteMaxLength: positiveInt,
      savedAddressesMax: positiveInt,
      whatsappUrl: z.url(),
      phoneCountryCode: z.string().regex(/^\d{1,3}$/),
      pastKeepDays: positiveInt,
    }),
    security: z.object({
      turnstileOn: booleanFlag,
      hstsMaxAgeSec: positiveInt,
      turnstile: z.object({ scriptUrl: z.url(), verifyUrl: z.url(), verifyTimeoutMs: positiveInt }),
    }),
    text: z.object({
      nameSeparators: z.string().min(1).refine((v) => !/[\p{L}\p{N}|]/u.test(v), "separators only"),
      linkTlds: z.array(z.string().regex(/^[a-z]{2,}$/)).min(1),
      defaultFirstName: z.string().regex(/^\p{L}+$/u, "letters only (it must pass the name rules)"),
    }),
    rateLimit: z.object({
      booking: z.object({ maxRequests: positiveInt, windowMin: positiveInt }),
      email: z.object({ perIpMax: positiveInt, perEmailMax: positiveInt, resetPerEmailMax: positiveInt, windowMin: positiveInt }),
    }),
    calendar: z.object({
      timeZone: z.string().refine(isValidTimeZone, "unknown time zone"),
      weekStart: weekday,
      workingDays: z.array(weekday).min(1),
      dayStart: clockTime,
      dayEnd: endClockTime,
      openAt: clockTime,
      minGridHeightPx: positiveInt,
      scrollbarHideMs: positiveInt,
      phoneWeekNameOnly: booleanFlag,
      longPressMs: z.coerce.number().int().min(0),
      wheelQuietMs: positiveInt,
      partnerCheckDelayMs: z.coerce.number().int().min(0),
      refreshSec: positiveInt,
      freshSec: positiveInt,
      rowMin: positiveInt,
      axisPx: positiveInt,
      axisWidePx: positiveInt,
      glassHours: z.boolean(),
      greetingHours: z
        .object({ morning: hour, afternoon: hour, evening: hour, night: hour })
        .refine((h) => h.morning < h.afternoon && h.afternoon < h.evening && h.evening < h.night, "greeting hours must increase"),
      addToCalendar: z.object({
        googleUrl: z.string().url().startsWith("https://"),
        uidDomain: z.string().regex(/^[a-z0-9.-]+$/),
        fileUrlKeepMs: positiveInt,
      }),
    }),
    home: z.object({ nextLookaheadDays: positiveInt, clockTickSec: positiveInt }),
    nav: z.object({
      tabFadeMs: positiveInt,
      openMs: positiveInt,
      requestBadgeMax: positiveInt,
      headerIconSize: positiveInt,
      tabIconSize: positiveInt,
      sidebarIconSize: positiveInt,
    }),
    guide: z.object({
      filesPath: z.string().regex(/^\/[a-z][a-z0-9-]*$/),
      pdfFileName: z.object({ he: z.string().regex(/^[\w-]+\.pdf$/), en: z.string().regex(/^[\w-]+\.pdf$/) }),
    }),
    i18n: z.object({
      locales: z.array(z.enum(["he", "en"])).min(1),
      defaultLocale: z.enum(["he", "en"]),
      formatLocale: z.object({ he: z.string().min(2), en: z.string().min(2) }),
      localeCookie: z.string().regex(/^[\w-]+$/),
      addressAsCookie: z.string().regex(/^[\w-]+$/),
      pickedCookie: z.string().regex(/^[\w-]+$/),
      cookieMaxAgeDays: positiveInt,
      addressAs: z.array(z.enum(["m", "f"])).length(2),
    }),
    appearance: z.object({
      palettes: z.array(z.object({ id: z.enum(PALETTE_IDS), page: hexColor })).min(1),
      defaultPalette: z.enum(PALETTE_IDS),
      paletteCookie: z.string().regex(/^[\w-]+$/),
      cookieMaxAgeDays: positiveInt,
    }),
    uiPrefs: z.object({
      homeCoursesView: z.array(z.enum(["checklist", "rings"])).min(1),
      hiddenTips: z.array(z.enum(["secondDevice", "invitePartner", "addCourses", "section"])),
    }),
    consent: z.object({ version: z.string().min(1) }),
    legal: z.object({
      version: z.string().regex(/^[\w.-]{1,20}$/),
      privacyPath: z.string().regex(/^\/[a-z][a-z0-9-]*$/),
      termsPath: z.string().regex(/^\/[a-z][a-z0-9-]*$/),
      exportFilePrefix: z.string().regex(/^[A-Za-z][A-Za-z0-9 -]*$/),
      contactEmail: z.email(),
      updatedOn: z.iso.date(),
    }),
    email: z.object({
      newLoginOn: booleanFlag,
      newDeviceOn: booleanFlag,
      sendTimeoutMs: positiveInt,
      fromName: z.string().min(1),
      confirmPath: z.string().regex(/^(\/[a-z][a-z0-9-]*)+$/),
    }),
    pwa: z.object({
      name: z.string().min(1),
      shortName: z.string().min(1).max(12), // longer names get cut off under the icon
      description: z.string().min(1),
      iconBackground: z.object({ from: hexColor, to: hexColor }),
      iconForeground: hexColor,
      iconSizes: z.array(positiveInt).min(1),
      appleIconSize: positiveInt,
      cachePrefix: z.string().regex(/^[a-z][a-z0-9-]*$/),
      installedUaMark: z.string(),
    }),
    courses: z.object({
      nameMaxLength: positiveInt,
      maxRequiredCount: positiveInt,
      doneAtPercent: z.coerce.number().int().min(1).max(100),
      requirementColors: positiveInt,
    }),
    offline: z.object({
      serverTimeoutMs: positiveInt,
      recheckSec: positiveInt,
      weeksBack: z.coerce.number().int().min(0),
      weeksAhead: z.coerce.number().int().min(0),
      warmMaxPages: z.coerce.number().int().min(0),
      pageCachePrefix: z.string().regex(/^[a-z][a-z0-9-]*$/),
      localDbName: z.string().regex(/^[a-z][a-z0-9-]*$/),
      outboxDbName: z.string().regex(/^[a-z][a-z0-9-]*$/),
      outboxRetrySec: positiveInt,
      showDetails: booleanFlag,
    }),
  })
  // Rules that involve more than one value:
  .refine(
    (c) => c.auth.lockout.maxAttempts <= c.auth.lockout.maxAttemptsPerIp,
    "auth.lockout.maxAttempts must be <= maxAttemptsPerIp",
  )
  .refine(
    (c) =>
      [c.appointment.defaultDurationMin, c.appointment.newItemDurationMin].every(
        (v) => c.appointment.minDurationMin <= v && v <= c.appointment.maxDurationMin,
      ),
    "appointment durations must satisfy min <= default <= max",
  )
  .refine((c) => c.i18n.locales.includes(c.i18n.defaultLocale), "defaultLocale must be in locales")
  .refine((c) => c.appearance.palettes.some((p) => p.id === c.appearance.defaultPalette), "defaultPalette must be in palettes")
  .refine((c) => c.calendar.dayStart < c.calendar.dayEnd, "calendar.dayStart must be before dayEnd")
  .refine(
    (c) => c.calendar.dayStart <= c.calendar.openAt && c.calendar.openAt < c.calendar.dayEnd,
    "calendar.openAt must be between dayStart and dayEnd",
  );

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

/** Added to legal.version while names are off: other texts, so everyone accepts again when the switch changes. */
export const CODES_ONLY_SUFFIX = "-codes";

/** The version of the Privacy Policy and Terms people accept now (saved with their consent; also in the DB). */
export function legalVersion(c: Pick<AppConfig, "legal" | "patients">): string {
  return c.legal.version + (c.patients.namesOn ? "" : CODES_ONLY_SUFFIX);
}
