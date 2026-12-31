/**
 * A phone BROWSER (not the installed app) shows patient codes only and never becomes a device:
 * the installed app adds a patient with a name; the same person then logs in with a phone's browser.
 */
import { createClient } from "@supabase/supabase-js";
import { devices, expect, test } from "@playwright/test";
import { appConfig } from "../src/config/app.config";
import { getMessages } from "../src/lib/i18n/messages";
import { SYNCED, waitForSync } from "./account";
import { openNewAppointment, openSlotsScreen } from "./booking";
import { logInWithPassword } from "./login-code";
import { welcomeDialog } from "./welcome";

process.loadEnvFile(".env.local");
const PASSWORD = "Aa1" + "x".repeat(appConfig.auth.passwordMinLength);
const t = getMessages("en", null);
const LINE = t.devices.phoneBrowser.namesInApp;
const INSTALL = t.home.tips.install.title;
const INSTALL_WINDOW = t.pwa.installTitle(appConfig.pwa.shortName);

function rand() {
  return Math.floor(Math.random() * 250) + 1;
}
test.use({ extraHTTPHeaders: { "x-forwarded-for": `10.${rand()}.${rand()}.${rand()}` } });

test("phone browser: codes only, the install line, and no device key", async ({ page, browser }) => {
  const email = `phone-browser-${Date.now()}-${rand()}@test.local`;
  const name = "Lexie Grey";
  const phoneNo = "050-5551234";

  // The installed app (the test phone's name has the mark, see playwright.config.ts).
  await page.goto("/signup");
  await page.getByLabel("First name").fill("Meredith");
  await page.getByLabel("Last name").fill("Grey");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("checkbox", { name: /I accept the Privacy Policy/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await waitForSync(page);
  await page.getByRole("button", { name: "Add Patient", exact: true }).click();
  const add = page.getByRole("dialog", { name: "Add Patient" });
  await add.getByLabel("Patient name").fill(name);
  await add.getByLabel("Phone").fill(phoneNo);
  await add.getByRole("button", { name: "Add Patient", exact: true }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
  const code = decodeURIComponent(new URL(page.url()).pathname.split("/").pop()!);
  await expect(page.getByText(LINE)).toHaveCount(0);

  // An open slot for the whole day (New Appointment starts at the time now).
  await page.goto("/calendar");
  await openSlotsScreen(page);
  await page.getByRole("button", { name: "New open slot" }).click();
  const slot = page.getByRole("dialog");
  await slot.getByLabel("From", { exact: true }).fill("00:00");
  await slot.getByLabel("To", { exact: true }).fill("23:59");
  await slot.getByRole("button", { name: "Add open slot" }).click();
  await expect(page.locator("p[role=status]")).toHaveText("Open slot added.");

  // The same person in the phone's browser.
  const context = await browser.newContext({ userAgent: devices["Pixel 7"].userAgent });
  const phone = await context.newPage();
  await phone.goto("/login");
  await logInWithPassword(phone, email, PASSWORD);
  await expect(phone.getByRole("link", { name: "Patients", exact: true })).toBeVisible();
  const welcome = welcomeDialog(phone);
  if (await welcome.isVisible().catch(() => false)) await welcome.getByRole("button", { name: "OK" }).click();
  await phone.goto("/patients");
  const card = phone.getByRole("listitem", { name: `Patient ${code}` });
  await expect(card).toContainText(code);
  await expect(card).not.toContainText("No name yet");
  await expect(phone.getByText(LINE)).toBeVisible();
  await expect(phone.getByRole("link", { name: "Add This Device" })).toHaveCount(0);
  await expect(phone.locator(SYNCED)).toHaveCount(0);

  // The line opens the install steps.
  await phone.getByRole("button", { name: INSTALL }).click();
  await expect(phone.getByRole("dialog", { name: INSTALL_WINDOW })).toBeVisible();
  await phone.keyboard.press("Escape");
  await expect(phone.getByRole("dialog")).toHaveCount(0);

  // No adding a patient here: a name and a phone are needed.
  await phone.getByRole("button", { name: "Add Patient", exact: true }).click();
  await expect(phone.getByRole("dialog", { name: "Add Patient" })).toContainText(LINE);
  await expect(phone.getByRole("dialog").getByRole("textbox")).toHaveCount(0);
  await phone.keyboard.press("Escape");

  // The patient's page: the code, and nothing to edit.
  await card.getByRole("link").click();
  await expect(phone.getByRole("heading", { name: code })).toBeVisible();
  await expect(phone.getByRole("button", { name: "Edit name" })).toHaveCount(0);
  await expect(phone.getByRole("button", { name: "Edit phone" })).toHaveCount(0);
  await expect(phone.getByRole("note").filter({ hasText: LINE }).last()).toBeVisible();

  // New Appointment: my patients by code, no New Patient; Escape in the install steps keeps the appointment open.
  await phone.goto("/calendar");
  await openNewAppointment(phone);
  const dialog = phone.getByRole("dialog", { name: "New Appointment" });
  await dialog.getByRole("button", { name: "Patient", exact: true }).click();
  await expect(dialog.getByText(LINE)).toBeVisible();
  await expect(dialog.getByRole("button", { name: "New Patient" })).toHaveCount(0);
  await dialog.getByRole("button", { name: INSTALL }).click();
  await phone.keyboard.press("Escape");
  await expect(phone.getByRole("dialog", { name: INSTALL_WINDOW })).toHaveCount(0);
  await dialog.getByRole("button", { name: "Patient", exact: true }).click(); // Escape closed the list too
  await dialog.getByRole("option", { name: code }).click();
  await expect(dialog.getByRole("button", { name: `Patient: ${code}` })).toBeVisible();
  // Booking an existing patient works, by code.
  await dialog.getByLabel("Procedure").fill("Checkup");
  await dialog.getByRole("button", { name: "Book" }).click();
  await expect(phone.locator("p[role=status]")).toHaveText(`Booked ${code}.`);

  // My Devices: the list, the line, and nothing to approve or add; the other screens say the same.
  await phone.goto("/account/devices");
  await expect(phone.getByRole("list", { name: t.devices.list.label }).getByRole("listitem")).toHaveCount(1);
  await expect(phone.getByText(LINE)).toBeVisible();
  await expect(phone.getByText(t.devices.list.approveRow)).toHaveCount(0);
  for (const path of ["add", "approve", "start-over"]) {
    await phone.goto(`/account/devices/${path}`);
    await expect(phone.getByText(LINE)).toBeVisible();
  }

  // Nothing was made here: no key, no names, and the account still has one device and no request.
  const stores = await phone.evaluate(async () => (await indexedDB.databases()).map((d) => d.name ?? ""));
  expect(stores.filter((s) => s.startsWith(`${appConfig.devices.localDbName}-`) || s.startsWith(`${appConfig.patients.localDbName}-`))).toEqual([]);
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
  const { data: patient } = await admin.from("patients").select("owner_user_id").eq("code", code).single();
  const { data: mine } = await admin.from("user_devices").select("id").eq("user_id", patient!.owner_user_id);
  expect(mine).toHaveLength(1);
  const { count } = await admin.from("device_requests").select("*", { count: "exact", head: true }).eq("user_id", patient!.owner_user_id);
  expect(count).toBe(0);
  await context.close();
});
