/**
 * The calendar, from two real browsers: me (Alice) and my partner (Bob).
 * Free time, booking, what each partner sees, friendly errors, moving, cancelling,
 * and the patient list on the device (with its backup file).
 *
 * Also checks the key privacy promise: the patient's name and phone are
 * never sent to the server.
 */
import { readFileSync } from "node:fs";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { DateTime } from "luxon";
import { appConfig } from "../src/config/app.config";

process.loadEnvFile(".env.local");

const PASSWORD = "Aa1" + "x".repeat(appConfig.auth.passwordMinLength);
const { timeZone, dayStart } = appConfig.calendar;
const { gridMin, minDurationMin } = appConfig.appointment;

function rand() {
  return Math.floor(Math.random() * 250) + 1;
}
test.use({ extraHTTPHeaders: { "x-forwarded-for": `10.${rand()}.${rand()}.${rand()}` } });

/** Today, `steps` grid steps after the start of the visible day: { date, time } in the calendar zone. */
function slot(steps: number) {
  const [h, m] = dayStart.split(":").map(Number);
  const dt = DateTime.now().setZone(timeZone).startOf("day").plus({ hours: h, minutes: m + steps * gridMin });
  return { date: dt.toFormat("yyyy-MM-dd"), time: dt.toFormat("HH:mm") };
}
/** How many grid steps make an hour (so tests don't assume a grid size). */
const HOUR = Math.max(1, Math.round(60 / gridMin));
const SHORT = minDurationMin / gridMin;

async function signUp(browser: Browser, name: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const email = `${name.toLowerCase()}-${Date.now()}-${rand()}@test.local`;
  await page.goto("/signup");
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: `Hello, ${name}` })).toBeVisible();
  return { page, email, context };
}

/** Test setup only (the invite flow comes in M2): put Bob in Alice's workspace. */
async function pair(emailA: string, emailB: string) {
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false },
  });
  const { data } = await db.auth.admin.listUsers({ perPage: 1000 });
  const id = (e: string) => data!.users.find((u) => u.email === e)!.id;
  const { data: ws } = await db.from("workspace_members").select("workspace_id").eq("user_id", id(emailA)).single();
  await db.from("workspace_members").delete().eq("user_id", id(emailB));
  const { error } = await db.from("workspace_members").insert({ workspace_id: ws!.workspace_id, user_id: id(emailB), status: "active" });
  expect(error).toBeNull();
}

async function fillTimes(page: Page, from: { date: string; time: string }, to: { time: string }) {
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Date").fill(from.date);
  await dialog.getByLabel("From").fill(from.time);
  await dialog.getByLabel("To").fill(to.time);
}

async function addFreeTime(page: Page, fromStep: number, toStep: number) {
  await page.getByRole("button", { name: "+ Free time" }).click();
  await fillTimes(page, slot(fromStep), slot(toStep));
  await page.getByRole("button", { name: "Add free time" }).click();
  await expect(page.locator("p[role=status]")).toHaveText("Free time added.");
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

  // Free time: Alice hours 1–5 of the day, Bob hours 3–7. Both free: hours 3–5.
  await alice.page.reload();
  await addFreeTime(alice.page, 1 * HOUR, 5 * HOUR);
  await bob.page.reload();
  await addFreeTime(bob.page, 3 * HOUR, 7 * HOUR);
  await alice.page.reload();
  await expect(alice.page.getByText("Both free")).toBeVisible();
  await expect(alice.page.locator(".fc-bg-event.sd-free-both").first()).toBeVisible();

  // Booking where Bob isn't free: a friendly error that names him.
  await alice.page.getByRole("button", { name: "+ Appointment" }).click();
  await fillTimes(alice.page, slot(1 * HOUR), slot(1 * HOUR + SHORT));
  await alice.page.getByRole("dialog").getByRole("button", { name: "Book" }).click();
  await expect(alice.page.getByRole("dialog").locator("p[role=alert]")).toContainText("Bob isn't marked as free");
  await expect(alice.page.getByRole("button", { name: "Book without Bob" })).toBeVisible();

  // Where only I am not free (hour 6: Bob free, Alice not), I'm offered to mark myself free and book.
  await fillTimes(alice.page, slot(6 * HOUR), slot(6 * HOUR + SHORT));
  await alice.page.getByRole("dialog").getByRole("button", { name: "Book" }).click();
  await expect(alice.page.getByRole("dialog").locator("p[role=alert]")).toHaveText("You haven't marked this time as free.");
  await alice.page.getByRole("button", { name: "Mark me free and book" }).click();
  await expect(alice.page.locator("p[role=status]")).toContainText(`Booked ${appConfig.patients.codePrefix}`);
  await expect(alice.page.locator("p[role=status]")).toHaveCount(0); // wait for that message to go away
  await alice.page.getByRole("button", { name: "+ Appointment" }).click();

  // Book in the shared free time, as main, with Bob assisting, a new patient with a name.
  await fillTimes(alice.page, slot(3 * HOUR), slot(3 * HOUR + SHORT));
  await alice.page.getByLabel("Patient name (optional)").fill(patientName);
  await alice.page.getByLabel("Phone (optional)").fill(patientPhone);
  await alice.page.getByRole("dialog").getByRole("button", { name: "Book" }).click();
  const status = alice.page.locator("p[role=status]");
  await expect(status).toContainText(`Booked ${appConfig.patients.codePrefix}`);
  const code = (await status.innerText()).replace(/^Booked |\.$/g, "");

  // Alice sees the name; Bob sees only the code.
  await expect(alice.page.locator(".sd-appt", { hasText: patientName })).toBeVisible();
  await bob.page.reload();
  const bobsView = bob.page.locator(".sd-appt", { hasText: code });
  await expect(bobsView).toContainText("Assistant");
  await expect(bob.page.getByText(patientName)).toHaveCount(0);

  // Bob moves it (any participant can) one hour later: still inside both free times.
  await bobsView.click();
  await fillTimes(bob.page, slot(4 * HOUR), slot(4 * HOUR + SHORT));
  await bob.page.getByRole("button", { name: "Save new time" }).click();
  await expect(bob.page.locator("p[role=status]")).toHaveText("Time changed.");

  // Moving past Bob's free time... is fine for Bob, but past Alice's (hour 5) is refused.
  await bob.page.locator(".sd-appt", { hasText: code }).click();
  await fillTimes(bob.page, slot(5 * HOUR), slot(5 * HOUR + SHORT));
  await bob.page.getByRole("button", { name: "Save new time" }).click();
  await expect(bob.page.getByRole("dialog").locator("p[role=alert]")).toContainText("Alice hasn't marked this time as free");
  await bob.page.getByRole("button", { name: "Close" }).click();

  // Free time under a patient appointment can't be removed.
  await alice.page.reload();
  await alice.page.getByRole("button", { name: "+ Free time" }).click();
  await fillTimes(alice.page, slot(1 * HOUR), slot(5 * HOUR));
  await alice.page.getByRole("button", { name: "Remove free time" }).click();
  await expect(alice.page.getByRole("dialog").locator("p[role=alert]")).toContainText("Move or cancel it");
  await alice.page.getByRole("button", { name: "Close" }).click();

  // Backup file: save it, then load it on a "new device" (a fresh browser) logged into Alice.
  await alice.page.getByRole("link", { name: "Patients" }).click();
  await expect(alice.page.getByLabel(`Name for ${code}`)).toHaveValue(patientName);
  const [download] = await Promise.all([
    alice.page.waitForEvent("download"),
    alice.page.getByRole("button", { name: "Save backup file" }).click(),
  ]);
  const backupPath = await download.path();
  expect(readFileSync(backupPath, "utf8")).toContain(patientName);

  const newDevice = await browser.newContext();
  const phone = await newDevice.newPage();
  await phone.goto("/login");
  await phone.getByLabel("Email").fill(alice.email);
  await phone.getByLabel("Password").fill(PASSWORD);
  await phone.getByRole("button", { name: "Log in" }).click();
  await expect(phone.locator(".sd-appt", { hasText: code })).toBeVisible(); // only the code, at first
  await phone.getByRole("link", { name: "Patients" }).click();
  await expect(phone.getByLabel(`Name for ${code}`)).toHaveValue("");
  await phone.getByLabel("Backup file").setInputFiles(backupPath);
  await expect(phone.locator("p[role=status]")).toHaveText("Backup loaded: 1 added, 0 updated.");
  await expect(phone.getByLabel(`Name for ${code}`)).toHaveValue(patientName);
  await newDevice.close();

  // Cancel.
  await alice.page.getByRole("link", { name: "Calendar" }).click();
  await alice.page.locator(".sd-appt", { hasText: patientName }).click();
  await alice.page.getByRole("button", { name: "Cancel appointment" }).click();
  await alice.page.getByRole("button", { name: "Yes, cancel it" }).click();
  await expect(alice.page.locator("p[role=status]")).toHaveText("Appointment cancelled.");
  await expect(alice.page.locator(".sd-appt", { hasText: patientName })).toHaveCount(0);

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

test("a personal event can be dragged to a new time", async ({ browser }) => {
  // A desktop-sized mouse browser: dragging is easier to automate than touch.
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, isMobile: false, hasTouch: false });
  const page = await context.newPage();
  const email = `drag-${Date.now()}-${rand()}@test.local`;
  await page.goto("/signup");
  await page.getByLabel("Your name").fill("Dragger");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.locator(".fc-timeGridDay-button").click(); // day view: wide columns

  // No free time yet: "+ Appointment" explains, and "Set free time" opens the free-time window.
  await page.getByRole("button", { name: "+ Appointment" }).click();
  await expect(page.getByRole("dialog").locator("p[role=alert]")).toHaveText(
    "Make free time in order to schedule an appointment.",
  );
  await page.getByRole("button", { name: "Set free time" }).click();
  await expect(page.getByRole("dialog", { name: "My free time" })).toBeVisible();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await addFreeTime(page, 0, 2 * HOUR);

  await page.getByRole("button", { name: "+ Appointment" }).click();
  await page.getByText("Personal", { exact: true }).click();
  await fillTimes(page, slot(1 * HOUR), slot(1 * HOUR + SHORT));
  await page.getByRole("dialog").getByRole("button", { name: "Book" }).click();
  await expect(page.locator("p[role=status]")).toHaveText("Booked.");

  const block = page.locator(".sd-appt", { hasText: "Personal" });
  const before = await block.boundingBox();
  const target = page.locator(`td.fc-timegrid-slot-lane[data-time="${slot(3 * HOUR).time}:00"]`);
  const lane = await target.boundingBox();
  await page.mouse.move(before!.x + before!.width / 2, before!.y + 5);
  await page.mouse.down();
  await page.mouse.move(before!.x + before!.width / 2, lane!.y + 5, { steps: 15 });
  await page.mouse.up();
  await expect(page.locator("p[role=status]")).toHaveText("Time changed.");
  await expect(block).toContainText(slot(3 * HOUR).time);
  await context.close();
});
