/**
 * Patient names off (config patients.namesOn = false): patients are only codes, everywhere.
 *  1. Add Patient asks for nothing; the messages have a link and never the code, with Copy Message and no
 *     WhatsApp; the patient's page shows the procedure and code once confirmed, also for an appointment
 *     booked without a link; New Appointment adds a patient without a name; names left on this device are deleted.
 *  2. An account that hasn't accepted the codes-only texts has to tick the rule first.
 * Needs the switch off in the build, the test run and the local database (the default). The specs that use names
 * need it on in all three: see playwright.config.ts.
 */
import { expect, test, type Page } from "@playwright/test";
import { DateTime } from "luxon";
import { appConfig, legalVersion } from "../src/config/app.config";
import { getMessages } from "../src/lib/i18n/messages";
import { openNewAppointment, openNewPatient, openSlotsScreen } from "./booking";
import { db, visitorIp } from "./booking-link-setup";
import { inboxLink } from "./inbox";
import { logInWithPassword } from "./login-code";
import { closeWelcome } from "./welcome";

const PASSWORD = "Aa1" + "x".repeat(appConfig.auth.passwordMinLength);
const t = getMessages("en", null, false);
const { timeZone } = appConfig.calendar;
const day = DateTime.now().setZone(timeZone).plus({ days: Math.ceil(appConfig.booking.minNoticeHours / 24) + 1 }).toFormat("yyyy-MM-dd");

test.skip(appConfig.patients.namesOn, "patient names are on");
test.use({ extraHTTPHeaders: { "x-forwarded-for": visitorIp() }, permissions: ["clipboard-read", "clipboard-write"] });

const clipboard = (page: Page) => page.evaluate(() => navigator.clipboard.readText());
const noWhatsApp = (page: Page) => expect(page.locator('a[href*="wa.me"], a[href*="whatsapp"], a[href^="tel:"]')).toHaveCount(0);

test("a patient is a code: add, link, approve, book, and old names are deleted", async ({ page }) => {
  await page.goto("/signup");
  await page.getByLabel("First name").fill("Meredith");
  await page.getByLabel("Last name").fill("Grey");
  await page.getByLabel("Email").fill(`codes-${Date.now()}-${Math.floor(Math.random() * 1e6)}@test.local`);
  await page.getByLabel("Password").fill(PASSWORD);
  await expect(page.locator("form")).toContainText(t.legal.noDetailsRule);
  await page.getByRole("checkbox", { name: /I accept the Privacy Policy/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();

  // An open slot on the test day.
  await page.getByRole("link", { name: "Calendar", exact: true }).click();
  await openSlotsScreen(page);
  await page.getByRole("button", { name: "New open slot" }).click();
  const slot = page.getByRole("dialog");
  await slot.getByLabel("Date").fill(day);
  await slot.getByLabel("From", { exact: true }).fill("09:00");
  await slot.getByLabel("To", { exact: true }).fill("15:00");
  await slot.getByRole("button", { name: "Add open slot" }).click();
  await expect(page.locator("p[role=status]")).toHaveText("Open slot added.");
  await page.getByRole("button", { name: "Done", exact: true }).click();

  // Add Patient: nothing to type; the page of the new code opens, with nothing to edit or call.
  await page.getByRole("link", { name: "Patients", exact: true }).click();
  await page.getByRole("button", { name: "Add Patient", exact: true }).click();
  const add = page.getByRole("dialog", { name: "Add Patient" });
  await expect(add).toContainText(t.patients.add.codeOnly);
  await expect(add.getByRole("textbox")).toHaveCount(0);
  await add.getByRole("button", { name: "Add Patient", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/patients/${appConfig.patients.codePrefix}`));
  const code = decodeURIComponent(new URL(page.url()).pathname.split("/").pop()!);
  await expect(page.getByRole("heading", { name: code })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Edit (name|phone)/ })).toHaveCount(0);
  await noWhatsApp(page);
  await page.getByRole("button", { name: t.patients.page.copyCode }).click();
  await expect(page.getByRole("button", { name: t.patients.page.copied })).toBeVisible();
  expect(await clipboard(page)).toBe(code);

  // The booking link: Copy Message only, without the code.
  await page.getByRole("button", { name: "Send Booking Link" }).click();
  const send = page.getByRole("dialog", { name: "Send Booking Link" });
  await send.getByLabel("Procedure").fill("Filling");
  await send.getByLabel("To", { exact: true }).fill(day);
  await send.getByRole("button", { name: "Select All" }).click();
  await send.getByRole("button", { name: "Create Link" }).click();
  const ready = page.getByRole("dialog", { name: "Link Ready" });
  await ready.getByRole("button", { name: t.booking.copyMessage }).click();
  await expect(ready.getByRole("button", { name: t.booking.copied })).toBeVisible();
  await noWhatsApp(page);
  const message = await clipboard(page);
  expect(message).toMatch(/^Hi! Pick a time that works for you: http\S+$/);
  expect(message).not.toContain(code);
  const token = decodeURIComponent(new URL(message.match(/https?:\/\/\S+/)![0]).pathname.split("/").pop()!);
  await ready.getByRole("button", { name: "Close" }).click();

  // The patient picks a time (their page shows no procedure or code yet); the reply after Approve has the same link.
  const patientPage = await page.context().newPage();
  await patientPage.goto(`/b/${token}`);
  await expect(patientPage.getByRole("button", { name: /^Request/ })).toBeVisible();
  await expect(patientPage.getByText("Filling")).toHaveCount(0);
  await expect(patientPage.getByText(code)).toHaveCount(0);
  const offered = await db().rpc("public_booking_page", { p_token: token });
  const start = (offered.data as { windows: { start: string }[] }).windows[0].start;
  expect((await db().rpc("public_request_booking", { p_token: token, p_start: start })).data).toBe("ok");
  await page.goto("/");
  await inboxLink(page, 1).click();
  await page.getByRole("button", { name: /^New booking request/ }).click();
  await page.getByRole("button", { name: "Approve" }).click();
  await page.getByRole("button", { name: t.booking.copyMessage }).click();
  await expect(page.getByRole("button", { name: t.booking.copied })).toBeVisible();
  await noWhatsApp(page);
  const reply = await clipboard(page);
  expect(reply).toMatch(/^Hi! I scheduled your appointment for \w+, \d+ \w+ at \d\d:\d\d\. See you there! Details: http\S+$/);
  expect(reply).toContain(`/b/${token}`);
  expect(reply).not.toContain(code);
  await patientPage.reload();
  await expect(patientPage.getByText("Filling")).toBeVisible();
  await expect(patientPage.getByText(`${t.bookingPublic.patientCode} ${code}`)).toBeVisible();

  // New Appointment with a new patient: no name window, booked with a fresh code.
  await page.goto("/calendar");
  await openNewAppointment(page, day);
  const book = page.getByRole("dialog", { name: "New Appointment" });
  await book.getByLabel("Date").fill(day);
  await book.getByLabel("From", { exact: true }).fill("14:00");
  await book.getByLabel("To", { exact: true }).fill("15:00");
  await book.getByLabel("Procedure").fill("Checkup");
  await openNewPatient(page);
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await book.getByRole("button", { name: "Book" }).click();
  await expect(page.locator("p[role=status]")).toContainText(`Booked ${appConfig.patients.codePrefix}`);
  await expect(page.locator("p[role=status]")).not.toContainText(code);
  const newCode = (await page.locator("p[role=status]").innerText()).replace(/^Booked |\.$/g, "");

  // Its message, right from "Booked": the address is saved by closing and shows on the patient's page.
  await page.getByRole("button", { name: t.booking.messageTitle }).click();
  const tell = page.getByRole("dialog", { name: t.booking.messageTitle });
  await tell.getByRole("button", { name: t.booking.copyMessage }).click();
  await expect(tell.getByRole("button", { name: t.booking.copied })).toBeVisible();
  await noWhatsApp(page);
  const direct = await clipboard(page);
  expect(direct).toContain("at 14:00. See you there!");
  const directLink = direct.match(/https?:\/\/\S+/)![0];
  await tell.getByLabel(t.booking.address).fill("see www.example.com");
  await tell.getByLabel(t.booking.note).click();
  await expect(tell.locator("p[role=alert]")).toBeVisible();
  await tell.getByLabel(t.booking.address).fill("Clinic 3");
  await tell.getByRole("button", { name: "Close" }).click();
  await expect(tell).toHaveCount(0);
  await patientPage.goto(directLink);
  for (const text of ["Checkup", "Clinic 3", "14:00–15:00", `${t.bookingPublic.patientCode} ${newCode}`]) {
    await expect(patientPage.getByText(text)).toBeVisible();
  }

  // The same message again from the appointment's window; cancelled = the page stops working.
  await page.goto(`/patients/${newCode}`);
  await page.getByRole("button", { name: /Checkup/ }).click();
  const visit = page.getByRole("dialog", { name: /Checkup/ });
  await visit.getByRole("button", { name: t.booking.messageTitle }).click();
  await expect(tell.getByLabel(t.booking.address)).toHaveValue("Clinic 3");
  await expect(tell).toContainText(directLink);
  await tell.getByRole("button", { name: "Close" }).click();
  await visit.getByRole("button", { name: t.calendar.cancelAppointment }).click();
  await visit.getByRole("button", { name: t.calendar.yesCancel }).click();
  await expect(visit).toHaveCount(0);
  await patientPage.reload();
  await expect(patientPage.getByText("This link is no longer active.")).toBeVisible();
  await expect(patientPage.getByText("Checkup")).toHaveCount(0);
  await patientPage.close();

  // A name saved on this device before the switch: gone after the next start.
  const { data: mine } = await db().from("patients").select("id, owner_user_id").eq("code", code).single();
  const name = `${appConfig.patients.localDbName}-${mine!.owner_user_id}`;
  await page.goto("/privacy"); // outside the app: nothing here deletes it
  await page.evaluate(
    ([dbName, patientId, patientCode]) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open(dbName, 2);
        open.onupgradeneeded = () => {
          open.result.createObjectStore("patients", { keyPath: "patientId" });
          open.result.createObjectStore("meta");
        };
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction("patients", "readwrite");
          tx.objectStore("patients").put({ patientId, code: patientCode, name: "Lexie Grey", phone: "050-5551234", updatedAt: 1 });
          tx.oncomplete = () => (open.result.close(), resolve());
        };
      }),
    [name, mine!.id as string, code],
  );
  const stores = () => page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name));
  expect(await stores()).toContain(name);
  await page.goto("/patients");
  await expect(page.getByRole("listitem", { name: `Patient ${code}` })).toBeVisible();
  await expect.poll(stores).not.toContain(name);
  await expect(page.getByText("Lexie Grey")).toHaveCount(0);
  const { count } = await db().from("patient_details").select("*", { count: "exact", head: true }).eq("owner_user_id", mine!.owner_user_id);
  expect(count).toBe(0);
});

test("accepting the new texts needs the tick", async ({ page }) => {
  const email = `codes-consent-${Date.now()}-${Math.floor(Math.random() * 1e6)}@test.local`;
  const { data, error } = await db().auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { first_name: "Arizona", last_name: "Robbins" } });
  if (error) throw error;
  await page.goto("/login");
  await logInWithPassword(page, email, PASSWORD);
  await closeWelcome(page);
  const gate = page.getByRole("dialog", { name: t.legal.consentTitle });
  await expect(gate).toBeVisible();
  await gate.getByRole("button", { name: t.legal.accept }).click();
  await expect(gate.locator("p[role=alert]")).toHaveText(t.legal.tickFirst);
  await gate.getByRole("checkbox", { name: t.legal.noDetailsRule }).check();
  await gate.getByRole("button", { name: t.legal.accept }).click();
  await expect(gate).toHaveCount(0);
  const { data: rows } = await db().from("legal_consents").select("version").eq("user_id", data.user.id);
  expect(rows).toEqual([{ version: legalVersion(appConfig) }]);
});
