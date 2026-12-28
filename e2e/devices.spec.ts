/**
 * Device keys (Revision 4): two browser contexts of the same user = two devices.
 * Device 1 sets itself up silently on its first login and adds a patient with a name.
 * Device 2 logs in → "Patient names are locked" banner → Add This Device (QR + code) →
 * device 1: My Devices → Approve a Device → types the code → device 2 sees the name.
 * Device 1 removes device 2 → device 2 is logged out; device 1 still sees the name.
 * (QR decoding itself is unit-tested: parseQrText. The camera isn't used here.)
 */
import { expect, test, type Browser, type Page } from "@playwright/test";
import { DateTime } from "luxon";
import { appConfig } from "../src/config/app.config";
import { addNewPatient } from "./booking";
import { welcomeDialog } from "./welcome";
import { logInWithPassword } from "./login-code";

process.loadEnvFile(".env.local");

const PASSWORD = "Aa1" + "x".repeat(appConfig.auth.passwordMinLength);
const { timeZone, openAt } = appConfig.calendar;
const { gridMin } = appConfig.appointment;
const HOUR = Math.max(1, Math.round(60 / gridMin));

function rand() {
  return Math.floor(Math.random() * 250) + 1;
}
const ip = () => `10.${rand()}.${rand()}.${rand()}`;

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

/** The welcome message after a login, if it shows. */
async function closeWelcomeIfShown(page: Page) {
  const welcome = welcomeDialog(page);
  if (await welcome.isVisible().catch(() => false)) {
    await welcome.getByRole("button", { name: "OK" }).click();
    await expect(welcome).toHaveCount(0);
  }
}

async function newDevice(browser: Browser) {
  // No service worker here: with it, Playwright's Chromium tab crashes on the way to the login page
  // right after a removed device wipes its copy (an old crash, also on main; the offline specs cover
  // the service worker).
  const context = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": ip() }, serviceWorkers: "block" });
  return { context, page: await context.newPage() };
}

async function logIn(page: Page, email: string) {
  await page.goto("/login");
  await logInWithPassword(page, email, PASSWORD);
  await expect(page.getByRole("link", { name: "My Patients" })).toBeVisible();
  await closeWelcomeIfShown(page);
}

test("add a device with its code, see names there, remove it", async ({ browser }) => {
  test.setTimeout(120_000);
  const email = `devices-${Date.now()}-${rand()}@test.local`;
  const name = `Izzie Device ${rand()}`;
  const phoneNo = `050-${1000000 + rand()}`;

  // Device 1: sign up. The first device sets itself up by itself (no screen, no banner).
  const one = await newDevice(browser);
  const p1 = one.page;
  await p1.goto("/signup");
  await p1.getByLabel("First name").fill("Izzie");
  await p1.getByLabel("Last name").fill("Stevens");
  await p1.getByLabel("Email").fill(email);
  await p1.getByLabel("Password").fill(PASSWORD);
  await p1.getByRole("checkbox", { name: /I accept the Privacy Policy/ }).check();
  await p1.getByRole("button", { name: "Create account" }).click();
  await expect(p1.getByRole("link", { name: "My Patients" })).toBeVisible();
  await closeWelcomeIfShown(p1);
  await expect(p1.getByText("Patient names are locked on this device.")).toHaveCount(0);

  // An open slot, then an appointment with a new patient (name + phone).
  await p1.getByRole("link", { name: "Calendar", exact: true }).click();
  await p1.getByRole("button", { name: "Open Slots", exact: true }).click();
  await p1.getByRole("button", { name: "New open slot" }).click();
  await fillTimes(p1, 0, 3 * HOUR);
  await p1.getByRole("dialog").getByRole("button", { name: "Add open slot" }).click();
  await expect(p1.locator("p[role=status]")).toHaveText("Open slot added.");
  await p1.getByRole("button", { name: "Done", exact: true }).click();
  await p1.getByRole("button", { name: "New appointment" }).click();
  await fillTimes(p1, HOUR, 2 * HOUR);
  await p1.getByRole("dialog").getByLabel("Procedure").fill("Checkup");
  await addNewPatient(p1, name, phoneNo);
  await p1.getByRole("dialog").getByRole("button", { name: "Book" }).click();
  await expect(p1.locator("p[role=status]", { hasText: "Booked " })).toContainText(`Booked ${appConfig.patients.codePrefix}`);
  await p1.getByRole("link", { name: "My Patients" }).click();
  await expect(p1.getByText(name)).toBeVisible({ timeout: 20_000 });

  // Device 2: log in. Names are locked here: the banner leads to Add This Device.
  const two = await newDevice(browser);
  const p2 = two.page;
  await logIn(p2, email);
  await p2.getByRole("link", { name: "My Patients" }).click();
  await expect(p2.getByText("Patient names are locked on this device.")).toBeVisible({ timeout: 20_000 });
  await expect(p2.getByText(name)).toHaveCount(0);
  await p2.getByRole("link", { name: "Add This Device" }).click();
  await expect(p2.getByRole("heading", { name: "Add This Device" })).toBeVisible();
  await expect(p2.getByRole("img", { name: "QR code to approve this device" })).toBeVisible();
  const code = (await p2.getByLabel("Device code").innerText()).trim();
  expect(code).toMatch(new RegExp(`^[${appConfig.devices.codeAlphabet}-]+$`));

  // Device 1: Account Settings → My Devices → Approve a Device → type the code (lower case, no dash is fine).
  await p1.getByRole("button", { name: "Account" }).click();
  await p1.getByRole("menuitem", { name: "Account Settings" }).click();
  await p1.getByRole("link", { name: "My Devices" }).click();
  await expect(p1.getByRole("heading", { name: "My Devices" })).toBeVisible();
  await expect(p1.getByRole("list", { name: "My devices" }).getByRole("listitem")).toHaveCount(1);
  await expect(p1.getByText("This Device")).toBeVisible();
  await p1.getByRole("link", { name: "Approve a Device" }).click();
  await p1.getByRole("button", { name: "Type the Code" }).click();
  // A wrong code is refused.
  const wrong = code.replace(/[A-Z2-9]/, (c) => (c === "A" ? "B" : "A"));
  await p1.getByLabel("Code on the new device").fill(wrong);
  await p1.getByRole("button", { name: "Next" }).click();
  await expect(p1.locator("main p[role=alert]")).toBeVisible();
  await p1.getByLabel("Code on the new device").fill(code.replace(/-/g, " ").toLowerCase());
  await p1.getByRole("button", { name: "Next" }).click();
  const confirm = p1.getByRole("dialog", { name: /^Add .+\?$/ });
  await expect(confirm).toContainText("Only approve a device you're holding yourself.");
  await expect(confirm.getByLabel("Code to check")).toHaveText(code); // made on THIS device from the request's key
  await confirm.getByRole("button", { name: "Add", exact: true }).click();
  await expect(p1.locator("p[role=status]")).toContainText("is added");

  // Device 2 moves on by itself, and now shows the name.
  await expect(p2.locator("p[role=status]")).toContainText("This device is added", { timeout: 20_000 });
  await p2.getByRole("link", { name: "Done" }).click();
  await p2.getByRole("link", { name: "My Patients" }).click();
  await expect(p2.getByText(name)).toBeVisible({ timeout: 20_000 });
  await expect(p2.getByText("Patient names are locked on this device.")).toHaveCount(0);

  // Device 1: the list has both; remove device 2 (red trash, not on This Device).
  await p1.getByRole("link", { name: "Done" }).click();
  const list = p1.getByRole("list", { name: "My devices" });
  await expect(list.getByRole("listitem")).toHaveCount(2);
  const other = list.getByRole("listitem").filter({ hasNot: p1.getByText("This Device") });
  await expect(list.getByRole("listitem").filter({ has: p1.getByText("This Device") }).getByRole("button", { name: /^Remove / })).toHaveCount(0);
  await other.getByRole("button", { name: /^Remove / }).click();
  await p1.getByRole("dialog", { name: /^Remove .+\?$/ }).getByRole("button", { name: "Remove", exact: true }).click();
  await expect(list.getByRole("listitem")).toHaveCount(1, { timeout: 20_000 });

  // Device 2: on its next start it finds out, wipes its names and logs out.
  await p2.reload();
  await expect(p2).toHaveURL(/\/login/, { timeout: 20_000 });

  // Logging in again on device 2: names were wiped there, so only codes show (and the banner).
  await logIn(p2, email);
  await p2.getByRole("link", { name: "My Patients" }).click();
  await expect(p2.getByText("Patient names are locked on this device.")).toBeVisible({ timeout: 20_000 });
  await expect(p2.getByRole("listitem", { name: /^Patient / })).toHaveCount(1);
  await expect(p2.getByText(name)).toHaveCount(0);

  // Device 1 still sees the name (locked again with the new key).
  await p1.goto("/patients");
  await expect(p1.getByText(name)).toBeVisible({ timeout: 20_000 });

  await one.context.close();
  await two.context.close();
});
