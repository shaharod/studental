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
import { addNewPatient, randomPhone } from "./booking";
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
  await page.getByRole("button", { name: "Open Slots", exact: true }).click();
  await page.getByRole("button", { name: "New open slot" }).click();
  await fillTimes(page, 0, 3 * HOUR);
  await page.getByRole("dialog").getByRole("button", { name: "Add open slot" }).click();
  await expect(page.locator("p[role=status]")).toHaveText("Open slot added.");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  // Show tomorrow, so a new appointment starts there (not at "now", which may have no open slot).
  await page.getByRole("button", { name: "Day", exact: true }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.locator(".sd-bookable, .sd-only-me").first()).toBeVisible(); // tomorrow's open slot has loaded
  await page.getByRole("button", { name: "New appointment" }).click();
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
  await expect(facts).toContainText("1 h");
  await expect(facts).toContainText("No partner");
  await expect(facts).toContainText("by you");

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
  await page.getByRole("button", { name: "Delete patient" }).click();
  const dialog = page.getByRole("dialog", { name: "Delete patient?" });
  await expect(dialog).toContainText("They have 1 upcoming appointment:");
  await expect(dialog.getByRole("listitem")).toContainText("Checkup");
  await dialog.getByRole("button", { name: "Keep patient" }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();

  await page.getByRole("button", { name: "Delete patient" }).click();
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
  await page.getByRole("button", { name: "Export to Excel" }).click();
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

test("Home: with nothing today, the next appointment shows the name and phone, and opens the patient", async ({ page }) => {
  const name = `Owen Home ${rand()}`;
  const phone = "050-1112233";
  const code = await patientWithAppointment(page, name);
  await page.getByRole("button", { name: "Edit name and phone" }).click();
  await page.getByRole("dialog").getByLabel("Phone").fill(phone);
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(page.locator("p[role=status]")).toHaveText(`${code} saved on all your devices.`, { timeout: 20_000 });

  await page.getByRole("link", { name: "Home", exact: true }).click();
  const today = page.getByRole("region", { name: "Today" });
  await expect(today.getByText("No appointments today.")).toBeVisible();
  const tomorrow = DateTime.now().setZone(timeZone).plus({ days: 1 }).setLocale(appConfig.i18n.formatLocale.en);
  await expect(today.getByRole("heading", { name: `Next: ${tomorrow.toFormat("ccc d LLL")}` })).toBeVisible();
  await expect(today.getByRole("link", { name: `Call ${name}` })).toHaveAttribute("href", `tel:${phone}`);
  await expect(today).toContainText("Checkup");
  await expect(today).toContainText("Main");
  await today.getByRole("link", { name: new RegExp(`^${name} [0-9:–]+`) }).click(); // the row (name first, then the time), not the call button
  await expect(page).toHaveURL(new RegExp(`/patients/${code}\\?from=home$`));
  await page.getByRole("link", { name: "Back to Home" }).click(); // opened from Home: back goes Home
  await expect(today).toBeVisible();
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
    await page.getByRole("button", { name: "New appointment" }).click();
    await fillTimes(page, from, to);
    await page.getByRole("dialog").getByLabel("Procedure").fill("Checkup");
  }
  const box = page.getByRole("group", { name: "Already in My Patients?" });
  const picker = page.getByRole("dialog", { name: "Add Patient" });
  const booking = page.getByRole("dialog", { name: "New Appointment" });

  // A typo in the name: the box offers the patient I have; using it books them, no new patient.
  await newAppointment(2 * HOUR, 3 * HOUR);
  await booking.getByRole("button", { name: "+ Add Patient" }).click();
  // The magnifying glass finds my patients by what's typed (nothing typed: all of them),
  // by name and phone; codes are for the system only.
  const myList = picker.getByRole("list", { name: "My patients" });
  await picker.getByRole("button", { name: "Search my patients by name" }).click();
  await expect(myList).toContainText(name);
  await expect(myList).not.toContainText(code);
  await picker.getByLabel("Patient name", { exact: true }).fill("zzz");
  await expect(picker).toContainText("No patient matches.");
  await picker.getByRole("button", { name: "Search my patients by name" }).click(); // closes the results
  await expect(myList).toBeHidden();
  await picker.getByLabel("Patient name", { exact: true }).fill("owen twinn");
  await expect(box).toContainText(name);
  await expect(box).toContainText(`${code} · Similar name`);
  await box.getByRole("button", { name: "Use this patient" }).click();
  await expect(picker).toBeHidden();
  await expect(booking.getByRole("group", { name: "Patient", exact: true })).toContainText(name);
  await booking.getByRole("button", { name: "Book" }).click();
  await expect(page.locator("p[role=status]")).toHaveText(`Booked ${code}.`); // the same patient

  // Someone else with the same name: the box suggests the one I have; not using it = a new patient.
  // Name and phone are both required.
  await newAppointment(0, HOUR);
  await booking.getByRole("button", { name: "Book" }).click();
  await expect(booking.locator("p[role=alert]")).toHaveText("Please fill in all required fields.");
  await booking.getByRole("button", { name: "+ Add Patient" }).click();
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
  await page.getByRole("button", { name: "Edit name and phone" }).click();
  await page.getByRole("dialog").getByLabel("Phone").fill(phone);
  await page.getByRole("dialog").getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator("p[role=status]")).toHaveText(`${code} saved on all your devices.`, { timeout: 20_000 });
  await page.getByRole("link", { name: "Patients", exact: true }).click();
  await page.getByRole("listitem", { name: /^Patient / }).filter({ hasNotText: code }).getByRole("link").click();
  await page.getByRole("button", { name: "Edit name and phone" }).click();
  const dialog = page.getByRole("dialog");
  const note = dialog.getByRole("note", { name: "Same phone" });
  await dialog.getByLabel("Phone").fill("050-7654322"); // similar only: nothing to say
  await expect(note).toBeHidden();
  await dialog.getByLabel("Phone").fill("+972 50 765 4321");
  await expect(note).toContainText(`${name} · ${code}`);
  await dialog.getByRole("button", { name: "Save anyway" }).click(); // family members can share a phone
  await expect(page.locator("p[role=status]")).toContainText("saved on all your devices.", { timeout: 20_000 });
  // Editing only the name afterwards doesn't ask again.
  await page.getByRole("button", { name: "Edit name and phone" }).click();
  await dialog.getByLabel("Patient name").fill(`${name} Jr`);
  await expect(note).toBeHidden();
  await expect(dialog.getByRole("button", { name: "Save", exact: true })).toBeVisible();
});
