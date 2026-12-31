/**
 * The calendar, from two real browsers: me (Alice) and my partner (Bob).
 * Free time, booking, what each partner sees, friendly errors, moving, cancelling,
 * and the patient list on the device (with its backup file).
 *
 * Also checks the key privacy promise: the patient's name and phone are
 * never sent to the server.
 */
import { readFileSync } from "node:fs";
import { expect, test, type Browser, type BrowserContextOptions, type Locator, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { DateTime } from "luxon";
import { appConfig } from "../src/config/app.config";
import { addNewPatient, openNewAppointment, openSlotsScreen } from "./booking";
import { closeWelcome } from "./welcome";
import { readXlsx } from "../src/lib/patients/xlsx";
import { logInWithPassword } from "./login-code";

process.loadEnvFile(".env.local");

const PASSWORD = "Aa1" + "x".repeat(appConfig.auth.passwordMinLength);
const { timeZone, openAt } = appConfig.calendar;
const { gridMin, minDurationMin, newItemDurationMin } = appConfig.appointment;

function rand() {
  return Math.floor(Math.random() * 250) + 1;
}
test.use({ extraHTTPHeaders: { "x-forwarded-for": `10.${rand()}.${rand()}.${rand()}` } });

/** Today, `steps` grid steps after the time the calendar opens at: { date, time } in the calendar zone. */
function slot(steps: number) {
  const [h, m] = openAt.split(":").map(Number);
  const dt = DateTime.now().setZone(timeZone).startOf("day").plus({ hours: h, minutes: m + steps * gridMin });
  return { date: dt.toFormat("yyyy-MM-dd"), time: dt.toFormat("HH:mm") };
}
/** How many grid steps make an hour (so tests don't assume a grid size). */
const HOUR = Math.max(1, Math.round(60 / gridMin));
const SHORT = minDurationMin / gridMin;

/**
 * The browser's clock starts at the time the calendar opens at, whatever the hour is now: "+" suggests times
 * from now on, so late in the evening the open slots here would be over. (The server keeps the real time.)
 */
async function signUp(browser: Browser, name: string, options?: BrowserContextOptions) {
  const context = await browser.newContext(options);
  const { date, time } = slot(0);
  await context.clock.install({ time: DateTime.fromISO(`${date}T${time}`, { zone: timeZone }).toJSDate() });
  const page = await context.newPage();
  const email = `${name.toLowerCase()}-${Date.now()}-${rand()}@test.local`;
  await page.goto("/signup");
  await page.getByLabel("First name").fill(name);
  await page.getByLabel("Last name").fill("Tester");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("checkbox", { name: /I accept the Privacy Policy/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: /^Good \w+$/ })).toBeVisible();
  // Home opens first. A tap during the page's start-up is sometimes lost (about 1 in 8 runs): tap again until the calendar opens.
  await expect(async () => {
    await page.getByRole("link", { name: "Calendar", exact: true }).click();
    await expect(page).toHaveURL(/\/calendar$/, { timeout: 3_000 });
  }).toPass({ timeout: 15_000 });
  return { page, email, context };
}

/** The database as the test's admin (setup and checks only). */
const db = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

/** Test setup only: make Alice and Bob partners (a link; each keeps their own calendar, migration 16). */
async function pair(emailA: string, emailB: string) {
  const admin = db();
  const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const id = (e: string) => data!.users.find((u) => u.email === e)!.id;
  const [a, b] = [id(emailA), id(emailB)].sort();
  const { error } = await admin.from("partner_links").insert({ user_a: a, user_b: b });
  expect(error).toBeNull();
}

async function fillTimes(page: Page, from: { date: string; time: string }, to: { time: string }) {
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Date").fill(from.date);
  await dialog.getByLabel("From", { exact: true }).fill(from.time);
  await dialog.getByLabel("To", { exact: true }).fill(to.time);
}

/** New Appointment's "With" box: the partner chosen, and the choices (only partners open with me then). */
function withBox(page: Page) {
  return page.getByRole("dialog", { name: "New Appointment" }).getByRole("button", { name: /^With/ });
}
async function expectWith(page: Page, chosen: string, choices: string[]) {
  await expect(withBox(page)).toHaveAccessibleName(`With: ${full(chosen)}`);
  await expectChoices(page, choices);
}

/** The list under "With" has exactly these (then it is closed again). */
async function expectChoices(page: Page, choices: string[]) {
  await withBox(page).click();
  await expect(page.getByRole("listbox", { name: "With" }).getByRole("option")).toHaveText(choices.map((c) => new RegExp(`^${full(c)}`)));
  await withBox(page).click();
}
/** Partners are listed by their full name. */
const full = (name: string) => (name === "No partner" ? name : `${name} Tester`);

/** Fills the procedure (the appointment's title) in the open window. */
async function procedure(page: Page, text: string) {
  await page.getByRole("dialog").getByLabel("Procedure").fill(text);
}

/**
 * Taps an hour's row in TODAY's column, like a finger (works in week and day view).
 * The day columns sit on top of the hour rows, so the tap goes to the row at today's position.
 */
async function tapHour(page: Page, step: number) {
  const lane = page.locator(`td.fc-timegrid-slot-lane[data-time="${slot(step).time}:00"]`);
  // Middle of the screen: clear of the floating buttons at the bottom. Only up/down: sideways the
  // calendar box holds three weeks (the one shown in the middle).
  await lane.evaluate((el) => {
    // Phones: the hours scroll in an inner box; computers: in the calendar box.
    const v = el.closest<HTMLElement>(".sd-strip-v")!;
    const box = getComputedStyle(v).overflowY === "auto" ? v : el.closest<HTMLElement>(".sd-strip")!;
    box.scrollTop += el.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight / 2;
  });
  const row = (await lane.boundingBox())!;
  const today = (await page.locator(".fc-timegrid-col.fc-day-today").boundingBox())!;
  await lane.click({ force: true, position: { x: today.x - row.x + today.width / 2, y: row.height / 2 } });
}

/** Open the free-time screen, or close it (Done) to go back to the everyday calendar. */
async function freeScreen(page: Page, on: boolean) {
  if (on) await openSlotsScreen(page);
  else await page.getByRole("button", { name: "Done", exact: true }).click();
}

/** Adds free time on the free-time screen, then goes back to the everyday calendar. */
async function addFreeTime(page: Page, fromStep: number, toStep: number) {
  await freeScreen(page, true);
  await page.getByRole("button", { name: "New open slot" }).click();
  await fillTimes(page, slot(fromStep), slot(toStep));
  await page.getByRole("dialog").getByRole("button", { name: "Add open slot" }).click();
  await expect(page.locator("p[role=status]")).toHaveText("Open slot added.");
  await freeScreen(page, false);
}

test("partners share a calendar; names stay on the owner's device", async ({ browser }) => {
  const alice = await signUp(browser, "Alice");
  const bob = await signUp(browser, "Bob");
  await pair(alice.email, bob.email);

  // Record every request Alice's browser sends, to check for the patient's name later.
  const sent: string[] = [];
  alice.page.on("request", (r) => sent.push(`${r.url()} ${r.postData() ?? ""}`));

  const patientName = `Lexie Test ${rand()}`;
  const patientPhone = `050${Date.now()}`.slice(0, 10);

  // Free time: Alice hours 1–5 of the day, Bob from hour 3 until well after a tap at hour 8
  // (a tap books the default length). Both free: hours 3–5.
  const bobUntil = 9 * HOUR + newItemDurationMin / gridMin;
  await alice.page.reload();
  await addFreeTime(alice.page, 1 * HOUR, 5 * HOUR);
  await bob.page.reload();
  await addFreeTime(bob.page, 3 * HOUR, bobUntil);
  await alice.page.reload();
  // Everyday calendar: green only where both are free; no color key, and Bob's own free time isn't shown.
  await expect(alice.page.locator(".fc-bg-event.sd-bookable").first()).toBeVisible();
  await expect(alice.page.getByText("Bob is open")).toHaveCount(0);
  // Free-time screen: Bob's free time (where Alice isn't free yet) is outlined, in words; a tap offers to match it.
  await freeScreen(alice.page, true);
  await expect(alice.page.getByText("Bob is open").first()).toBeVisible();
  await tapHour(alice.page, 7 * HOUR);
  const match = alice.page.getByRole("dialog", { name: "Match Bob's open slot" });
  await expect(match.getByRole("button", { name: "I'm open then too" })).toBeVisible();
  await expect(match.getByLabel("From", { exact: true })).toHaveValue(slot(5 * HOUR).time);
  await expect(match.getByLabel("To", { exact: true })).toHaveValue(slot(bobUntil).time);
  await alice.page.getByRole("button", { name: "Close", exact: true }).click();
  await freeScreen(alice.page, false);

  // New Appointment from "+": with Bob (both open). Moved to a time Bob isn't open: he leaves "With", and a note says so.
  await openNewAppointment(alice.page);
  await expectWith(alice.page, "Bob", ["Bob", "No partner"]);
  await procedure(alice.page, "Filling");
  await fillTimes(alice.page, slot(1 * HOUR), slot(1 * HOUR + SHORT));
  await expect(alice.page.getByRole("dialog")).toContainText("Bob has no open slot at this time.");
  await expectWith(alice.page, "No partner", ["No partner"]);
  await addNewPatient(alice.page);
  await alice.page.getByRole("dialog").getByRole("button", { name: "Book" }).click();
  const soloStatus = alice.page.locator("p[role=status]");
  await expect(soloStatus).toContainText(`Booked ${appConfig.patients.codePrefix}`);
  const soloCode = (await soloStatus.innerText()).replace(/^Booked |\.$/g, "");

  // Bob isn't in it: it's hidden from him completely (no block, no code).
  await bob.page.reload();
  await expect(bob.page.locator(".fc-bg-event").first()).toBeVisible(); // calendar data loaded
  await expect(bob.page.locator(".sd-appt")).toHaveCount(0);
  await expect(bob.page.getByText(soloCode)).toHaveCount(0);
  await expect(soloStatus).toHaveCount(0, { timeout: 10_000 }); // wait for Alice's message to go away

  // In the booking window, a time I have no open slot (hour 6): no private booking, only "Pick another time".
  await openNewAppointment(alice.page);
  await procedure(alice.page, "Unplanned check");
  await fillTimes(alice.page, slot(6 * HOUR), slot(6 * HOUR + SHORT));
  await addNewPatient(alice.page);
  await alice.page.getByRole("dialog").getByRole("button", { name: "Book" }).click();
  await expect(alice.page.getByRole("dialog").locator("p[role=alert]")).toHaveText("You have no open slot at this time.");
  await expect(alice.page.getByRole("button", { name: "Book as private" })).toHaveCount(0);
  await alice.page.getByRole("dialog").getByRole("button", { name: "Close" }).click();

  // Tapping a time where only Bob is free (hour 8): it never says who is open; the link adds an open slot there.
  await tapHour(alice.page, 8 * HOUR);
  const warning = alice.page.getByRole("dialog", { name: "No open slot" });
  await expect(warning.locator("p[role=alert]")).toHaveText("You have no open slot at this time.");
  await expect(warning).not.toContainText("Bob");
  await warning.getByRole("button", { name: "add an open slot first" }).click();
  const addSlot = alice.page.getByRole("dialog", { name: "Add Open Slot" });
  // At the tapped time (the tap lands mid-hour, so anywhere in that hour).
  await expect(addSlot.getByLabel("From", { exact: true })).toHaveValue(new RegExp(`^${slot(8 * HOUR).time.slice(0, 3)}`));
  await addSlot.getByRole("button", { name: "Add open slot" }).click();
  await expect(alice.page.locator("p[role=status]")).toHaveText("Open slot added.");
  await freeScreen(alice.page, false);
  // Now it's green with Bob: book there.
  await tapHour(alice.page, 8 * HOUR);
  await expect(alice.page.getByRole("dialog", { name: "New appointment" })).toBeVisible();
  await expectWith(alice.page, "Bob", ["Bob", "No partner"]);
  await procedure(alice.page, "Scaling");
  await addNewPatient(alice.page);
  await alice.page.getByRole("dialog").getByRole("button", { name: "Book" }).click();
  await expect(alice.page.locator("p[role=status]")).toContainText(`Booked ${appConfig.patients.codePrefix}`);
  await expect(alice.page.locator("p[role=status]")).toHaveCount(0, { timeout: 10_000 });

  // Tapping a time where neither is open (last hour shown): the same message, only OK.
  await tapHour(alice.page, 12 * HOUR);
  await expect(warning.locator("p[role=alert]")).toHaveText("You have no open slot at this time.");
  await expect(warning.getByRole("button", { name: "Book as private" })).toHaveCount(0);
  await warning.getByRole("button", { name: "OK" }).click();

  // Bob sees the shared one ("Scaling").
  await bob.page.reload();
  await expect(bob.page.locator(".sd-appt", { hasText: "Scaling" })).toBeVisible();

  // Book in the shared free time, as main, with Bob assisting, a new patient with a name.
  // The procedure may not contain the patient's name.
  await openNewAppointment(alice.page);
  await fillTimes(alice.page, slot(3 * HOUR), slot(3 * HOUR + SHORT));
  await addNewPatient(alice.page, patientName, patientPhone);
  await procedure(alice.page, `Crown for ${patientName}`);
  await alice.page.getByRole("dialog").getByRole("button", { name: "Book" }).click();
  await expect(alice.page.getByRole("dialog").locator("p[role=alert]")).toContainText("contains a patient's name");
  const shared = "Crown";
  await procedure(alice.page, shared);
  await alice.page.getByRole("dialog").getByRole("button", { name: "Book" }).click();
  const status = alice.page.locator("p[role=status]");
  await expect(status).toContainText(`Booked ${appConfig.patients.codePrefix}`);
  const code = (await status.innerText()).replace(/^Booked |\.$/g, "");

  // Both see the same block: the procedure, no patient (filled for Alice's patient, outlined for Bob who assists).
  // Under the procedure, who's with me: "with Bob" for Alice, "Assisting Alice" for Bob. Opened: Alice sees the name, Bob the code.
  const alicesView = alice.page.locator(".sd-appt", { hasText: shared });
  await expect(alicesView).toHaveClass(/sd-appt-main/);
  await expect(alicesView).toContainText("with Bob");
  await expect(alicesView).not.toContainText(patientName);
  await alicesView.click();
  await expect(alice.page.getByRole("dialog")).toContainText(patientName); // summary: the name, for the owner
  await expect(alice.page.getByRole("dialog").getByRole("link", { name: "Call" })).toHaveAttribute("href", `tel:${patientPhone}`);
  await expect(alice.page.getByRole("dialog").getByRole("button", { name: "Edit", exact: true })).toBeVisible();
  await alice.page.getByRole("button", { name: "Close" }).click();
  await bob.page.reload();
  const bobsView = bob.page.locator(".sd-appt", { hasText: shared });
  await expect(bobsView).toHaveClass(/sd-appt-assistant/);
  await expect(bobsView).toContainText("Assisting Alice");
  await expect(bob.page.getByText(patientName)).toHaveCount(0);
  await bobsView.click();
  await expect(bob.page.getByRole("dialog")).toContainText(code); // the partner sees the code
  await expect(bob.page.getByRole("dialog")).toContainText("Only Alice can change this appointment.");
  await expect(bob.page.getByRole("dialog").getByRole("button", { name: "Edit", exact: true })).toHaveCount(0);
  await bob.page.getByRole("button", { name: "Close" }).click();

  // Alice (the owner) edits it: one hour later, still inside both free times, and a new procedure.
  const renamed = "Crown prep";
  await alicesView.click();
  await alice.page.getByRole("button", { name: "Edit", exact: true }).click();
  await procedure(alice.page, renamed);
  await fillTimes(alice.page, slot(4 * HOUR), slot(4 * HOUR + SHORT));
  await alice.page.getByRole("button", { name: "Save changes" }).click();
  await expect(alice.page.locator("p[role=status]")).toHaveText("Changes saved.");

  // Moving it where Bob isn't free (hour 2) is refused: both must be free.
  await alice.page.locator(".sd-appt", { hasText: renamed }).click();
  await alice.page.getByRole("button", { name: "Edit", exact: true }).click();
  await fillTimes(alice.page, slot(2 * HOUR), slot(2 * HOUR + SHORT));
  await alice.page.getByRole("button", { name: "Save changes" }).click();
  await expect(alice.page.getByRole("dialog").locator("p[role=alert]")).toContainText("Bob has no open slot");
  await alice.page.getByRole("button", { name: "Close" }).click(); // back to the appointment
  await expect(alice.page.getByRole("dialog", { name: renamed })).toBeVisible();
  await alice.page.getByRole("button", { name: "Close" }).click();

  // On the free-time screen, tapping my free time opens it. Free time under a patient appointment can't be removed.
  await alice.page.reload();
  await freeScreen(alice.page, true);
  await expect(alice.page.locator(".sd-free-block").first()).toBeVisible(); // calendar data loaded
  // Tap the middle of that hour's row, like a finger (the day column sits on top of the row).
  await tapHour(alice.page, 2 * HOUR);
  await expect(alice.page.getByRole("dialog", { name: "My open slot" })).toBeVisible();
  await expect(alice.page.getByRole("dialog").getByLabel("From", { exact: true })).toHaveValue(slot(1 * HOUR).time);
  await expect(alice.page.getByRole("dialog").getByLabel("To", { exact: true })).toHaveValue(slot(5 * HOUR).time);
  await alice.page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(alice.page.getByRole("dialog").locator("p[role=alert]")).toContainText("Move or cancel it");
  // Nothing changed, so nothing to save or remove: only OK.
  await expect(alice.page.getByRole("button", { name: "Save changes" })).toHaveCount(0);
  await expect(alice.page.getByRole("button", { name: "Remove", exact: true })).toHaveCount(0);
  await alice.page.getByRole("dialog").getByRole("button", { name: "OK" }).click();
  await expect(alice.page.getByRole("dialog")).toHaveCount(0);

  // Backup file: save it, then load it on a "new device" (a fresh browser) logged into Alice.
  await alice.page.getByRole("link", { name: "Patients", exact: true }).click();
  await expect(alice.page.getByRole("listitem", { name: `Patient ${code}` })).toContainText(patientName);
  // Search finds by phone and by name; the row opens the patient's page.
  await alice.page.getByLabel("Search patients").fill(patientPhone);
  await expect(alice.page.getByRole("listitem", { name: `Patient ${code}` })).toBeVisible();
  await alice.page.getByLabel("Search patients").fill(patientName.slice(0, 6));
  await expect(alice.page.getByRole("listitem")).toHaveCount(1);
  await alice.page.getByRole("listitem", { name: `Patient ${code}` }).getByRole("link").click();
  await expect(alice.page.getByRole("heading", { name: patientName })).toBeVisible();
  await expect(alice.page.getByRole("link", { name: patientPhone })).toHaveAttribute("href", `tel:${patientPhone}`);
  // The appointment (upcoming or past, by the time the test runs): the procedure, and Bob assisting.
  // (Refusing to delete while an appointment is upcoming is tested in the database: 070_delete_patient.sql.)
  await expect(alice.page.getByRole("listitem").filter({ hasText: renamed })).toContainText("Bob assisting");
  // The pencil next to the name makes it a field.
  await alice.page.getByRole("button", { name: "Edit name" }).click();
  await expect(alice.page.getByRole("textbox", { name: "Patient name" })).toHaveValue(patientName);
  await alice.page.keyboard.press("Escape");
  await alice.page.getByRole("link", { name: "Back to My Patients" }).click();
  // The backup file (hidden for now: config patients.backupFileOn).
  if (appConfig.patients.backupFileOn) {
    const [download] = await Promise.all([
      alice.page.waitForEvent("download"),
      alice.page.getByRole("button", { name: "Save backup file" }).click(),
    ]);
    const backupPath = await download.path();
    // An Excel file: a locked "Patients" sheet that shows the name.
    expect(download.suggestedFilename()).toMatch(/\.xlsx$/);
    const sheets = readXlsx(new Uint8Array(readFileSync(backupPath)));
    expect(sheets.get("Patients")?.flat()).toContain(patientName);

    const newDevice = await browser.newContext();
    const phone = await newDevice.newPage();
    await phone.goto("/login");
    await logInWithPassword(phone, alice.email, PASSWORD);
    await closeWelcome(phone);
    // Home opens first. A tap during the page's start-up is sometimes lost (about 1 in 8 runs): tap again until the calendar opens.
    await expect(async () => {
      await phone.getByRole("link", { name: "Calendar", exact: true }).click();
      await expect(phone).toHaveURL(/\/calendar$/, { timeout: 3_000 });
    }).toPass({ timeout: 15_000 });
    await expect(phone.locator(".sd-appt", { hasText: renamed })).toBeVisible();
    await phone.getByRole("link", { name: "Patients", exact: true }).click();
    await expect(phone.getByRole("listitem", { name: `Patient ${code}` })).toContainText("No name yet");
    await phone.getByLabel("Backup file").setInputFiles(backupPath);
    await expect(phone.locator("p[role=status]")).toHaveText("Backup loaded: 1 added, 0 updated.");
    await expect(phone.getByRole("listitem", { name: `Patient ${code}` })).toContainText(patientName);
    await newDevice.close();
  } else {
    await expect(alice.page.getByRole("button", { name: "Save backup file" })).toHaveCount(0);
  }

  // Cancel.
  await alice.page.getByRole("link", { name: "Calendar" }).click();
  await alice.page.locator(".sd-appt", { hasText: renamed }).click();
  await alice.page.getByRole("button", { name: "Cancel appointment" }).click();
  await alice.page.getByRole("button", { name: "Yes, cancel it" }).click();
  await expect(alice.page.locator("p[role=status]")).toHaveText("Appointment cancelled.");
  await expect(alice.page.locator(".sd-appt", { hasText: renamed })).toHaveCount(0);

  // Now the patient can be deleted: gone from the list, the database, and Bob's calendar data.
  await alice.page.getByRole("link", { name: "Patients", exact: true }).click();
  await alice.page.getByRole("listitem", { name: `Patient ${code}` }).getByRole("link").click();
  await expect(alice.page.getByRole("heading", { name: patientName })).toBeVisible(); // (the list has a "More" too)
  await expect(alice.page.getByText(renamed)).toHaveCount(0); // cancelled: no longer listed
  await alice.page.getByRole("button", { name: "More", exact: true }).click();
  await alice.page.getByRole("menuitem", { name: "Delete Patient" }).click();
  await alice.page.getByRole("dialog").getByRole("button", { name: "Keep patient" }).click();
  await expect(alice.page.getByRole("heading", { name: patientName })).toBeVisible();
  await alice.page.getByRole("button", { name: "More", exact: true }).click();
  await alice.page.getByRole("menuitem", { name: "Delete Patient" }).click();
  await alice.page.getByRole("dialog").getByRole("button", { name: "Delete Patient" }).click();
  await expect(alice.page).toHaveURL(/\/patients$/);
  await expect(alice.page.getByRole("listitem", { name: `Patient ${code}` })).toHaveCount(0);
  // Codes are short and only unique per person: look at Alice's patients only (other test users may share it).
  const { data: users } = await db().auth.admin.listUsers({ perPage: 1000 });
  const aliceId = users!.users.find((u) => u.email === alice.email)!.id;
  const { count } = await db().from("patients").select("id", { count: "exact", head: true }).eq("code", code).eq("owner_user_id", aliceId);
  expect(count).toBe(0);

  // The privacy promise: the name and phone never left Alice's browser.
  expect(sent.length).toBeGreaterThan(0);
  for (const r of sent) {
    expect(r).not.toContain(patientName);
    expect(r).not.toContain(encodeURIComponent(patientName));
    expect(r).not.toContain(patientPhone);
  }

  await alice.context.close();
  await bob.context.close();
});

test("an appointment can be dragged to a new time", async ({ browser }) => {
  // A desktop-sized mouse browser: dragging is easier to automate than touch.
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, isMobile: false, hasTouch: false });
  const page = await context.newPage();
  const email = `drag-${Date.now()}-${rand()}@test.local`;
  await page.goto("/signup");
  await page.getByLabel("First name").fill("Dragger");
  await page.getByLabel("Last name").fill("Tester");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("checkbox", { name: /I accept the Privacy Policy/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();
  // Home opens first. A tap during the page's start-up is sometimes lost (about 1 in 8 runs): tap again until the calendar opens.
  await expect(async () => {
    await page.getByRole("link", { name: "Calendar", exact: true }).click();
    await expect(page).toHaveURL(/\/calendar$/, { timeout: 3_000 });
  }).toPass({ timeout: 15_000 });
  // The whole day is shown, but only the hours scroll: the page doesn't, so the greeting, the
  // toolbar and the row of dates stay put. It opens with openAt just under the dates.
  const openRow = page.locator(`td.fc-timegrid-slot-lane[data-time="${openAt}:00"]`);
  const dates = page.locator(".fc-col-header");
  await expect(async () => {
    const row = (await openRow.boundingBox())!;
    const head = (await dates.boundingBox())!;
    const above = row.y - (head.y + head.height); // a sliver of the hour before, so the hour's label is whole
    expect(above).toBeGreaterThan(-2);
    expect(above).toBeLessThan(row.height / 2);
  }).toPass();
  // Scroll once the calendar is under the mouse (after the Home → Calendar slide).
  await expect
    .poll(() => page.evaluate(() => !!document.elementFromPoint(640, 700)?.closest(".sd-calendar .sd-strip")))
    .toBe(true);
  await page.mouse.move(640, 700);
  await page.mouse.wheel(0, 600);
  await expect(async () => expect((await openRow.boundingBox())!.y).toBeLessThan((await dates.boundingBox())!.y)).toPass();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  // The page doesn't scroll: the calendar's title row stays in view above the dates.
  await expect(page.getByRole("heading", { level: 1 })).toBeInViewport();
  await expect(dates).toBeInViewport();
  await page.getByRole("button", { name: "Day", exact: true }).click(); // day view: wide columns

  // No open slots yet: "+ Appointment" warns first (no private booking: only OK).
  await openNewAppointment(page);
  await expect(page.getByRole("dialog").locator("p[role=alert]")).toHaveText("You have no open slot at this time.");
  await expect(page.getByRole("dialog").getByRole("button", { name: "Book as private" })).toHaveCount(0);
  await page.getByRole("dialog").getByRole("button", { name: "OK" }).click();
  await addFreeTime(page, 0, 3 * HOUR);

  // Adding free time where I'm already free: only a pop-up, nothing changes.
  await freeScreen(page, true);
  await page.getByRole("button", { name: "New open slot" }).click();
  await fillTimes(page, slot(1 * HOUR), slot(2 * HOUR));
  await page.getByRole("dialog").getByRole("button", { name: "Add open slot" }).click();
  await expect(page.getByRole("dialog", { name: "Already open" })).toContainText("You already have an open slot at this time.");
  await page.getByRole("button", { name: "OK", exact: true }).click();
  // Next to my free time: the two are joined.
  await page.getByRole("button", { name: "New open slot" }).click();
  await fillTimes(page, slot(3 * HOUR), slot(4 * HOUR));
  await page.getByRole("dialog").getByRole("button", { name: "Add open slot" }).click();
  await expect(page.locator("p[role=status]")).toHaveText("Open slot extended.");

  // Change free time: tap it on the free-time screen, shorten it, save.
  await expect(page.locator(".sd-free-block").first()).toBeVisible();
  await tapHour(page, 1 * HOUR);
  await expect(page.getByRole("dialog", { name: "My open slot" })).toBeVisible();
  await page.getByRole("dialog").getByLabel("To", { exact: true }).fill(slot(3 * HOUR).time);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.locator("p[role=status]")).toHaveText("Open slot changed.");
  await tapHour(page, 1 * HOUR);
  await expect(page.getByRole("dialog").getByLabel("To", { exact: true })).toHaveValue(slot(3 * HOUR).time);
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await freeScreen(page, false);

  await openNewAppointment(page);
  await procedure(page, "Filling");
  await fillTimes(page, slot(1 * HOUR), slot(1 * HOUR + SHORT));
  await addNewPatient(page);
  await page.getByRole("dialog").getByRole("button", { name: "Book" }).click();
  await expect(page.locator("p[role=status]")).toContainText(`Booked ${appConfig.patients.codePrefix}`);
  await expect(page.locator("p[role=status]")).toHaveCount(0, { timeout: 10_000 }); // the message would cover the block

  const block = page.locator(".sd-appt").first();
  const before = await block.boundingBox();
  const target = page.locator(`td.fc-timegrid-slot-lane[data-time="${slot(2 * HOUR).time}:00"]`);
  const lane = await target.boundingBox();
  await page.mouse.move(before!.x + before!.width / 2, before!.y + 5);
  await page.mouse.down();
  await page.mouse.move(before!.x + before!.width / 2, lane!.y + 5, { steps: 15 });
  await page.mouse.up();
  await expect(page.locator("p[role=status]")).toHaveText("Time changed.");
  await expect(block).toContainText(slot(2 * HOUR).time);
  await context.close();
});

test("free-time screen: labels for my appointments, Templates; swipe to change weeks", async ({ browser }) => {
  const { page } = await signUp(browser, "Copier");
  // Three weeks are drawn (for sliding); the middle one is shown. Its first day:
  const firstDay = () => page.locator(".fc-col-header-cell").nth(7).getAttribute("data-date");
  // The month and year of the first day shown are the title of the calendar's top row ("December 2026").
  const firstShown = DateTime.fromISO((await firstDay())!);
  const title = page.getByRole("heading", { level: 1 });
  await expect(title).toContainText(firstShown.toFormat("yyyy"));
  await expect(title).toContainText(firstShown.setLocale(appConfig.i18n.formatLocale.en).toFormat("LLLL"));
  await addFreeTime(page, 0, 3 * HOUR);

  // An appointment inside my free time: on the free-time screen it shows as a label in the block.
  await openNewAppointment(page);
  await procedure(page, "Checkup");
  await fillTimes(page, slot(1 * HOUR), slot(2 * HOUR));
  await addNewPatient(page);
  await page.getByRole("dialog").getByRole("button", { name: "Book" }).click();
  await expect(page.locator("p[role=status]")).toContainText("Booked");
  await freeScreen(page, true);
  await expect(page.locator(".sd-free-block .sd-booked-label", { hasText: "Checkup" })).toBeVisible();

  // Slide left on the calendar (touchpad, two fingers; a finger on a phone scrolls the same box):
  // next week (the first day shown moves 7 days on). It stops exactly on a week.
  const before = await firstDay();
  const grid = (await page.locator(".sd-strip").boundingBox())!;
  const y = grid.y + 200;
  await page.mouse.move(grid.x + grid.width / 2, y);
  for (let i = 0; i < 6; i++) await page.mouse.wheel(60, 0);
  await expect.poll(firstDay).not.toBe(before);
  const afterSwipe = await firstDay();
  expect(DateTime.fromISO(afterSwipe!).diff(DateTime.fromISO(before!), "days").days).toBe(7);
  await expect
    .poll(() => page.locator(".sd-strip").evaluate((el, axis) => Math.abs(el.scrollLeft - (el.clientWidth - axis)) < 2 || el.scrollLeft, appConfig.calendar.axisPx))
    .toBe(true); // back on the middle week
  // A short slide springs back: still the same week.
  await page.mouse.wheel(30, 0);
  await page.waitForTimeout(appConfig.calendar.wheelQuietMs * 4);
  expect(await firstDay()).toBe(afterSwipe);

  // Back to this week, then forward again with the › button, for the rest of the test.
  for (let i = 0; i < 6; i++) await page.mouse.wheel(-60, 0); // fingers move right = earlier
  await expect.poll(firstDay).toBe(before);
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect.poll(firstDay).toBe(afterSwipe);

  // Copy Last Week was removed (2026-12-27; week templates do it): Templates is the first button there.
  await expect(page.getByRole("button", { name: "Copy last week" })).toHaveCount(0);
  const firstTool = page.getByText("Editing your open slots").locator("xpath=..").getByRole("button").first();
  await expect(firstTool).toHaveText("Templates");
});

test("open slots: visible to one partner only; the other doesn't see it, and it's labelled", async ({ browser }) => {
  const alice = await signUp(browser, "Alice");
  const bob = await signUp(browser, "Bob");
  const carol = await signUp(browser, "Carol");
  await pair(alice.email, bob.email);
  await pair(alice.email, carol.email);

  // Alice: a new open slot, Visible to → Choose → Bob only.
  await alice.page.reload();
  await freeScreen(alice.page, true);
  await alice.page.getByRole("button", { name: "New open slot" }).click();
  await fillTimes(alice.page, slot(1 * HOUR), slot(3 * HOUR));
  const dialog = alice.page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Visible To: All Partners" }).click();
  await dialog.getByRole("option", { name: "Choose Partners…" }).click();
  await expect(dialog.getByText("Only you see this slot.", { exact: false })).toBeVisible();
  await dialog.getByRole("checkbox", { name: "Bob Tester" }).check();
  await expect(dialog.getByText("Visible to: Bob Tester")).toBeVisible();
  await dialog.getByRole("button", { name: "Add open slot" }).click();
  await expect(alice.page.locator("p[role=status]")).toHaveText("Open slot added.");
  await expect(alice.page.locator(".sd-free-block").getByText("Visible to: Bob")).toBeVisible();

  // Bob sees it (to match); Carol doesn't.
  await bob.page.reload();
  await freeScreen(bob.page, true);
  await expect(bob.page.getByText("Alice is open").first()).toBeVisible();
  await carol.page.reload();
  await freeScreen(carol.page, true);
  await expect(carol.page.locator(".fc-timegrid-slot-lane").first()).toBeVisible();
  await expect(carol.page.getByText("Alice is open")).toHaveCount(0);

  // Alice opens the slot again: Choose Partners is kept, naming Bob; the list has Bob ticked, Carol not.
  // Back to All Partners: "Visible to: Everyone", Carol sees it.
  await alice.page.locator(".sd-free-block").first().click();
  const edit = alice.page.getByRole("dialog", { name: "My Open Slot" });
  await expect(edit.getByRole("button", { name: "Visible To: Choose Partners…" })).toBeVisible();
  await expect(edit.getByText("Visible to: Bob Tester")).toBeVisible();
  await expect(edit.getByRole("checkbox", { name: "Bob Tester" })).toBeChecked();
  await expect(edit.getByRole("checkbox", { name: "Carol Tester" })).not.toBeChecked();
  await edit.getByRole("button", { name: /^Visible To/ }).click();
  await edit.getByRole("option", { name: "All Partners" }).click();
  await edit.getByRole("button", { name: "Save changes" }).click();
  await expect(alice.page.locator("p[role=status]")).toHaveText("Open slot changed.");
  await expect(alice.page.locator(".sd-free-block").getByText("Visible to: Everyone")).toBeVisible();
  await carol.page.reload();
  await freeScreen(carol.page, true);
  await expect(carol.page.getByText("Alice is open").first()).toBeVisible();

  for (const p of [alice, bob, carol]) await p.context.close();
});

test("Show panel: each partner's green, Just Mine and appointments; saved to the account", async ({ browser }) => {
  const alice = await signUp(browser, "Alice");
  const bob = await signUp(browser, "Bob");
  const carol = await signUp(browser, "Carol");
  await pair(alice.email, bob.email);
  await pair(alice.email, carol.email);

  // Alice hours 1–6; Bob 1–3; Carol 2–5. Green: one block 1–5 named "Bob · Carol"; only Alice 5–6.
  await alice.page.reload();
  await addFreeTime(alice.page, 1 * HOUR, 6 * HOUR);
  await bob.page.reload();
  await addFreeTime(bob.page, 1 * HOUR, 3 * HOUR);
  await carol.page.reload();
  await addFreeTime(carol.page, 2 * HOUR, 5 * HOUR);
  await alice.page.reload();
  const green = alice.page.locator(".fc-bg-event.sd-bookable");
  await expect(green.filter({ hasText: "Bob · Carol" })).toHaveCount(1);
  // Just Mine is off by default; nothing hidden, so no dot.
  await expect(alice.page.locator(".fc-bg-event.sd-only-me")).toHaveCount(0);
  await expect(alice.page.getByRole("img", { name: "Some things are hidden" })).toHaveCount(0);

  // Untick Bob's green: only Carol's stays, and the button gets its dot.
  await alice.page.getByRole("button", { name: "Show" }).click();
  const panel = alice.page.getByRole("group", { name: "Show" });
  await panel.getByRole("checkbox", { name: "Both open: Bob" }).click();
  await expect(panel.getByRole("checkbox", { name: "Both open: Bob" })).toHaveAttribute("aria-checked", "false");
  await expect(green.filter({ hasText: "Bob" })).toHaveCount(0);
  await expect(green.filter({ hasText: "Carol" }).first()).toBeVisible();
  await expect(alice.page.getByRole("img", { name: "Some things are hidden" })).toBeVisible();

  // Saved to the account: still hidden after a reload (any device).
  await alice.page.waitForLoadState("networkidle"); // the save runs in the background (after any device-key calls)
  await alice.page.reload();
  await expect(green.filter({ hasText: "Carol" }).first()).toBeVisible();
  await expect(green.filter({ hasText: "Bob" })).toHaveCount(0);
  await expect(alice.page.getByRole("img", { name: "Some things are hidden" })).toBeVisible();

  // Select All (open slots): Bob's green is back, and Just Mine shows pale grey.
  await alice.page.getByRole("button", { name: "Show" }).click();
  await panel.getByRole("button", { name: "Select All" }).first().click();
  await expect(green.filter({ hasText: "Bob · Carol" })).toHaveCount(1);
  await expect(alice.page.locator(".fc-bg-event.sd-only-me").first()).toBeVisible();
  await expect(alice.page.getByRole("img", { name: "Some things are hidden" })).toHaveCount(0);
  // Appointments: a box per partner and Without a Partner.
  for (const name of ["With Bob", "With Carol", "Without a Partner"]) {
    await expect(panel.getByRole("checkbox", { name })).toHaveAttribute("aria-checked", "true");
  }
  await alice.page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);

  for (const p of [alice, bob, carol]) await p.context.close();
});

test("New Appointment: With lists the partners open then; book with one, and as assistant", async ({ browser }) => {
  const alice = await signUp(browser, "Alice");
  const bob = await signUp(browser, "Bob");
  const carol = await signUp(browser, "Carol");
  await pair(alice.email, bob.email);
  await pair(alice.email, carol.email);

  // Alice open hours 1–5; Bob 1–3; Carol 2–5. Hour 2: all three open.
  for (const [who, from, to] of [[alice, 1, 5], [bob, 1, 3], [carol, 2, 5]] as const) {
    await who.page.reload();
    await addFreeTime(who.page, from * HOUR, to * HOUR);
  }
  await alice.page.reload();
  await expect(alice.page.locator(".fc-bg-event.sd-bookable").first()).toBeVisible();

  // As main at hour 2: both partners are listed; Alice picks Carol.
  await openNewAppointment(alice.page);
  await fillTimes(alice.page, slot(2 * HOUR), slot(2 * HOUR + SHORT));
  await expectChoices(alice.page, ["Bob", "Carol", "No partner"]);
  await withBox(alice.page).click();
  await alice.page.getByRole("option", { name: /^Carol/ }).click();
  await procedure(alice.page, "Sealant");
  await addNewPatient(alice.page);
  await alice.page.getByRole("dialog").getByRole("button", { name: "Book" }).click();
  await expect(alice.page.locator("p[role=status]")).toContainText("Booked");
  await expect(alice.page.locator(".sd-appt", { hasText: "Sealant" })).toContainText("with Carol");
  await expect(alice.page.locator("p[role=status]")).toHaveCount(0, { timeout: 10_000 });

  // As assistant at hour 1: only Bob is open, so he is chosen (no "No partner"); the patient is a new one of his.
  await openNewAppointment(alice.page);
  await fillTimes(alice.page, slot(1 * HOUR), slot(1 * HOUR + SHORT));
  await alice.page.getByRole("group", { name: "My role" }).getByRole("button", { name: "Assistant" }).click();
  await expectWith(alice.page, "Bob", ["Bob"]);
  await expect(alice.page.getByRole("group", { name: "Patient" })).toContainText("New patient of Bob");
  // At hour 4 Bob isn't open: Carol takes his place.
  await fillTimes(alice.page, slot(4 * HOUR), slot(4 * HOUR + SHORT));
  await expectWith(alice.page, "Carol", ["Carol"]);
  await fillTimes(alice.page, slot(1 * HOUR), slot(1 * HOUR + SHORT));
  await expectWith(alice.page, "Bob", ["Bob"]);
  await procedure(alice.page, "Polish");
  await alice.page.getByRole("dialog").getByRole("button", { name: "Book" }).click();
  await expect(alice.page.locator("p[role=status]")).toContainText("Booked");
  await expect(alice.page.locator(".sd-appt", { hasText: "Polish" })).toContainText("Assisting Bob");
  await bob.page.reload();
  await expect(bob.page.locator(".sd-appt", { hasText: "Polish" })).toContainText("with Alice");
});

test("the + menu, the date pill, and the last hour above the pill", async ({ browser }) => {
  const { page, context } = await signUp(browser, "Alice");
  // "+" has exactly two choices.
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("menuitem")).toHaveText([/^New Appointment/, /^Open Slots/]);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menuitem")).toHaveCount(0);

  // The pill steps a week in Week and a day in Day; Today returns.
  const today = DateTime.now().setZone(timeZone).startOf("day");
  const shown = (date: DateTime) => page.locator(`th.fc-col-header-cell[data-date="${date.toFormat("yyyy-MM-dd")}"]`);
  await expect(shown(today)).toBeInViewport();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(shown(today.plus({ weeks: 1 }))).toBeInViewport();
  await expect(shown(today)).not.toBeInViewport();
  await page.getByRole("button", { name: "Today", exact: true }).click();
  await expect(shown(today)).toBeInViewport();
  await page.getByRole("button", { name: "Day", exact: true }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(shown(today.plus({ days: 1 }))).toBeInViewport();
  await page.getByRole("button", { name: "Previous", exact: true }).click();
  await expect(shown(today)).toBeInViewport();

  // Scrolled to the end, the day's last hour is above the pill.
  const pill = page.locator(".sd-date-pill:visible");
  await expect(async () => {
    await page.locator(".sd-strip-v, .sd-strip").evaluateAll((boxes) => boxes.forEach((b) => (b.scrollTop = b.scrollHeight)));
    const last = (await page.locator("td.fc-timegrid-slot-lane").last().boundingBox())!;
    expect(last.y + last.height).toBeLessThanOrEqual((await pill.boundingBox())!.y);
  }).toPass({ timeout: 10_000 });
  await context.close();
});

test("a tap outside an open menu only closes it", async ({ browser }) => {
  const { page, context } = await signUp(browser, "Alice");

  // The + menu, the filter and the initials: a tap on the calendar or the date pill behind closes them and does nothing else.
  // Measured once the hours are drawn: before that the calendar has almost no height, and "behind" would be on the open menu itself.
  await expect(page.locator("td.fc-timegrid-slot-lane").first()).toBeVisible();
  const grid = (await page.locator(".sd-calendar").boundingBox())!;
  const behind = { x: grid.x + grid.width / 3, y: grid.y + grid.height * 0.7 };
  const pill = (await page.locator(".sd-date-pill:visible").getByRole("button", { name: "Next", exact: true }).boundingBox())!;
  const today = DateTime.now().setZone(timeZone).toFormat("yyyy-MM-dd");
  for (const name of ["Add", "Show", "Account"]) {
    for (const at of [behind, { x: pill.x + pill.width / 2, y: pill.y + pill.height / 2 }]) {
      const button = page.getByRole("button", { name, exact: true });
      await button.click();
      await expect(button).toHaveAttribute("aria-expanded", "true");
      await page.touchscreen.tap(at.x, at.y);
      await expect(button).toHaveAttribute("aria-expanded", "false");
      await page.waitForTimeout(500); // time for a window to open by mistake
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(page.locator(`th.fc-col-header-cell[data-date="${today}"]`)).toBeInViewport();
    }
  }

  await context.close();
});

test("New Appointment on a computer: an opened list is in view; Escape closes only the list", async ({ browser }) => {
  // A low window, so the end of the Patient list is below its visible part.
  const { page, email, context } = await signUp(browser, "Alice", { viewport: { width: 1280, height: 560 }, isMobile: false, hasTouch: false });
  const bob = await signUp(browser, "Bob");
  await pair(email, bob.email);
  // Without a time both are open there is no New Appointment.
  for (const p of [bob.page, page]) {
    await p.reload();
    await addFreeTime(p, 1 * HOUR, 5 * HOUR);
  }
  await bob.context.close();
  // The server's replies can be held back, to have one arrive while a list is open.
  let release = () => {};
  let held = Promise.resolve();
  await page.route(/\/calendar$/, async (route) => {
    if (route.request().method() === "POST") await held;
    await route.continue();
  });

  await openNewAppointment(page);
  const window = page.getByRole("dialog", { name: "New Appointment" });
  await procedure(page, "Sealant");
  const escapeClosesOnly = async (row: Locator) => {
    await expect(row).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Escape");
    await expect(row).toHaveAttribute("aria-expanded", "false");
    await expect(window).toBeVisible();
  };

  // With: Bob, at a time he is open.
  await fillTimes(page, slot(2 * HOUR), slot(2 * HOUR + SHORT));
  await withBox(page).click();
  await window.getByRole("option", { name: /^Bob/ }).click();
  await withBox(page).click();
  await escapeClosesOnly(withBox(page));

  // Patient, right after changing to a time he isn't: the line that says so arrives after the list opened.
  const patient = window.getByRole("button", { name: /^Patient/ });
  await expect(patient).toBeEnabled();
  held = new Promise<void>((done) => (release = done));
  await fillTimes(page, slot(6 * HOUR), slot(6 * HOUR + SHORT));
  await patient.click();
  // The end of the list ("New Patient") is in view, because the window scrolled to it...
  const newPatient = window.getByRole("button", { name: "New Patient", exact: true });
  await expect(newPatient).toBeInViewport({ ratio: 1 });
  expect(await patient.evaluate((el) => el.closest(".overflow-y-auto")!.scrollTop)).toBeGreaterThan(0);
  // ...and still is when the line above has pushed the list down.
  const line = window.getByText("Bob has no open slot at this time.");
  await expect(line).toHaveCount(0);
  release();
  await expect(line).toBeVisible();
  await expect(newPatient).toBeInViewport({ ratio: 1 });
  await escapeClosesOnly(patient);

  await expect(window.getByLabel("Procedure")).toHaveValue("Sealant");
  await page.keyboard.press("Escape");
  await expect(window).toHaveCount(0);

  // My name in the sidebar: a click on the calendar only closes its menu.
  const account = page.getByRole("button", { name: "Account", exact: true });
  await account.click();
  await expect(page.getByRole("menuitem", { name: "Log out" })).toBeVisible();
  const grid = (await page.locator(".sd-calendar").boundingBox())!;
  await page.mouse.click(grid.x + grid.width / 2, grid.y + grid.height * 0.7);
  await expect(account).toHaveAttribute("aria-expanded", "false");
  await page.waitForTimeout(500); // time for a window to open by mistake
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await context.close();
});
