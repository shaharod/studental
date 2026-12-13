/**
 * Shared steps for the New Appointment window: every booking needs a patient (user, 2026-12-13).
 */
import { expect, type Page } from "@playwright/test";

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

/** In New Appointment: "+ Add Patient", then a new patient (name and phone are both required). */
export async function addNewPatient(page: Page, name = randomPatientName(), phone = randomPhone()) {
  await page.getByRole("dialog", { name: "New Appointment" }).getByRole("button", { name: "+ Add Patient" }).click();
  const picker = page.getByRole("dialog", { name: "Add Patient" });
  await picker.getByLabel("Patient name", { exact: true }).fill(name);
  await picker.getByLabel("Phone", { exact: true }).fill(phone);
  await picker.getByRole("button", { name: "Add Patient", exact: true }).click();
  await expect(picker).toBeHidden();
}
