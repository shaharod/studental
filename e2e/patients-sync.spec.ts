/**
 * Sync between my devices (Revision 4): always on. The first device sets itself up with no screen and sends names
 * locked; a second device that isn't added yet sees codes only and sends nothing readable. The patient's name and
 * phone never reach the server readable. (Adding and removing a device: e2e/devices.spec.ts.)
 */
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { DateTime } from "luxon";
import { appConfig } from "../src/config/app.config";
import { addNewPatient } from "./booking";
import { SYNCED_LINE } from "./account";
import { closeWelcome } from "./welcome";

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

  // The first device sets itself up silently: My Patients says names sync, with no step to take.
  await page.getByRole("link", { name: "My Patients", exact: true }).click();
  await expect(page.getByText(SYNCED_LINE)).toBeVisible({ timeout: 20_000 });
  const admin = db();
  const { data: users } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const me = users.users.find((u) => u.email === email)!;
  const { data: devices } = await admin.from("user_devices").select("wrapped_key, key_version").eq("user_id", me.id);
  expect(devices).toHaveLength(1);
  expect(devices![0].wrapped_key).toMatch(/^w1\./);

  // An open slot, then a patient with a name and phone.
  await page.getByRole("link", { name: "Calendar", exact: true }).click();
  await page.getByRole("button", { name: "Open Slots", exact: true }).click();
  await page.getByRole("button", { name: "New open slot" }).click();
  await fillTimes(page, 0, 3 * HOUR);
  await page.getByRole("dialog").getByRole("button", { name: "Add open slot" }).click();
  await expect(page.locator("p[role=status]")).toHaveText("Open slot added.");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.getByRole("button", { name: "New appointment" }).click();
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
  await page.getByRole("link", { name: "My Patients", exact: true }).click();
  await page.getByRole("listitem", { name: `Patient ${code}` }).getByRole("link").click();
  await page.getByRole("button", { name: "Edit name and phone" }).click();
  await expect(page.getByRole("dialog").getByText("sent locked to your other devices")).toBeVisible();
  await page.getByRole("dialog").getByLabel("Patient name").fill(`${name} K`);
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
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
  await page2.getByLabel("Email").fill(email);
  await page2.getByLabel("Password").fill(PASSWORD);
  await page2.getByRole("button", { name: "Log in" }).click();
  await closeWelcome(page2);
  await page2.getByRole("link", { name: "My Patients", exact: true }).click();
  await expect(page2.getByRole("listitem", { name: `Patient ${code}` })).toContainText("No name yet");
  await expect(page2.getByText(SYNCED_LINE)).toHaveCount(0);
  const before = (await row())!.locked;
  await page2.getByRole("listitem", { name: `Patient ${code}` }).getByRole("link").click();
  await page2.getByRole("button", { name: "Edit name and phone" }).click();
  await expect(page2.getByRole("dialog").getByText("once this device is added")).toBeVisible();
  await page2.getByRole("dialog").getByLabel("Patient name").fill("Meredith Grey");
  await page2.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(page2.locator("p[role=status]").filter({ hasText: `${code} saved on this device.` })).toContainText("once this device is added");
  await expect(page2.getByText("1 change waiting to send")).toBeVisible(); // it waits here until this device is added
  expect((await row())!.locked).toBe(before); // the server copy is unchanged
  expect(sent2.some((body) => body.includes("Meredith Grey"))).toBe(false);
  // Its device row doesn't exist: only the first device holds the key.
  const { data: still } = await admin.from("user_devices").select("id").eq("user_id", me.id);
  expect(still).toHaveLength(1);
  await other.close();
});
