/**
 * Add to Calendar in the appointment box: a one-time copy into the user's own calendar app.
 * Only in the INSTALLED app (user, 2026-12-30). A phone browser shows "Install the app…" instead
 * (opens the install steps); a computer browser shows neither.
 * Computer/iPhone: an .ics file (procedure · code, never the patient's name or phone).
 * Android: Google Calendar's "new event" page opens in a new tab, filled in.
 * A booking request that still waits (and one just approved in its box) has no button.
 */
import { expect, test, type Page } from "@playwright/test";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { DateTime } from "luxon";
import { createClient } from "@supabase/supabase-js";
import { appConfig } from "../src/config/app.config";
import { ADD_TO_CALENDAR_TEXT } from "../src/lib/calendar/add-to-calendar-text";
import { en as calendarText } from "../src/lib/i18n/messages/calendar";
import { en as pwaText } from "../src/lib/i18n/messages/pwa";
import { addNewPatient, randomPhone } from "./booking";

process.loadEnvFile(".env.local");
const PASSWORD = "Aa1" + "x".repeat(appConfig.auth.passwordMinLength);
const { timeZone, openAt, addToCalendar } = appConfig.calendar;
const { gridMin, defaultDurationMin } = appConfig.appointment;
const { minNoticeHours } = appConfig.booking;
const HOUR = Math.max(1, Math.round(60 / gridMin));
/** Far enough ahead that a booking link's windows are past the shortest notice. */
const DAYS_AHEAD = Math.ceil(minNoticeHours / 24) + 1;
const BUTTON = ADD_TO_CALENDAR_TEXT.button;
const HINT = calendarText.installToAddToCalendar;
const PROCEDURE = "Checkup";

const MAC_CHROME =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function rand() {
  return Math.floor(Math.random() * 250) + 1;
}
test.use({ extraHTTPHeaders: { "x-forwarded-for": `10.${rand()}.${rand()}.${rand()}` } });

function slot(steps: number) {
  const [h, m] = openAt.split(":").map(Number);
  const dt = DateTime.now().setZone(timeZone).startOf("day").plus({ days: DAYS_AHEAD, hours: h, minutes: m + steps * gridMin });
  return { date: dt.toFormat("yyyy-MM-dd"), time: dt.toFormat("HH:mm") };
}

async function fillTimes(page: Page, from: number, to: number) {
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Date").fill(slot(from).date);
  await dialog.getByLabel("From", { exact: true }).fill(slot(from).time);
  await dialog.getByLabel("To", { exact: true }).fill(slot(to).time);
}

const db = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

/** Shows the test day on the calendar (Day view). */
async function showTestDay(page: Page) {
  await expect(async () => {
    await page.getByRole("link", { name: "Calendar", exact: true }).click();
    await expect(page).toHaveURL(/\/calendar$/, { timeout: 3_000 });
  }).toPass({ timeout: 15_000 });
  await page.getByRole("button", { name: "Day", exact: true }).click();
  for (let i = 0; i < DAYS_AHEAD; i++) await page.getByRole("button", { name: "Next", exact: true }).click();
}

/** A new account with an open slot on the test day and one patient booked in its first hour. Returns the code. */
async function setUp(page: Page, name: string, phone: string): Promise<string> {
  await page.goto("/signup");
  await page.getByLabel("First name").fill("Addison");
  await page.getByLabel("Last name").fill("Montgomery");
  await page.getByLabel("Email").fill(`addcal-${Date.now()}-${rand()}@test.local`);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("checkbox", { name: /I accept the Privacy Policy/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await showTestDay(page);

  await page.getByRole("button", { name: "Open Slots", exact: true }).click();
  await page.getByRole("button", { name: "New open slot" }).click();
  await fillTimes(page, 0, 6 * HOUR);
  await page.getByRole("dialog").getByRole("button", { name: "Add open slot" }).click();
  await expect(page.locator("p[role=status]")).toHaveText("Open slot added.");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.locator(".sd-bookable, .sd-only-me").first()).toBeVisible();

  await page.getByRole("button", { name: "New appointment" }).click();
  await fillTimes(page, 0, HOUR);
  await page.getByRole("dialog").getByLabel("Procedure").fill(PROCEDURE);
  await addNewPatient(page, name, phone);
  await page.getByRole("dialog").getByRole("button", { name: "Book" }).click();
  const status = page.locator("p[role=status]");
  await expect(status).toContainText(`Booked ${appConfig.patients.codePrefix}`);
  return (await status.innerText()).replace(/^Booked |\.$/g, "");
}

/** Opens the booked appointment's box on the calendar. */
async function openAppointment(page: Page) {
  await page.locator(".sd-appt", { hasText: PROCEDURE }).first().click();
  const box = page.getByRole("dialog", { name: PROCEDURE });
  await expect(box).toBeVisible();
  return box;
}

/** Runs the page as the installed app (what iPhone's home-screen app reports). */
function asInstalledApp() {
  test.beforeEach(async ({ context }) => {
    await context.addInitScript(() => Object.defineProperty(navigator, "standalone", { get: () => true }));
  });
}

test.describe("in the installed app on a computer", () => {
  test.use({ userAgent: MAC_CHROME });
  asInstalledApp();

  test("Add to Calendar saves an .ics with procedure · code and no name or phone", async ({ page }) => {
    const name = `Izzie Stevens ${rand()}`;
    const phone = randomPhone();
    const code = await setUp(page, name, phone);

    const box = await openAppointment(page);
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      box.getByRole("button", { name: BUTTON, exact: true }).click(),
    ]);
    expect(download.suggestedFilename()).toBe(`appointment-${slot(0).date}.ics`);
    const ics = readFileSync((await download.path())!, "utf8").replace(/\r\n /g, "");

    expect(ics).toContain(`SUMMARY:${PROCEDURE} · ${code}\r\n`);
    const start = DateTime.fromISO(`${slot(0).date}T${slot(0).time}`, { zone: timeZone }).toUTC();
    expect(ics).toContain(`DTSTART:${start.toFormat("yyyyMMdd'T'HHmmss'Z'")}\r\n`);
    expect(ics).toContain(`DTEND:${start.plus({ minutes: HOUR * gridMin }).toFormat("yyyyMMdd'T'HHmmss'Z'")}\r\n`);
    expect(ics).toMatch(new RegExp(`\\r\\nUID:[0-9a-f-]+@${addToCalendar.uidDomain.replace(/\./g, "\\.")}\\r\\n`));
    expect(ics).not.toContain(name);
    expect(ics).not.toContain(name.split(" ")[0]);
    expect(ics).not.toContain(phone);
    expect(ics).not.toContain("DESCRIPTION");
    expect(ics).not.toContain("LOCATION");

    // Adding it again gives the same event id (the calendar updates it instead of doubling it).
    const [again] = await Promise.all([
      page.waitForEvent("download"),
      box.getByRole("button", { name: BUTTON, exact: true }).click(),
    ]);
    const uid = (s: string) => s.match(/\r\nUID:([^\r]+)/)![1];
    expect(uid(readFileSync((await again.path())!, "utf8"))).toBe(uid(ics));
  });

  test("a waiting booking request has no Add to Calendar; nor right after Approve in its box", async ({ page }) => {
    const name = `Alex Karev ${rand()}`;
    const code = await setUp(page, name, randomPhone());

    // A booking link for the same patient, with one window after Checkup; the patient requests it
    // through the database function the public page uses.
    const admin = db();
    const { data: patient } = await admin.from("patients").select("id, workspace_id, owner_user_id").eq("code", code).single();
    const from = DateTime.fromISO(`${slot(2 * HOUR).date}T${slot(2 * HOUR).time}`, { zone: timeZone });
    const to = from.plus({ minutes: defaultDurationMin });
    const token = randomBytes(appConfig.booking.tokenBytes).toString("base64url");
    const { data: link, error: le } = await admin
      .from("booking_links")
      .insert({
        workspace_id: patient!.workspace_id,
        owner_user_id: patient!.owner_user_id,
        patient_id: patient!.id,
        title: "Filling",
        duration_min: defaultDurationMin,
        date_from: from.toISODate(),
        date_to: from.toISODate(),
        token,
      })
      .select("id")
      .single();
    expect(le).toBeNull();
    const { error: we } = await admin.from("booking_link_windows").insert({ link_id: link!.id, during: `[${from.toISO()},${to.toISO()})` });
    expect(we).toBeNull();
    const r = await admin.rpc("public_request_booking", { p_token: token, p_start: from.toISO() });
    expect(r.data).toBe("ok");

    await page.reload();
    await showTestDay(page);
    const block = page.locator(".sd-appt-waiting");
    await expect(block).toContainText("Filling");
    await block.click();
    const request = page.getByRole("dialog", { name: "Booking Request · Filling" });
    await expect(request.getByRole("button", { name: "Approve" })).toBeVisible();
    await expect(request.getByRole("button", { name: BUTTON })).toHaveCount(0);

    await request.getByRole("button", { name: "Approve" }).click();
    await expect(request.getByRole("status")).toContainText("Approved.");
    await expect(request.getByRole("button", { name: BUTTON })).toHaveCount(0);
    await request.getByRole("button", { name: "Done" }).click();

    // Now a normal appointment: the button is there.
    await page.locator(".sd-appt", { hasText: "Filling" }).first().click();
    await expect(page.getByRole("dialog", { name: "Filling" }).getByRole("button", { name: BUTTON, exact: true })).toBeVisible();
  });
});

test.describe("in the installed app on Android", () => {
  asInstalledApp();
  // The project's device (Pixel 7) already sends an Android user agent.
  test("Add to Calendar opens Google Calendar's new-event page, filled in", async ({ page, context }) => {
    expect(await page.evaluate(() => navigator.userAgent)).toMatch(/\bAndroid\b/);
    // Never reach Google from a test: answer its address with an empty page.
    await context.route(`${addToCalendar.googleUrl}**`, (r) => r.fulfill({ contentType: "text/html", body: "<p>ok</p>" }));
    const name = `Jackson Avery ${rand()}`;
    const phone = randomPhone();
    const code = await setUp(page, name, phone);

    const box = await openAppointment(page);
    const [google] = await Promise.all([
      context.waitForEvent("page"),
      box.getByRole("button", { name: BUTTON, exact: true }).click(),
    ]);
    await google.waitForURL(`${addToCalendar.googleUrl}**`);
    const url = new URL(google.url());
    expect(`${url.origin}${url.pathname}`).toBe(addToCalendar.googleUrl);
    expect(url.searchParams.get("action")).toBe("TEMPLATE");
    expect(url.searchParams.get("text")).toBe(`${PROCEDURE} · ${code}`);
    expect(url.searchParams.get("ctz")).toBe(timeZone);
    const start = DateTime.fromISO(`${slot(0).date}T${slot(0).time}`, { zone: timeZone }).toUTC();
    const stamp = (d: DateTime) => d.toFormat("yyyyMMdd'T'HHmmss'Z'");
    expect(url.searchParams.get("dates")).toBe(`${stamp(start)}/${stamp(start.plus({ minutes: HOUR * gridMin }))}`);
    expect(google.url()).not.toContain(encodeURIComponent(name.split(" ")[0]));
    expect(google.url()).not.toContain(phone);
    // The app's own tab stays where it was.
    await expect(box).toBeVisible();
  });
});

test.describe("in a browser (not installed)", () => {
  test("a phone gets the install line instead of the button; it opens the install steps", async ({ page }) => {
    await setUp(page, `Lexie Grey ${rand()}`, randomPhone());
    const box = await openAppointment(page);
    await expect(box.getByRole("button", { name: BUTTON })).toHaveCount(0);
    await box.getByRole("button", { name: HINT }).click();
    await expect(page.getByRole("dialog", { name: pwaText.installTitle(appConfig.pwa.shortName) })).toBeVisible();
  });

  test.describe("on a computer", () => {
    test.use({ userAgent: MAC_CHROME });
    test("neither the button nor the install line", async ({ page }) => {
      await setUp(page, `Mark Sloan ${rand()}`, randomPhone());
      const box = await openAppointment(page);
      await expect(box.getByRole("button", { name: BUTTON })).toHaveCount(0);
      await expect(box.getByRole("button", { name: HINT })).toHaveCount(0);
    });
  });
});

