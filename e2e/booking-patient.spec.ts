/**
 * Booking links (M2-F, F3): the patient's public page /b/<code>.
 * A new student signs up in the app; her open slot, two patients and two links offering the same
 * windows are made with her own login straight through the database functions (the Send Booking
 * Link screens are tested in booking-owner.spec.ts). Then a stranger (no login) requests a time,
 * sees Waiting, the other link no longer offers that time, and after Approve the page shows
 * Confirmed (no calendar button on the booking page).
 */
import { expect, test, type Browser, type Page } from "@playwright/test";
import { DateTime } from "luxon";
import { createClient } from "@supabase/supabase-js";
import { appConfig } from "../src/config/app.config";
import { bookingRoute } from "../src/lib/app-routes";
import { formatDay } from "../src/lib/calendar/time";
import { db as adminDb } from "./booking-link-setup";

process.loadEnvFile(".env.local");
const PASSWORD = "Aa1" + "x".repeat(appConfig.auth.passwordMinLength);
const { timeZone } = appConfig.calendar;
const { minNoticeHours } = appConfig.booking;
const DURATION = appConfig.appointment.defaultDurationMin;
const WINDOWS = 2;

/** A random letters-only word (unique enough for a test user's name). */
const letters = () => Array.from({ length: 8 }, () => String.fromCharCode(97 + Math.floor(Math.random() * 26))).join("");

function rand() {
  return Math.floor(Math.random() * 250) + 1;
}
/** Each visitor its own made-up address, so the limits on repeated tries don't mix tests up. */
const randomIp = () => `10.${rand()}.${rand()}.${rand()}`;
test.use({ extraHTTPHeaders: { "x-forwarded-for": randomIp() } });

/** The first day far enough ahead for the shortest notice, plus one, at the calendar's opening hour. */
function slotStart() {
  const [h, m] = appConfig.calendar.openAt.split(":").map(Number);
  const days = Math.ceil(minNoticeHours / 24) + 1;
  return DateTime.now().setZone(timeZone).startOf("day").plus({ days, hours: h, minutes: m });
}

async function signUp(page: Page) {
  const first = `Booker${letters()}`; // names are letters only (migration 27)
  const email = `booking-${Date.now()}-${rand()}@test.local`;
  await page.goto("/signup");
  await page.getByLabel("First name").fill(first);
  await page.getByLabel("Last name").fill("Tester");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("checkbox", { name: /I accept the Privacy Policy/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/signup"));
  return { first, fullName: `${first} Tester`, email };
}

/** The student's own database login (what her server actions use). */
async function studentDb(email: string) {
  const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false },
  });
  const { data, error } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  expect(error).toBeNull();
  // A direct login is a half login (no emailed code): mark it full like the app's server does,
  // then refresh so the token carries the "fully logged in" claim.
  const claims = JSON.parse(Buffer.from(data.session!.access_token.split(".")[1], "base64url").toString()) as { session_id: string };
  const { error: markError } = await adminDb().rpc("login_mark_verified", {
    p_session: claims.session_id,
    p_user: data.user!.id,
    p_how: "code",
  });
  expect(markError).toBeNull();
  const { error: refreshError } = await client.auth.refreshSession();
  expect(refreshError).toBeNull();
  return client;
}

/** A stranger's phone: no login, its own address. */
async function stranger(browser: Browser) {
  const ctx = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": randomIp() }, acceptDownloads: true });
  return ctx.newPage();
}

test("a patient requests a time, waits, and sees it confirmed; the other link loses that time", async ({ page, browser }) => {
  const me = await signUp(page);
  const db = await studentDb(me.email);

  // An open slot with room for exactly WINDOWS back-to-back windows.
  const start = slotStart();
  const starts = Array.from({ length: WINDOWS }, (_, i) => start.plus({ minutes: i * DURATION }));
  const { error: slotError } = await db.rpc("add_availability", {
    p_start: start.toISO(),
    p_end: start.plus({ minutes: WINDOWS * DURATION }).toISO(),
  });
  expect(slotError).toBeNull();

  // Two patients, one link each, both offering the same windows.
  const date = start.toISODate();
  const makeLink = async (address: string | null, note: string | null) => {
    const { data: patientId, error: pError } = await db.rpc("create_patient");
    expect(pError).toBeNull();
    const { data, error } = await db.rpc("create_booking_link", {
      p_patient_id: patientId,
      p_title: "Root canal", // the procedure: the patient sees it only once confirmed
      p_duration_min: DURATION,
      p_partner: null,
      p_course_id: null,
      p_date_from: date,
      p_date_to: date,
      p_address: address,
      p_note: note,
      p_starts: starts.map((s) => s.toISO()),
    });
    expect(error).toBeNull();
    return (data as { id: string; token: string }[])[0].token;
  };
  const address = "Hadassah Ein Kerem, floor 2";
  const note = "Please bring your X-rays.";
  // The page is drawn in the student's palette.
  const palette = appConfig.appearance.palettes.at(-1)!.id;
  expect((await db.rpc("set_my_palette", { p_palette: palette })).error).toBeNull();
  const first = await makeLink(address, note);
  const second = await makeLink(null, null);

  // The app's own day label: it adds the year when the day is in another year (late December runs).
  const dayLabel = formatDay(start.toISO()!, new Date().toISOString(), appConfig.calendar.timeZone, appConfig.i18n.formatLocale[appConfig.i18n.defaultLocale]);
  const hours = (s: DateTime) => `${s.toFormat("HH:mm")}–${s.plus({ minutes: DURATION }).toFormat("HH:mm")}`;

  // The second link is open in another tab before the first is used.
  const other = await stranger(browser);
  await other.goto(bookingRoute(second));
  await expect(other.getByRole("button", { name: hours(starts[0]) })).toBeVisible();

  // The patient opens the first link, logged out.
  const patient = await stranger(browser);
  await patient.goto(bookingRoute(first));
  await expect(patient.locator(`[data-palette="${palette}"] h1`)).toBeVisible();
  await expect(patient.getByRole("heading", { level: 1, name: `Your Appointment with ${me.fullName}` })).toBeVisible();
  await expect(patient.getByText(address)).toBeVisible();
  await expect(patient.getByText(note)).toBeVisible();
  await expect(patient.getByText("Root canal")).toHaveCount(0);
  // No app tabs or menus: the only link is the Privacy Policy in the page's bottom line (L3).
  await expect(patient.getByRole("link")).toHaveCount(1);
  await expect(patient.getByRole("link", { name: "Privacy Policy" })).toHaveAttribute("href", appConfig.legal.privacyPath);
  // The first day is chosen already: its times show at once.
  await expect(patient.getByRole("button", { name: dayLabel, pressed: true })).toBeVisible();
  await expect(patient.getByRole("button", { name: /^\d\d:\d\d–\d\d:\d\d$/ })).toHaveCount(WINDOWS);

  await expect(patient.getByRole("button", { name: "Request", exact: true })).toBeDisabled();
  await patient.getByRole("button", { name: hours(starts[0]) }).click();
  // One tap marks the time; the one Request button then carries it.
  await expect(patient.getByRole("button", { name: hours(starts[0]), pressed: true })).toBeVisible();
  const sent = patient.waitForResponse((r) => r.request().method() === "POST");
  await patient.getByRole("button", { name: `Request ${dayLabel}, ${starts[0].toFormat("HH:mm")}` }).click();
  await sent;
  await expect(patient.locator("p[role=status]")).toHaveText(`Request sent. ${me.first} will confirm on WhatsApp.`);
  await expect(patient.getByText("Waiting", { exact: true })).toBeVisible();
  await expect(patient.getByText(`To cancel or change, contact ${me.first}.`)).toBeVisible();
  await expect(patient.getByRole("button", { name: /cancel|change/i })).toHaveCount(0);

  // The other tab still shows the taken time: requesting it says so and shows the times again.
  await other.getByRole("button", { name: hours(starts[0]) }).click();
  const tried = other.waitForResponse((r) => r.request().method() === "POST");
  await other.getByRole("button", { name: /^Request / }).click();
  await tried;
  await expect(other.locator("p[role=alert]").filter({ hasText: "someone just took that time" })).toBeVisible();
  await expect(other.getByRole("button", { name: hours(starts[0]) })).toHaveCount(0);
  await expect(other.getByRole("button", { name: hours(starts[1]) })).toBeVisible();
  // A fresh load of the second link offers only the time still free.
  await other.reload();
  await expect(other.getByRole("button", { name: /^\d\d:\d\d–\d\d:\d\d$/ })).toHaveCount(WINDOWS - 1);

  // A logged-in visitor (the student herself) sees the same public page, without the app around it.
  await page.goto(bookingRoute(first));
  await expect(page.locator("p[role=status]")).toHaveText(`Request sent. ${me.first} will confirm on WhatsApp.`);
  await expect(page.getByRole("link")).toHaveCount(1); // only the Privacy Policy (L3)

  // She approves: the patient's page shows Confirmed, and the calendar file holds the time.
  const { data: requests, error: listError } = await db.rpc("my_booking_requests");
  expect(listError).toBeNull();
  const [request] = requests as { appointment_id: string }[];
  const { error: approveError } = await db.rpc("approve_booking_request", { p_appointment_id: request.appointment_id });
  expect(approveError).toBeNull();

  await patient.reload();
  await expect(patient.getByText("Confirmed", { exact: true })).toBeVisible();
  await expect(patient.locator("p[role=status]")).toHaveText("Your appointment is confirmed.");
  // Only now: the procedure, and the patient's code in small letters at the bottom.
  await expect(patient.getByText("Root canal")).toBeVisible();
  await expect(patient.getByText(/^Patient Code for Studental: /)).toBeVisible();
  // The user removed "Add to My Calendar" from the booking page (2026-12-30).
  await expect(patient.getByRole("button", { name: /calendar/i })).toHaveCount(0);

  await other.context().close();
  await patient.context().close();
});

test("a wrong or made-up code shows that the link is no longer active", async ({ browser }) => {
  const patient = await stranger(browser);
  for (const code of ["thisIsNotARealBookingCode_123", "bad!code"]) {
    await patient.goto(bookingRoute(code));
    await expect(patient.getByRole("heading", { level: 1 })).toHaveText("Your Appointment");
    await expect(patient.getByText("This link is no longer active. Please contact the person who sent it.")).toBeVisible();
  }
  await patient.context().close();
});
