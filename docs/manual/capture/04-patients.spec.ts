/**
 * Chapter 6: My Patients. The list, search, a look-alike new patient ("Already in My Patients?"),
 * Find Duplicates and merging, a patient's page (edit, Find Similar, an appointment, delete), Export.
 */
import { expect, test } from "@playwright/test";
import { MEREDITH, PATIENTS, fillTimes, nextWeekDay, phone, savePhone, shot, tab, tapPlus, toast } from "./helpers";

test("my patients", async ({ browser }) => {
  const m = await phone(browser, MEREDITH);
  await m.page.goto("/");

  // A new patient who looks like Denny (same phone): the app asks first. Booked anyway, as someone else.
  await tab(m.page, "Calendar");
  await m.page.getByRole("button", { name: "Next" }).click(); // next week: + needs a green time in the week shown
  await m.page.waitForTimeout(800);
  await tapPlus(m.page, "New appointment");
  const booking = m.page.getByRole("dialog", { name: "New Appointment" });
  await fillTimes(m.page, nextWeekDay(2), "15:00", "17:00");
  await booking.getByLabel("Procedure").fill("Check-up");
  await booking.getByRole("button", { name: "+ Add Patient" }).click();
  const picker = m.page.getByRole("dialog", { name: "Add Patient" });
  await picker.getByLabel("Patient name", { exact: true }).fill("Dennis Duquette");
  await picker.getByLabel("Phone", { exact: true }).fill(PATIENTS.denny.phone);
  await expect(picker.getByRole("group", { name: "Already in My Patients?" })).toBeVisible();
  await shot(m.page, "patients-look-alike", picker.getByRole("group", { name: "Already in My Patients?" }));
  await picker.getByRole("button", { name: "Add Patient", exact: true }).click();
  await booking.getByRole("button", { name: "Book", exact: true }).click();
  await expect(toast(m.page)).toContainText("Booked");

  // The list.
  await tab(m.page, "My Patients");
  await expect(m.page.getByText(PATIENTS.denny.name)).toBeVisible();
  await shot(m.page, "patients-list", m.page.getByRole("button", { name: /Find Duplicates/ }));
  await m.page.getByLabel("Search patients").fill("Duq");
  await shot(m.page, "patients-search");
  await m.page.getByLabel("Search patients").fill("");

  // Add Patient from the list (the person-with-plus icon): the window only, closed without adding.
  await m.page.getByRole("button", { name: "Add Patient", exact: true }).click();
  const add = m.page.getByRole("dialog", { name: "Add Patient" });
  await add.getByLabel("Patient name", { exact: true }).fill("Preston Burke");
  await add.getByLabel("Phone", { exact: true }).fill("057-333-1188");
  await shot(m.page, "patients-add", add.getByRole("button", { name: "Add Patient", exact: true }));
  await m.page.keyboard.press("Escape");
  await expect(add).toBeHidden();

  // Find Duplicates: Denny and Dennis.
  await m.page.getByRole("button", { name: /Find Duplicates/ }).click();
  const dupes = m.page.getByRole("dialog", { name: "Find Duplicates" });
  await expect(dupes.getByRole("group", { name: "Look-alike patients" })).toBeVisible();
  await shot(m.page, "patients-duplicates");
  await dupes.getByRole("button", { name: "Merge…" }).click();
  await expect(dupes.getByRole("group", { name: "Merge patients" })).toBeVisible();
  // Both have one appointment, so either name may be offered first: keep Denny's.
  await dupes.getByRole("radio", { name: PATIENTS.denny.name }).check();
  await shot(m.page, "patients-merge", dupes.getByRole("button", { name: "Merge patients" }));
  await dupes.getByRole("button", { name: "Merge patients" }).click();
  await m.page.keyboard.press("Escape");

  // Export.
  await m.page.getByRole("button", { name: "Export to Excel" }).click();
  await expect(m.page.getByRole("dialog", { name: "Export My Patients" })).toBeVisible();
  await shot(m.page, "patients-export");
  await m.page.getByRole("dialog", { name: "Export My Patients" }).getByRole("button", { name: "Cancel", exact: true }).click();

  // A patient's page.
  await m.page.reload();
  await m.page.getByRole("link", { name: new RegExp(PATIENTS.denny.name) }).first().click();
  await expect(m.page.getByRole("heading", { name: PATIENTS.denny.name })).toBeVisible();
  await shot(m.page, "patient-page");
  await m.page.getByRole("button", { name: "Edit name and phone" }).click();
  await shot(m.page, "patient-edit");
  await m.page.keyboard.press("Escape");
  await m.page.getByRole("button", { name: /Composite filling/ }).first().click();
  await shot(m.page, "patient-appointment");
  await m.page.keyboard.press("Escape");

  // Delete (asked first; cancelled here).
  await m.page.getByRole("button", { name: "Delete patient" }).click();
  await expect(m.page.getByRole("dialog", { name: "Delete Patient?" })).toBeVisible();
  await shot(m.page, "patient-delete");
  await m.page.getByRole("dialog", { name: "Delete Patient?" }).getByRole("button", { name: "Keep patient" }).click();

  await savePhone(m.context, MEREDITH);
});
