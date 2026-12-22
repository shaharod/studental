/**
 * Turning on sync and adding a second device (Revision 3, steps 3.4-3.5): the recovery key with its warning, the
 * "type the last characters" check, and locked uploads. The patient's name and phone
 * still never reach the server readable: only locked text that the key unlocks.
 */
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { DateTime } from "luxon";
import { appConfig } from "../src/config/app.config";
import { addNewPatient } from "./booking";
import { deriveLockKey, formatRecoveryKey, lastChars, parseRecoveryKey, unlockDetails } from "../src/lib/patients/sync-crypto";
import { backFromSettingsScreen, logOut, openAccountSettings, openSettingsScreen } from "./account";
import { closeWelcome, welcomeDialog } from "./welcome";

process.loadEnvFile(".env.local");

const PASSWORD = "Aa1" + "x".repeat(appConfig.auth.passwordMinLength);
const { timeZone, openAt } = appConfig.calendar;
const { gridMin } = appConfig.appointment;
const sync = appConfig.patients.sync;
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

test("turning on sync: recovery key, warning, check, locked uploads", async ({ page, browser }) => {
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
  await page.getByRole("link", { name: "Calendar", exact: true }).click(); // Home opens first

  // An open slot, then a patient with a name and phone.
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

  // Patients: sync is off, and the page points to Account Settings to turn it on.
  await page.getByRole("link", { name: "My Patients" }).click();
  await expect(page.getByText("Names and phones stay only on this device.")).toBeVisible();
  await page.getByRole("link", { name: "turn on sync in Account Settings" }).click();
  await page.getByRole("button", { name: "Turn on sync" }).click();
  const dialog = page.getByRole("dialog", { name: "Sync across my devices" });
  await expect(dialog.getByRole("alert")).toContainText("Nobody, including Studental, can recover them.");
  const key = await dialog.getByLabel("Your recovery key").innerText();
  expect(parseRecoveryKey(key, sync)).not.toBeNull();

  // The copy icon next to the key puts it on the clipboard.
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await dialog.getByRole("button", { name: "Copy key" }).click();
  await expect(dialog.getByRole("button", { name: "Copied" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(key);

  // "Email it to myself": my own mail app, to my login email, with the key in the message.
  const mail = (await dialog.getByRole("link", { name: "Email it to myself" }).getAttribute("href"))!;
  expect(mail.startsWith(`mailto:${encodeURIComponent(email)}?`)).toBe(true);
  expect(decodeURIComponent(mail)).toContain(key);

  // The last characters must match before sync turns on.
  await dialog.getByRole("button", { name: "I saved it" }).click();
  const confirm = dialog.getByLabel(`Last ${sync.confirmChars} characters`);
  await confirm.fill("Z".repeat(sync.confirmChars) === lastChars(key, sync.confirmChars) ? "Y".repeat(sync.confirmChars) : "Z".repeat(sync.confirmChars));
  await dialog.getByRole("button", { name: "Turn on sync" }).click();
  await expect(dialog.locator("p[role=alert]")).toContainText("doesn't match");
  await confirm.fill(lastChars(key, sync.confirmChars).toLowerCase()); // lower case is fine
  await dialog.getByRole("button", { name: "Turn on sync" }).click();
  await expect(page.locator("p[role=status]")).toHaveText("Sync is on. 1 patient was saved, locked.", { timeout: 20_000 });
  await expect(page.getByText("✓ Synced on this device")).toBeVisible();
  // "‹ Account Settings": its list shows sync is on; "‹ Back" goes to My Patients, where it was opened.
  await page.getByRole("link", { name: "Account Settings" }).click();
  await expect(page.getByRole("link", { name: "Sync Across My Devices" })).toContainText("✓ On");
  await page.getByRole("link", { name: "Back" }).click();
  await expect(page.getByText("Names and phones are synced, locked, to your other devices.")).toBeVisible();

  // The server holds only locked text, which the key unlocks.
  const lockKey = await deriveLockKey(parseRecoveryKey(key, sync)!);
  const admin = db();
  const { data: patient } = await admin.from("patients").select("id").eq("code", code).single();
  const row = async () => (await admin.from("patient_details").select("locked").eq("patient_id", patient!.id).single()).data!;
  const first = await row();
  expect(first.locked).toMatch(/^v1\./);
  expect(first.locked).not.toContain(name);
  expect(await unlockDetails(lockKey, patient!.id, first.locked)).toMatchObject({ name, phone: phoneNo });

  // Editing a name sends the new one, locked.
  await page.getByRole("listitem", { name: `Patient ${code}` }).getByRole("link").click();
  await page.getByRole("button", { name: "Edit name and phone" }).click();
  await expect(page.getByRole("dialog").getByText("sent locked to your other devices")).toBeVisible();
  await page.getByRole("dialog").getByLabel("Patient name").fill(`${name} K`);
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  // Saving waits for any sync that is already talking to the server (slow when many tests run at once).
  await expect(page.locator("p[role=status]")).toHaveText(`${code} saved on all your devices.`, { timeout: 20_000 });
  await expect.poll(async () => (await unlockDetails(lockKey, patient!.id, (await row()).locked))?.name).toBe(`${name} K`);

  // Nothing readable ever went to our server.
  expect(sent.some((body) => body.includes(name) || body.includes(phoneNo))).toBe(false);

  // Another device: sync is on for the account, but it has no key yet.
  const other = await browser.newContext();
  const page2 = await other.newPage();
  await page2.goto("/login");
  await page2.getByLabel("Email").fill(email);
  await page2.getByLabel("Password").fill(PASSWORD);
  await page2.getByRole("button", { name: "Log in" }).click();
  await expect(welcomeDialog(page2).getByRole("button", { name: "Show my recovery key" })).toHaveCount(0); // no key here yet
  await closeWelcome(page2);
  await page2.getByRole("link", { name: "My Patients" }).click();
  await expect(page2.getByText("Names are hidden on this device.")).toBeVisible();
  await expect(page2.getByRole("listitem", { name: `Patient ${code}` })).toContainText("No name yet");
  await page2.getByRole("link", { name: "Add this device in Account" }).click();
  await expect(page2.getByText("this device doesn't have your recovery key yet")).toBeVisible();
  await expect(page2.getByRole("button", { name: "Turn on sync" })).toHaveCount(0);
  await expect(page2.getByRole("button", { name: "Show my recovery key" })).toHaveCount(0);

  // Adding it: a wrong key is refused, the right one (typed loosely) unlocks the names.
  await page2.getByRole("button", { name: "Add this device" }).click();
  const add = page2.getByRole("dialog", { name: "Add this device" });
  const wrong = parseRecoveryKey(key, sync)!.map((b) => b ^ 1);
  await add.getByLabel("Recovery key").fill(formatRecoveryKey(wrong, sync));
  await add.getByRole("button", { name: "Add this device" }).click();
  await expect(add.locator("p[role=alert]")).toContainText("not the recovery key for your account");
  await add.getByLabel("Recovery key").fill(key.toLowerCase().replace(/-/g, " "));
  await add.getByRole("button", { name: "Add this device" }).click();
  // Fetching and unlocking can take a while when the whole test suite runs at once.
  await expect(page2.locator("p[role=status]")).toHaveText("This device is added. 1 patient on it.", { timeout: 20_000 });
  await expect(page2.getByText("✓ Synced on this device")).toBeVisible();

  // "Show my recovery key" shows this device's copy of the key, with the copy icon.
  await page2.getByRole("button", { name: "Show my recovery key" }).click();
  await expect(page2.getByLabel("Your recovery key")).toHaveText(key);
  await other.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page2.getByRole("button", { name: "Copy key" }).click();
  expect(await page2.evaluate(() => navigator.clipboard.readText())).toBe(key);
  await page2.getByRole("button", { name: "Hide my recovery key" }).click();
  await expect(page2.getByLabel("Your recovery key")).toHaveCount(0);

  // "Download recovery sheet": a PDF made on the device with my email and key (it never goes to the server).
  const [sheet] = await Promise.all([
    page2.waitForEvent("download"),
    page2.getByRole("button", { name: "Download recovery sheet" }).click(),
  ]);
  expect(sheet.suggestedFilename()).toMatch(new RegExp(`^${appConfig.patients.recoverySheetFilePrefix} \\d{4}-\\d{2}-\\d{2}\\.pdf$`));
  const sheetText = readFileSync(await sheet.path()).toString("latin1");
  expect(sheetText.startsWith("%PDF-")).toBe(true);
  expect(sheetText).toContain(`(${key})`);
  expect(sheetText).toContain(email);
  await expect(page2.locator("p[role=status]")).toHaveText(`Saved ${sheet.suggestedFilename()}. Keep it somewhere only you can open.`);
  await backFromSettingsScreen(page2); // back to My Patients, where it was opened
  await expect(page2.getByRole("listitem", { name: `Patient ${code}` })).toContainText(`${name} K`);

  // Logging in again on a device with the key: the welcome message reminds me to keep it safe and can show it.
  await logOut(page2, "this device");
  await expect(page2).toHaveURL(/\/login$/);
  await page2.getByLabel("Email").fill(email);
  await page2.getByLabel("Password").fill(PASSWORD);
  await page2.getByRole("button", { name: "Log in" }).click();
  const welcome = welcomeDialog(page2);
  await expect(welcome).toContainText("Keep your recovery key somewhere safe");
  await expect(welcome).toContainText("You can also find it anytime in Account Settings.");
  await welcome.getByRole("button", { name: "Show my recovery key" }).click();
  await expect(welcome.getByLabel("Your recovery key")).toHaveText(key);
  await closeWelcome(page2);
  await page2.getByRole("link", { name: "My Patients", exact: true }).click();

  // A change on the second device reaches the first.
  await page2.getByRole("listitem", { name: `Patient ${code}` }).getByRole("link").click();
  await page2.getByRole("button", { name: "Edit name and phone" }).click();
  await page2.getByRole("dialog").getByLabel("Phone").fill("050-7654321");
  await page2.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(page2.locator("p[role=status]")).toHaveText(`${code} saved on all your devices.`, { timeout: 20_000 });
  await expect.poll(async () => (await unlockDetails(lockKey, patient!.id, (await row()).locked))?.phone).toBe("050-7654321");
  await page.reload(); // the first device is still on the patient's page
  await expect(page.getByRole("link", { name: "050-7654321" })).toBeVisible();

  // "Remove this device": asks first; then this device forgets the key and the names,
  // while the other device and the server's locked copy keep them.
  await openSettingsScreen(page2, "Sync Across My Devices");
  await page2.getByRole("button", { name: "Remove this device" }).click();
  const remove = page2.getByRole("dialog", { name: "Remove this device?" });
  await remove.getByRole("button", { name: "Cancel" }).click();
  await expect(page2.getByText("✓ Synced on this device")).toBeVisible();
  await page2.getByRole("button", { name: "Remove this device" }).click();
  await remove.getByRole("button", { name: "Remove this device" }).click();
  await expect(page2.locator("p[role=status]")).toHaveText("This device is removed. Your other devices still have your patients.", { timeout: 20_000 });
  await expect(page2.getByRole("button", { name: "Add this device" })).toBeVisible();
  await page2.reload();
  await expect(page2.getByRole("button", { name: "Add this device" })).toBeVisible();
  // "‹ Account Settings" (sync no longer on here), then "‹ Back" returns to the patient's page, where the Account menu was opened.
  await page2.getByRole("link", { name: "Account Settings" }).click();
  await expect(page2.getByRole("link", { name: "Sync Across My Devices" })).toContainText("Not on this device");
  await page2.getByRole("link", { name: "Back" }).click();
  await expect(page2).toHaveURL(new RegExp(`/patients/${code}$`));
  await page2.getByRole("link", { name: "My Patients", exact: true }).click();
  await expect(page2.getByText("Names are hidden on this device.")).toBeVisible();
  await expect(page2.getByRole("listitem", { name: `Patient ${code}` })).toContainText("No name yet");
  expect((await unlockDetails(lockKey, patient!.id, (await row()).locked))?.name).toBe(`${name} K`);
  await page.reload();
  await expect(page.getByRole("heading", { name: `${name} K` })).toBeVisible();
  await other.close();
});

test("Account rechecks sync: turned on from another device meanwhile → Add this device, never a second key", async ({ page }) => {
  const email = `recheck-${Date.now()}-${rand()}@test.local`;
  await page.goto("/signup");
  await page.getByLabel("First name").fill("Rechecker");
  await page.getByLabel("Last name").fill("Tester");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("checkbox", { name: /I accept the Privacy Policy/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await openAccountSettings(page);
  await expect(page.getByRole("link", { name: "Sync Across My Devices" })).toContainText("Off");
  await page.getByRole("link", { name: "Sync Across My Devices" }).click();
  await expect(page.getByRole("button", { name: "Turn on sync" })).toBeVisible();

  // "Another device" turns sync on while this page is open (written straight into the database).
  const admin = db();
  const { data: users } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const me = users.users.find((u) => u.email === email)!;
  const turnOn = () => admin.from("patient_sync").insert({ user_id: me.id, key_check: "v1.AAAA.BBBB" });
  expect((await turnOn()).error).toBeNull();

  // Tapping the stale "Turn on sync" checks first and opens "Add this device" instead of a new key.
  await page.getByRole("button", { name: "Turn on sync" }).click();
  await expect(page.getByRole("dialog", { name: "Add this device" })).toBeVisible();
  await expect(page.locator("p[role=status]")).toHaveText("Sync was already turned on from another device. Add this device with your recovery key.");
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("button", { name: "Add this device" })).toBeVisible();

  // Coming back to the page also rechecks: sync turned off (account reset by hand), then back to the front.
  await admin.from("patient_sync").delete().eq("user_id", me.id);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByRole("button", { name: "Turn on sync" })).toBeVisible();
  expect((await turnOn()).error).toBeNull();
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByRole("button", { name: "Add this device" })).toBeVisible();
});
