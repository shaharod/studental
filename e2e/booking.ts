/**
 * Shared steps for the New Appointment window: every booking needs a patient (user, 2026-12-13).
 */
import { expect, type Page } from "@playwright/test";
import { DateTime } from "luxon";
import { appConfig } from "../src/config/app.config";

function randomFrom(chars: string, n: number) {
  return Array.from({ length: n }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
}

/** A name unlike any other test patient's (digits don't count as name letters, so letters only). */
export function randomPatientName() {
  return `Pt ${randomFrom("abcdefghijklmnopqrstuvwxyz", 10)}`;
}

export function randomPhone() {
  return `05${randomFrom("0123456789", 8)}`;
}

/** The calendar's "+" menu → Open Slots: the screen where my open slots are changed (Done leaves it). */
export async function openSlotsScreen(page: Page) {
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("menuitem", { name: /^Open Slots/ }).click();
}

/** Sunday of the week a date is in. */
const weekOf = (d: DateTime) => d.startOf("day").minus({ days: d.weekday % 7 }).toISODate();

/**
 * The calendar's "+" menu → New Appointment. `day` (yyyy-MM-dd): that day's week is shown first, because "+"
 * offers only the week shown (late in the week, "in two days" is already the next one).
 */
export async function openNewAppointment(page: Page, day?: string) {
  const { timeZone } = appConfig.calendar;
  if (day && weekOf(DateTime.fromISO(day, { zone: timeZone })) !== weekOf(DateTime.now().setZone(timeZone))) {
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Next", exact: true }).click();
  }
  await page.waitForLoadState("networkidle"); // "+" does nothing until the calendar has loaded
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("menuitem", { name: /^New Appointment/ }).click();
}

/** In New Appointment: the Patient list, then "New Patient" (its window opens). */
export async function openNewPatient(page: Page) {
  const window = page.getByRole("dialog", { name: "New Appointment" });
  await window.getByRole("button", { name: /^Patient/ }).click();
  await window.getByRole("button", { name: "New Patient", exact: true }).click();
}

/** In New Appointment: the Patient list → "New Patient", then a new patient (name and phone are both required). */
export async function addNewPatient(page: Page, name = randomPatientName(), phone = randomPhone()) {
  await openNewPatient(page);
  const picker = page.getByRole("dialog", { name: "Add Patient" });
  await picker.getByLabel("Patient name", { exact: true }).fill(name);
  await picker.getByLabel("Phone", { exact: true }).fill(phone);
  await picker.getByRole("button", { name: "Add Patient", exact: true }).click();
  await expect(picker).toBeHidden();
}
