/**
 * The patient page (stage B3): tap an appointment for its plain facts; an upcoming one opens on the
 * calendar ("Show in Calendar") with "‹ Back to patient" in its box, or can be cancelled right there.
 * Deleting a patient with upcoming appointments lists them and cancels them in the same step.
 * Export (stage B4): an Excel file with a Patients sheet and an Appointments sheet.
 */
import { expect, test, type Page } from "@playwright/test";
import { DateTime } from "luxon";
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { appConfig } from "../src/config/app.config";
import { addNewPatient, openNewAppointment, openSlotsScreen, randomPhone, openNewPatient } from "./booking";
import { APPOINTMENT_HEADER, APPOINTMENTS_SHEET, PATIENT_HEADER, PATIENTS_SHEET } from "../src/lib/patients/export";
import { readXlsx } from "../src/lib/patients/xlsx";

process.loadEnvFile(".env.local");
const PASSWORD = "Aa1" + "x".repeat(appConfig.auth.passwordMinLength);
const { timeZone, openAt } = appConfig.calendar;
const { gridMin } = appConfig.appointment;
const HOUR = Math.max(1, Math.round(60 / gridMin));

function rand() {
  return Math.floor(Math.random() * 250) + 1;
}
test.use({ extraHTTPHeaders: { "x-forwarded-for": `10.${rand()}.${rand()}.${rand()}` } });

/** TOMORROW (so the appointment is always upcoming), `steps` grid steps after the time the calendar opens at. */
function slot(steps: number) {
  const [h, m] = openAt.split(":").map(Number);
  const dt = DateTime.now().setZone(timeZone).startOf("day").plus({ days: 1, hours: h, minutes: m + steps * gridMin });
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

/** A new account with one patient booked tomorrow ("Checkup"); ends on that patient's page. Returns the code. */
async function patientWithAppointment(page: Page, name: string, phone = randomPhone()) {
  await page.goto("/signup");
  await page.getByLabel("First name").fill("Pager");
  await page.getByLabel("Last name").fill("Tester");
  await page.getByLabel("Email").fill(`page-${Date.now()}-${rand()}@test.local`);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("checkbox", { name: /I accept the Privacy Policy/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();
  // Home opens first. A tap during the page's start-up is sometimes lost (about 1 in 8 runs): tap again until the calendar opens.
  await expect(async () => {
    await page.getByRole("link", { name: "Calendar", exact: true }).click();
    await expect(page).toHaveURL(/\/calendar$/, { timeout: 3_000 });
  }).toPass({ timeout: 15_000 });

  // An open slot tomorrow, then a patient in it.
  await openSlotsScreen(page);
  await page.getByRole("button", { name: "New open slot" }).click();
  await fillTimes(page, 0, 3 * HOUR);
  await page.getByRole("dialog").getByRole("button", { name: "Add open slot" }).click();
  await expect(page.locator("p[role=status]")).toHaveText("Open slot added.");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  // Show tomorrow, so a new appointment starts there (not at "now", which may have no open slot).
  await page.getByRole("button", { name: "Day", exact: true }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.locator(".sd-bookable, .sd-only-me").first()).toBeVisible(); // tomorrow's open slot has loaded
  await openNewAppointment(page);
  await fillTimes(page, HOUR, 2 * HOUR);
  await page.getByRole("dialog").getByLabel("Procedure").fill("Checkup");
  await addNewPatient(page, name, phone);
  await page.getByRole("dialog").getByRole("button", { name: "Book" }).click();
  const status = page.locator("p[role=status]");
  await expect(status).toContainText(`Booked ${appConfig.patients.codePrefix}`);
  const code = (await status.innerText()).replace(/^Booked |\.$/g, "");

  await page.getByRole("link", { name: "Patients", exact: true }).click();
  await page.getByRole("listitem", { name: `Patient ${code}` }).getByRole("link").click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
  return code;
}

test("patient page: appointment details, Show in Calendar, back, and cancel", async ({ page }) => {
  const name = `Owen Page ${rand()}`;
  const code = await patientWithAppointment(page, name);

  // The appointment is upcoming; tap it for its facts.
  await page.getByRole("button", { name: /Checkup/ }).click();
  const facts = page.getByRole("dialog", { name: "Checkup" });
  await expect(facts).toContainText(name);
  await expect(facts).toContainText("Main");
  await expect(facts).toContainText("No partner");

  // Show in Calendar: the calendar opens that appointment, with a way back.
  await facts.getByRole("link", { name: "Show in Calendar" }).click();
  const box = page.getByRole("dialog", { name: "Checkup" });
  await expect(box.getByRole("link", { name: "Back to patient" })).toBeVisible();
  await expect(page).toHaveURL(/\/calendar$/); // the address is the plain calendar again
  await box.getByRole("link", { name: "Back to patient" }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/patients/${code}$`));

  // Cancel it from the patient page: asks first.
  await page.getByRole("button", { name: /Checkup/ }).click();
  await page.getByRole("dialog", { name: "Checkup" }).getByRole("button", { name: "Cancel appointment" }).click();
  await page.getByRole("button", { name: "Keep it" }).click();
  await page.getByRole("button", { name: "Cancel appointment" }).click();
  await page.getByRole("button", { name: "Yes, cancel it" }).click();
  await expect(page.locator("p[role=status]")).toHaveText("Appointment cancelled.");
  await expect(page.getByText("No upcoming appointments.")).toBeVisible();
});

test("deleting a patient with an upcoming appointment cancels it in the same step", async ({ page }) => {
  const name = `Tal Delete ${rand()}`;
  const code = await patientWithAppointment(page, name);
  const { data: patient } = await db().from("patients").select("id").eq("code", code).single();

  // The dialog lists the upcoming appointment; "Keep patient" changes nothing.
  await page.getByRole("button", { name: "More", exact: true }).click();
  await page.getByRole("menuitem", { name: "Delete Patient" }).click();
  const dialog = page.getByRole("dialog", { name: "Delete patient?" });
  await expect(dialog).toContainText("They have 1 upcoming appointment:");
  await expect(dialog.getByRole("listitem")).toContainText("Checkup");
  await dialog.getByRole("button", { name: "Keep patient" }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();

  await page.getByRole("button", { name: "More", exact: true }).click();
  await page.getByRole("menuitem", { name: "Delete Patient" }).click();
  await dialog.getByRole("button", { name: "Cancel appointments and delete" }).click();
  await expect(page).toHaveURL(/\/patients$/);
  await expect(page.getByRole("listitem", { name: `Patient ${code}` })).toHaveCount(0);
  const left = await db().from("appointments").select("id", { count: "exact", head: true }).eq("patient_id", patient!.id);
  expect(left.count).toBe(0);
  await page.getByRole("link", { name: "Calendar" }).click();
  await expect(page.locator(".sd-appt", { hasText: "Checkup" })).toHaveCount(0);
});

test("export: an Excel file with my patients and their appointments", async ({ page }) => {
  const name = `Dor Export ${rand()}`;
  const phone = randomPhone();
  const code = await patientWithAppointment(page, name, phone);

  await page.getByRole("link", { name: "Patients", exact: true }).click();
  await page.getByRole("button", { name: "More", exact: true }).click();
  await page.getByRole("menuitem", { name: /^Export to Excel/ }).click();
  const dialog = page.getByRole("dialog", { name: "Export My Patients" });
  await expect(dialog.getByRole("note")).toContainText("Keep it private");
  const download = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Save file" }).click();
  const file = await download;
  const today = DateTime.now().setZone(timeZone).toFormat("yyyy-MM-dd");
  expect(file.suggestedFilename()).toBe(`${appConfig.patients.exportFilePrefix} ${today}.xlsx`);
  await expect(page.locator("p[role=status]")).toContainText("Keep it private.");

  const sheets = readXlsx(new Uint8Array(readFileSync(await file.path())));
  expect([...sheets.keys()]).toEqual([PATIENTS_SHEET, APPOINTMENTS_SHEET]);
  expect(sheets.get(PATIENTS_SHEET)![0]).toEqual(PATIENT_HEADER);
  expect(sheets.get(PATIENTS_SHEET)![1]).toEqual([code, name, phone, `${slot(HOUR).date} ${slot(HOUR).time}`, "", "0"]);
  expect(sheets.get(APPOINTMENTS_SHEET)![0]).toEqual(APPOINTMENT_HEADER);
  expect(sheets.get(APPOINTMENTS_SHEET)![1]).toEqual(
    expect.arrayContaining([code, name, slot(HOUR).date, slot(HOUR).time, slot(2 * HOUR).time, "Checkup", "Upcoming", "You"]),
  );
});

test("Home: with nothing today, the next appointment shows the name, and opens on the calendar", async ({ page }) => {
  const name = `Owen Home ${rand()}`;
  await patientWithAppointment(page, name);
  await page.getByRole("link", { name: "Home", exact: true }).click();
  const today = page.getByRole("region", { name: "Today" });
  await expect(today.getByText("No appointments today.")).toBeVisible();
  const tomorrow = DateTime.now().setZone(timeZone).plus({ days: 1 }).setLocale(appConfig.i18n.formatLocale.en);
  await expect(today.getByRole("heading", { name: `Next: ${tomorrow.toFormat("ccc d LLL")}` })).toBeVisible();
  const row = today.getByRole("link", { name: new RegExp(`Checkup · ${name}`) });
  await expect(row).toContainText("Main");
  await row.click();
  await expect(page).toHaveURL(/\/calendar/);
  await expect(page.getByRole("dialog")).toContainText("Checkup");
});

test("booking a new patient who looks like one I have asks 'Already in My Patients?'", async ({ page }) => {
  const name = `Owen Twin ${rand()}`;
  const code = await patientWithAppointment(page, name);

  /** Open "New appointment" tomorrow from `from` to `to` grid steps, with the procedure filled in. */
  async function newAppointment(from: number, to: number) {
    await page.getByRole("link", { name: "Calendar", exact: true }).click();
    // From today (the calendar may still show tomorrow from the booking before).
    await page.getByRole("button", { name: "Today", exact: true }).click();
    await page.getByRole("button", { name: "Day", exact: true }).click();
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page.locator(".sd-bookable, .sd-only-me").first()).toBeVisible();
    await openNewAppointment(page);
    await fillTimes(page, from, to);
    await page.getByRole("dialog").getByLabel("Procedure").fill("Checkup");
  }
  const box = page.getByRole("group", { name: "Already in My Patients?" });
  const picker = page.getByRole("dialog", { name: "Add Patient" });
  const booking = page.getByRole("dialog", { name: "New Appointment" });

  // A typo in the name: the box offers the patient I have; using it books them, no new patient.
  await newAppointment(2 * HOUR, 3 * HOUR);
  // The Patient list has my patients by name and phone, with a search box; codes are for the system only.
  const patient = booking.getByRole("button", { name: /^Patient/ });
  const myList = booking.getByRole("listbox", { name: "My patients" });
  await patient.click();
  await expect(myList).toContainText(name);
  await expect(myList).not.toContainText(code);
  await booking.getByLabel("Search my patients").fill("zzz");
  await expect(booking).toContainText("No patient matches.");
  await patient.click(); // closes the list
  await expect(booking.getByLabel("Search my patients")).toBeHidden();
  await openNewPatient(page);
  await picker.getByLabel("Patient name", { exact: true }).fill("owen twinn");
  await expect(box).toContainText(name);
  await expect(box).toContainText(`${code} · Similar name`);
  await box.getByRole("button", { name: "Use this patient" }).click();
  await expect(picker).toBeHidden();
  await expect(patient).toContainText(name);
  await booking.getByRole("button", { name: "Book" }).click();
  await expect(page.locator("p[role=status]")).toHaveText(`Booked ${code}.`); // the same patient

  // Someone else with the same name: the box suggests the one I have; not using it = a new patient.
  // Name and phone are both required.
  await newAppointment(0, HOUR);
  await booking.getByRole("button", { name: "Book" }).click();
  await expect(booking.locator("p[role=alert]")).toHaveText("Please fill in all required fields.");
  await openNewPatient(page);
  await picker.getByLabel("Patient name", { exact: true }).fill(name);
  await expect(box).toContainText("Same name");
  await picker.getByRole("button", { name: "Add Patient", exact: true }).click();
  await expect(picker.locator("p[role=alert]")).toHaveText("Please fill in all required fields.");
  await picker.getByLabel("Phone", { exact: true }).fill(randomPhone());
  await expect(box.getByRole("button", { name: "No, someone else" })).toHaveCount(0);
  await picker.getByRole("button", { name: "Add Patient", exact: true }).click();
  await expect(picker).toBeHidden();
  await booking.getByRole("button", { name: "Book" }).click();
  // A new code (the message from the last booking may still be showing until this one replaces it).
  await expect(page.locator("p[role=status]")).toHaveText(new RegExp(`^Booked (?!${code})${appConfig.patients.codePrefix}`));

  await page.getByRole("link", { name: "Patients", exact: true }).click();
  await expect(page.getByRole("listitem", { name: /^Patient / })).toHaveCount(2);

  // Editing: a phone IDENTICAL to another patient's is pointed out (written differently is still identical).
  const phone = "050-7654321";
  await page.getByRole("listitem", { name: `Patient ${code}` }).getByRole("link").click();
  await page.getByRole("button", { name: "Edit phone" }).click();
  const phoneField = page.getByRole("textbox", { name: "Phone" });
  const nameField = page.getByRole("textbox", { name: "Patient name" });
  const heading = page.locator("h1.text-title"); // the patient's name (the list's own title is hidden on a phone)
  await expect(phoneField).toBeFocused(); // the number itself became a field; no window
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await phoneField.fill(phone);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator("p[role=status]")).toHaveText(`${code} saved on all your devices.`, { timeout: 20_000 });
  await expect(phoneField).toHaveCount(0);
  await expect(page.getByRole("link", { name: phone })).toBeVisible();
  await page.getByRole("link", { name: "Patients", exact: true }).click();
  await page.getByRole("listitem", { name: /^Patient / }).filter({ hasNotText: code }).getByRole("link").click();
  await page.getByRole("button", { name: "Edit phone" }).click();
  const note = page.getByRole("note", { name: "Same phone" });
  await phoneField.fill("050-7654322"); // similar only: nothing to say
  await expect(note).toBeHidden();
  await phoneField.fill("+972 50 765 4321");
  await expect(note).toContainText(`${name} · ${code}`);
  await page.locator("dt", { hasText: /^Phone$/ }).click(); // a tap outside doesn't save it unasked
  await expect(note).toBeVisible();
  await page.getByRole("button", { name: "Save anyway" }).click(); // family members can share a phone
  await expect(page.locator("p[role=status]")).toContainText("saved on all your devices.", { timeout: 20_000 });
  await expect(phoneField).toHaveCount(0);

  // The name: the cursor at its end; Escape puts the old one back.
  const old = await heading.innerText();
  await page.getByRole("button", { name: "Edit name" }).click();
  await expect(nameField).toBeFocused();
  await expect(nameField).toHaveValue(old);
  await page.keyboard.type(" Jr");
  await expect(nameField).toHaveValue(`${old} Jr`);
  await expect(note).toBeHidden(); // changing only the name never asks about the phone
  await page.keyboard.press("Escape");
  await expect(heading).toHaveText(old);
  // Enter saves; so does a tap outside.
  await page.getByRole("button", { name: "Edit name" }).click();
  await page.keyboard.type(" Jr");
  await page.keyboard.press("Enter");
  await expect(heading).toHaveText(`${old} Jr`);
  await page.getByRole("button", { name: "Edit name" }).click();
  await nameField.fill(old);
  await page.getByRole("button", { name: "Edit phone" }).click(); // straight to the other pencil: saves the name, opens the phone
  await expect(phoneField).toBeFocused();
  await expect(heading).toHaveText(old);
  await page.locator("dt", { hasText: /^Phone$/ }).click(); // nothing changed: it just closes
  await expect(phoneField).toHaveCount(0);
  await page.getByRole("button", { name: "Edit name" }).click();
  await nameField.fill(`${old} Sr`);
  await page.locator("dt", { hasText: /^Phone$/ }).click();
  await expect(nameField).toHaveCount(0);
  await expect(heading).toHaveText(`${old} Sr`);
  await page.reload();
  await expect(heading).toHaveText(`${old} Sr`);
});
