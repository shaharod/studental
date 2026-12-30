/**
 * Sync between my devices (Revision 4): always on. The first device sets itself up with no screen and sends names
 * locked; a second device that isn't added yet sees codes only and sends nothing readable. The patient's name and
 * phone never reach the server readable. (Adding and removing a device: e2e/devices.spec.ts.)
 */
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { DateTime } from "luxon";
import { appConfig } from "../src/config/app.config";
import { addNewPatient, openNewAppointment, openSlotsScreen } from "./booking";
import { SYNCED } from "./account";
import { closeWelcome } from "./welcome";
import { logInWithPassword } from "./login-code";

process.loadEnvFile(".env.local");

const PASSWORD = "Aa1" + "x".repeat(appConfig.auth.passwordMinLength);
const { timeZone, openAt } = appConfig.calendar;
const { gridMin } = appConfig.appointment;
const HOUR = Math.max(1, Math.round(60 / gridMin));

function rand() {
  return Math.floor(Math.random() * 250) + 1;
}
test.use({ extraHTTPHeaders: { "x-forwarded-for": `10.${rand()}.${rand()}.${rand()}` } });

/** Today, `steps` grid steps after the time the calendar opens at. */
function slot(steps: number) {
  const [h, m] = openAt.split(":").map(Number);
  const dt = DateTime.now().setZone(timeZone).startOf("day").plus({ hours: h, minutes: m + steps * gridMin });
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

test("first device: sync on by itself, names sent only locked; a device not added yet sees codes only", async ({ page, browser }) => {
  const email = `sync-${Date.now()}-${rand()}@test.local`;
  const name = `Lexie Sync ${rand()}`;
  const phoneNo = `050-${1000000 + rand()}`;

  // Everything the browser sends to our server, to check names never go readable.
  const sent: string[] = [];
  page.on("request", (r) => sent.push(r.postData() ?? ""));

  await page.goto("/signup");
  await page.getByLabel("First name").fill("Syncer");
  await page.getByLabel("Last name").fill("Tester");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("checkbox", { name: /I accept the Privacy Policy/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();

  // The first device sets itself up silently: My Patients syncs names, with no step to take.
  await page.getByRole("link", { name: "Patients", exact: true }).click();
  await expect(page.locator(SYNCED)).toBeAttached({ timeout: 20_000 });
  const admin = db();
  const { data: users } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const me = users.users.find((u) => u.email === email)!;
  const { data: devices } = await admin.from("user_devices").select("wrapped_key, key_version").eq("user_id", me.id);
  expect(devices).toHaveLength(1);
  expect(devices![0].wrapped_key).toMatch(/^w1\./);

  // An open slot, then a patient with a name and phone.
  await page.getByRole("link", { name: "Calendar", exact: true }).click();
  await openSlotsScreen(page);
  await page.getByRole("button", { name: "New open slot" }).click();
  await fillTimes(page, 0, 3 * HOUR);
  await page.getByRole("dialog").getByRole("button", { name: "Add open slot" }).click();
  await expect(page.locator("p[role=status]")).toHaveText("Open slot added.");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await openNewAppointment(page);
  await fillTimes(page, HOUR, 2 * HOUR);
  await page.getByRole("dialog").getByLabel("Procedure").fill("Checkup");
  await addNewPatient(page, name, phoneNo);
  await page.getByRole("dialog").getByRole("button", { name: "Book" }).click();
  const status = page.locator("p[role=status]");
  await expect(status).toContainText(`Booked ${appConfig.patients.codePrefix}`);
  const code = (await status.innerText()).replace(/^Booked |\.$/g, "");

  // The server holds only locked text.
  const { data: patient } = await admin.from("patients").select("id").eq("code", code).single();
  const row = async () => (await admin.from("patient_details").select("locked").eq("patient_id", patient!.id).maybeSingle()).data;
  await expect.poll(async () => (await row())?.locked ?? "", { timeout: 20_000 }).toMatch(/^v1\./);
  const first = (await row())!;
  expect(first.locked).not.toContain(name);

  // Editing a name sends the new one, locked (a new locked text).
  await page.getByRole("link", { name: "Patients", exact: true }).click();
  await page.getByRole("listitem", { name: `Patient ${code}` }).getByRole("link").click();
  await page.getByRole("button", { name: "Edit name" }).click();
  await page.getByRole("textbox", { name: "Patient name" }).fill(`${name} K`);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  // Saving waits for any sync that is already talking to the server (slow when many tests run at once).
  await expect(page.locator("p[role=status]")).toHaveText(`${code} saved on all your devices.`, { timeout: 20_000 });
  await expect.poll(async () => (await row())?.locked).not.toBe(first.locked);

  // Nothing readable ever went to our server.
  expect(sent.some((body) => body.includes(name) || body.includes(phoneNo))).toBe(false);

  // Another device (not added yet): codes only, and nothing it types goes up.
  const other = await browser.newContext();
  const page2 = await other.newPage();
  const sent2: string[] = [];
  page2.on("request", (r) => sent2.push(r.postData() ?? ""));
  await page2.goto("/login");
  await logInWithPassword(page2, email, PASSWORD);
  await closeWelcome(page2);
  await page2.getByRole("link", { name: "Patients", exact: true }).click();
  await expect(page2.getByRole("listitem", { name: `Patient ${code}` })).toContainText("No name yet");
  await expect(page2.locator(SYNCED)).toHaveCount(0);
  const before = (await row())!.locked;
  await page2.getByRole("listitem", { name: `Patient ${code}` }).getByRole("link").click();
  await page2.getByRole("button", { name: "Edit name" }).click();
  await expect(page2.getByRole("textbox", { name: "Patient name" })).toHaveAttribute("placeholder", "No name yet");
  await expect(page2.getByRole("textbox", { name: "Patient name" })).toHaveValue("");
  await page2.getByRole("textbox", { name: "Patient name" }).fill("Meredith Grey");
  await page2.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page2.locator("p[role=status]").filter({ hasText: `${code} saved on this device.` })).toContainText("once this device is added");
  await expect(page2.locator('[data-waiting="1"]')).toBeAttached(); // it waits here until this device is added
  expect((await row())!.locked).toBe(before); // the server copy is unchanged
  expect(sent2.some((body) => body.includes("Meredith Grey"))).toBe(false);
  // Its device row doesn't exist: only the first device holds the key.
  const { data: still } = await admin.from("user_devices").select("id").eq("user_id", me.id);
  expect(still).toHaveLength(1);

  // The patient is deleted before that change could be sent: nothing waits any more (the mark used to stay forever).
  await page2.getByRole("button", { name: "More", exact: true }).last().click();
  await page2.getByRole("menuitem", { name: "Delete Patient" }).click();
  await page2.getByRole("dialog").getByRole("button", { name: /^(Delete Patient|Cancel appointments and delete)$/ }).click();
  await expect(page2).toHaveURL(/\/patients$/);
  await expect(page2.locator('[data-waiting="0"]')).toBeAttached();
  await page2.reload();
  await expect(page2.getByRole("heading", { name: "My Patients" })).toBeVisible();
  await expect(page2.locator('[data-waiting="0"]')).toBeAttached();
  await other.close();
});
