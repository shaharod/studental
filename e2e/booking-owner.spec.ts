/**
 * Booking links, the main's side (M2-F, F2 + F4): Send Booking Link on a patient's page (the times to
 * offer, WhatsApp to the patient's number), the patient's request as a dashed "Waiting" block on
 * the calendar, Approve there, a second link declined from Home (same link again), and the trash
 * can. The patient's own page is booking-patient's test; here the request is made straight
 * through the database function the public page uses.
 */
import { expect, test, type Page } from "@playwright/test";
import { DateTime } from "luxon";
import { createClient } from "@supabase/supabase-js";
import { appConfig } from "../src/config/app.config";
import { en as BOOKING } from "../src/lib/i18n/messages/booking";
import { whatsappNumber } from "../src/lib/booking/whatsapp";
import { addNewPatient, openNewAppointment, openSlotsScreen, randomPatientName, randomPhone } from "./booking";
import { expectCurrentView, expectUnread, inboxBack, inboxLink, inboxPage, rowButton } from "./inbox";

process.loadEnvFile(".env.local");
const PASSWORD = "Aa1" + "x".repeat(appConfig.auth.passwordMinLength);
const { timeZone, openAt } = appConfig.calendar;
const { gridMin, defaultDurationMin } = appConfig.appointment;
const { minNoticeHours, whatsappUrl, phoneCountryCode } = appConfig.booking;
const HOUR = Math.max(1, Math.round(60 / gridMin));
/** The day used: far enough ahead that every window is past the shortest notice. */
const DAYS_AHEAD = Math.ceil(minNoticeHours / 24) + 1;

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

/** What the patient does on the public page: request the first offered window. */
async function patientRequests(token: string) {
  const page = await db().rpc("public_booking_page", { p_token: token });
  expect(page.error).toBeNull();
  const windows = (page.data as { windows: { start: string }[] }).windows;
  expect(windows.length).toBeGreaterThan(0);
  const r = await db().rpc("public_request_booking", { p_token: token, p_start: windows[0].start });
  expect(r.data).toBe("ok");
}

/** Shows the test day on the calendar (Day view). */
async function showTestDay(page: Page) {
  await page.getByRole("link", { name: "Calendar", exact: true }).click();
  // Until it's on: a tap in the very moment the calendar appears does nothing yet.
  const day = page.getByRole("button", { name: "Day", exact: true });
  await expect(async () => {
    await day.click();
    await expect(day).toHaveAttribute("aria-pressed", "true", { timeout: 1_000 });
  }).toPass();
  await page.getByRole("button", { name: "Today", exact: true }).click();
  for (let i = 0; i < DAYS_AHEAD; i++) await page.getByRole("button", { name: "Next", exact: true }).click();
}

/** A new account with an open slot on the test day and one patient booked in its first hour. */
async function setUp(page: Page, name: string, phone: string) {
  await page.goto("/signup");
  await page.getByLabel("First name").fill("Booker");
  await page.getByLabel("Last name").fill("Tester");
  await page.getByLabel("Email").fill(`booker-${Date.now()}-${rand()}@test.local`);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("checkbox", { name: /I accept the Privacy Policy/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByRole("link", { name: "Calendar", exact: true }).click();

  await openSlotsScreen(page);
  await page.getByRole("button", { name: "New open slot" }).click();
  await fillTimes(page, 0, 6 * HOUR);
  await page.getByRole("dialog").getByRole("button", { name: "Add open slot" }).click();
  await expect(page.locator("p[role=status]")).toHaveText("Open slot added.");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await openNewAppointment(page, slot(0).date);
  await fillTimes(page, 0, HOUR);
  await page.getByRole("dialog").getByLabel("Procedure").fill("Checkup");
  await addNewPatient(page, name, phone);
  await page.getByRole("dialog").getByRole("button", { name: "Book" }).click();
  const status = page.locator("p[role=status]");
  await expect(status).toContainText(`Booked ${appConfig.patients.codePrefix}`);
  return (await status.innerText()).replace(/^Booked |\.$/g, "");
}

async function openPatient(page: Page, code: string, name: string) {
  await page.getByRole("link", { name: "Patients", exact: true }).click();
  await page.getByRole("listitem", { name: `Patient ${code}` }).getByRole("link").click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
}

/** Send Booking Link → all offered times ticked → Create Link. `taken`: windows already booked. Returns the link and its token. */
async function sendLink(page: Page, name: string, phone: string, taken = 0) {
  await page.getByRole("button", { name: "Send Booking Link" }).click();
  const dialog = page.getByRole("dialog", { name: "Send Booking Link" });
  await dialog.getByLabel("Procedure").fill("Filling");
  await dialog.getByLabel("To", { exact: true }).fill(slot(0).date);
  // The free part of the slot (after Checkup), cut into windows of the default length.
  const times = dialog.getByRole("group", { name: /./ }).getByRole("checkbox");
  await expect(times.first()).toBeChecked();
  const offered = await times.count();
  expect(offered).toBe(Math.floor((5 * 60) / defaultDurationMin) - taken);
  await expect(dialog.getByText(`${offered} of ${offered} selected`)).toBeVisible();
  await dialog.getByRole("button", { name: "Clear" }).click();
  await expect(dialog.getByText(`0 of ${offered} selected`)).toBeVisible();
  await dialog.getByRole("button", { name: "Select All" }).click();
  await dialog.getByRole("button", { name: "Create Link" }).click();

  const ready = page.getByRole("dialog", { name: "Link Ready" });
  const wa = ready.getByRole("link", { name: "Send on WhatsApp" });
  const href = (await wa.getAttribute("href"))!;
  // The patient's chat, by their number in international form, with the link in the message.
  expect(href.startsWith(`${whatsappUrl}${whatsappNumber(phone, phoneCountryCode)}?text=`)).toBe(true);
  const text = new URL(href).searchParams.get("text")!;
  expect(text).toContain(`Hi ${name.split(" ")[0]}!`);
  const link = text.match(/https?:\/\/\S+/)![0];
  await ready.getByRole("button", { name: "Close" }).click();
  return { link, token: decodeURIComponent(new URL(link).pathname.split("/").pop()!) };
}

const linksSection = (page: Page) => page.locator("section", { has: page.getByRole("heading", { name: "Booking Links" }) });

test("booking link: send, request waits on the calendar, approve; a second one declined from Home; trash can", async ({ page }) => {
  const name = randomPatientName();
  const phone = randomPhone();
  const code = await setUp(page, name, phone);
  await openPatient(page, code, name);

  // 1. Send a link; it waits for the patient.
  const first = await sendLink(page, name, phone);
  await expect(linksSection(page).getByRole("listitem").first()).toContainText(BOOKING.linkStatus.open);

  // 2. The patient picks a time: it waits for me, on the patient's page and as a dashed block.
  await patientRequests(first.token);
  await page.reload();
  await expect(linksSection(page).getByRole("listitem").first()).toContainText(BOOKING.linkStatus.requested);
  await showTestDay(page);
  const block = page.locator(".sd-appt-waiting");
  await expect(block).toContainText(`Waiting · Filling · ${name}`);

  // 3. Approve: the reply confirms the time; the block becomes a normal appointment.
  await block.click();
  const box = page.getByRole("dialog", { name: "Booking Request · Filling" });
  await box.getByRole("button", { name: "Approve" }).click();
  await expect(box.getByRole("status")).toContainText("Approved");
  const confirm = new URL((await box.getByRole("link", { name: "Send on WhatsApp" }).getAttribute("href"))!);
  expect(confirm.searchParams.get("text")).toContain("I scheduled your appointment for");
  expect(confirm.searchParams.get("text")).toContain(first.link);
  await box.getByRole("button", { name: "Done" }).click();
  await expect(block).toHaveCount(0);
  await expect(page.locator(".sd-appt", { hasText: "Filling" })).toBeVisible();

  // 4. A second link; the patient picks; Home lists the request; Decline sends the same link again.
  await openPatient(page, code, name);
  await expect(linksSection(page).getByRole("listitem").first()).toContainText(BOOKING.linkStatus.booked);
  const second = await sendLink(page, name, phone, 1);
  await patientRequests(second.token);
  await page.goto("/"); // a fresh load: the badge is in the layout, and this request came straight from the database
  await inboxLink(page, 1).click();
  const inbox = inboxPage(page);
  await expectCurrentView(page, "Bookings");
  await rowButton(inbox, /^New booking request, Waiting/).click();
  await expect(inbox).toContainText("Filling");
  await inbox.getByRole("button", { name: "Decline", exact: true }).click();
  await expect(inbox.getByRole("status")).toContainText("Declined");
  const decline = new URL((await inbox.getByRole("link", { name: "Send on WhatsApp" }).getAttribute("href"))!);
  expect(decline.searchParams.get("text")).toContain(second.link);
  await inbox.getByRole("button", { name: "Done" }).click();
  // Done goes back to the list: both messages stay there, read, with their outcome (M2-H). Approving
  // on the calendar marked the first one read too, so nothing counts.
  await expect(rowButton(inbox, /^New booking request, Declined, (?!.*unread$)/)).toHaveCount(1);
  await expect(rowButton(inbox, /^New booking request, Approved, (?!.*unread$)/)).toHaveCount(1);
  await expectUnread(page, 0);
  // "‹ Back" to Home, where it was opened: the icon stays, no count.
  await inboxBack(page).click();
  await expect(inboxLink(page, 0)).toBeVisible();

  // 5. The declined link waits for the patient again; the trash can cancels it.
  await openPatient(page, code, name);
  const newest = linksSection(page).getByRole("listitem").first();
  await expect(newest).toContainText(BOOKING.linkStatus.open);
  await newest.getByRole("button", { name: "Cancel link" }).click();
  await page.getByRole("dialog", { name: "Cancel Link?" }).getByRole("button", { name: "Cancel link" }).click();
  await expect(page.locator("p[role=status]")).toHaveText("Link cancelled.");
  await expect(newest).toContainText(BOOKING.linkStatus.cancelled);
  await expect(newest.getByRole("button", { name: "Cancel link" })).toHaveCount(0);
});
