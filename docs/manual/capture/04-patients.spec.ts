/**
 * Chapter 6: My Patients. The list, search, a look-alike new patient ("Already in My Patients?"),
 * Find Duplicates and merging, a patient's page (edit, Find Similar, an appointment, delete), Export.
 */
import { expect, test } from "@playwright/test";
import { MEREDITH, PATIENTS, PROCEDURES, T, fillTimes, nextWeekDay, phone, savePhone, say, shot, tab, tapPlus, toast } from "./helpers";

test("my patients", async ({ browser }) => {
  const m = await phone(browser, MEREDITH);
  await m.page.goto("/");

  // A new patient who looks like Denny (same phone): the app asks first. Booked anyway, as someone else.
  await tab(m.page, "calendar");
  await m.page.getByRole("button", { name: T.calendar.next }).click(); // next week: + needs a green time in the week shown
  await m.page.waitForTimeout(800);
  await tapPlus(m.page, "appointment");
  const booking = m.page.getByRole("dialog", { name: T.calendar.newAppointment });
  await fillTimes(m.page, nextWeekDay(2), "15:00", "17:00");
  await booking.getByLabel(T.calendar.procedure).fill(PROCEDURES.checkup);
  await booking.getByRole("button", { name: T.calendar.addPatientButton }).click();
  const picker = m.page.getByRole("dialog", { name: T.calendar.addPatient });
  await picker.getByLabel(T.calendar.patientName, { exact: true }).fill(say("Dennis Duquette", "דניס דוקט"));
  await picker.getByLabel(T.calendar.phone, { exact: true }).fill(PATIENTS.denny.phone);
  await expect(picker.getByRole("group", { name: T.calendar.alreadyIn })).toBeVisible();
  await shot(m.page, "patients-look-alike", picker.getByRole("group", { name: T.calendar.alreadyIn }));
  await picker.getByRole("button", { name: T.calendar.addPatient, exact: true }).click();
  await booking.getByRole("button", { name: T.calendar.book, exact: true }).click();
  await expect(toast(m.page)).toContainText(T.calendar.booked("§").split("§")[0].trim());

  // The list.
  await tab(m.page, "patients");
  await expect(m.page.getByText(PATIENTS.denny.name)).toBeVisible();
  await shot(m.page, "patients-list", m.page.getByRole("button", { name: T.patients.list.findDuplicates }));
  await m.page.getByLabel(T.patients.list.searchLabel).fill(say("Duq", "דוק"));
  await shot(m.page, "patients-search");
  await m.page.getByLabel(T.patients.list.searchLabel).fill("");

  // Add Patient from the list (the person-with-plus icon): the window only, closed without adding.
  await m.page.getByRole("button", { name: T.calendar.addPatient, exact: true }).click();
  const add = m.page.getByRole("dialog", { name: T.calendar.addPatient });
  await add.getByLabel(T.calendar.patientName, { exact: true }).fill(say("Preston Burke", "פרסטון ברק"));
  await add.getByLabel(T.calendar.phone, { exact: true }).fill("057-333-1188");
  await shot(m.page, "patients-add", add.getByRole("button", { name: T.calendar.addPatient, exact: true }));
  await m.page.keyboard.press("Escape");
  await expect(add).toBeHidden();

  // Find Duplicates: Denny and Dennis.
  await m.page.getByRole("button", { name: T.patients.list.findDuplicates }).click();
  const dupes = m.page.getByRole("dialog", { name: T.patients.duplicates.title });
  await expect(dupes.getByRole("group", { name: T.patients.duplicates.lookAlikeGroup })).toBeVisible();
  await shot(m.page, "patients-duplicates");
  await dupes.getByRole("button", { name: T.patients.duplicates.merge }).click();
  await expect(dupes.getByRole("group", { name: T.patients.duplicates.mergeGroup })).toBeVisible();
  // Both have one appointment, so either name may be offered first: keep Denny's.
  await dupes.getByRole("radio", { name: PATIENTS.denny.name }).check();
  await shot(m.page, "patients-merge", dupes.getByRole("button", { name: T.patients.duplicates.mergeConfirm }));
  await dupes.getByRole("button", { name: T.patients.duplicates.mergeConfirm }).click();
  await m.page.keyboard.press("Escape");

  // Export.
  await m.page.getByRole("button", { name: T.patients.list.exportExcel }).click();
  await expect(m.page.getByRole("dialog", { name: T.patients.exportFile.title })).toBeVisible();
  await shot(m.page, "patients-export");
  await m.page.getByRole("dialog", { name: T.patients.exportFile.title }).getByRole("button", { name: T.common.cancel, exact: true }).click();

  // A patient's page.
  await m.page.reload();
  await m.page.getByRole("link", { name: new RegExp(PATIENTS.denny.name) }).first().click();
  await expect(m.page.getByRole("heading", { name: PATIENTS.denny.name })).toBeVisible();
  await shot(m.page, "patient-page");
  await m.page.getByRole("button", { name: T.patients.page.editNamePhone }).click();
  await shot(m.page, "patient-edit");
  await m.page.keyboard.press("Escape");
  await m.page.getByRole("button", { name: new RegExp(PROCEDURES.filling) }).first().click();
  await shot(m.page, "patient-appointment");
  await m.page.keyboard.press("Escape");

  // Delete (asked first; cancelled here).
  await m.page.getByRole("button", { name: T.patients.page.deletePatient }).click();
  await expect(m.page.getByRole("dialog", { name: T.patients.delete.title })).toBeVisible();
  await shot(m.page, "patient-delete");
  await m.page.getByRole("dialog", { name: T.patients.delete.title }).getByRole("button", { name: T.patients.delete.keep }).click();

  await savePhone(m.context, MEREDITH);
});
