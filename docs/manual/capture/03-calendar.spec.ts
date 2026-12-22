/**
 * Chapters 4–5: the calendar. Both students add open slots for next week; Meredith sees where
 * they're both open (green), the Show panel, matches one of Cristina's slots, and books patients:
 * as main with Cristina, as main alone, and as Cristina's assistant. Cristina sees them her way.
 * Also: the two "can't book here" windows, Copy Last Week, an appointment's box and its Edit.
 */
import { expect, test, type Page } from "@playwright/test";
import { expectCurrentView, inboxBack, inboxPage, PHONE, row, rowButton, WIDE } from "../../../e2e/inbox";
import type { DateTime } from "luxon";
import {
  CRISTINA,
  MEREDITH,
  PATIENTS,
  fillTimes,
  nextWeekDay,
  onScreen,
  scrollHoursTo,
  phone,
  savePhone,
  shot,
  tapPlus,
  tab,
  toast,
} from "./helpers";

/** Calendar → Open Slots, then › to next week. */
async function openSlotsNextWeek(page: Page) {
  await tab(page, "Calendar");
  await page.getByRole("button", { name: "Open Slots", exact: true }).click();
  await expect(page.getByText("Editing your open slots")).toBeVisible();
  await page.getByRole("button", { name: "Next" }).click();
  await scrollHoursTo(page, "07:00");
}

/** + on the open-slots screen: one slot (all partners see it). */
async function addSlot(page: Page, day: DateTime, from: string, to: string, picture?: string) {
  await tapPlus(page, "New open slot");
  const dialog = page.getByRole("dialog", { name: "Add Open Slot" });
  await fillTimes(page, day, from, to);
  if (picture) await shot(page, picture, dialog.getByRole("group").or(dialog.locator("fieldset")).first());
  await dialog.getByRole("button", { name: "Add Open Slot" }).click();
  await expect(toast(page)).toContainText(/Open slot (added|extended)/);
}

/** + on the everyday calendar: New Appointment, filled in up to the patient. */
async function newAppointment(page: Page, day: DateTime, from: string, to: string, procedure: string) {
  await tapPlus(page, "New appointment");
  await fillTimes(page, day, from, to);
  await page.getByRole("dialog", { name: "New Appointment" }).getByLabel("Procedure").fill(procedure);
}

/** In New Appointment: Add Patient → a new patient, name and phone. */
async function newPatient(page: Page, p: { name: string; phone: string }, picture?: string) {
  await page.getByRole("dialog", { name: "New Appointment" }).getByRole("button", { name: "+ Add Patient" }).click();
  const picker = page.getByRole("dialog", { name: "Add Patient" });
  await picker.getByLabel("Patient name", { exact: true }).fill(p.name);
  await picker.getByLabel("Phone", { exact: true }).fill(p.phone);
  if (picture) await shot(page, picture, picker.getByRole("button", { name: "Add Patient", exact: true }));
  await picker.getByRole("button", { name: "Add Patient", exact: true }).click();
  await expect(picker).toBeHidden();
}

async function bookIt(page: Page) {
  await page.getByRole("dialog", { name: "New Appointment" }).getByRole("button", { name: "Book", exact: true }).click();
  await expect(toast(page)).toContainText("Booked");
}

test("calendar: open slots, shared times, appointments", async ({ browser }) => {
  const sun = nextWeekDay(0);
  const mon = nextWeekDay(1);
  const tue = nextWeekDay(2);
  const wed = nextWeekDay(3);
  const thu = nextWeekDay(4);

  const m = await phone(browser, MEREDITH);
  const c = await phone(browser, CRISTINA);
  await m.page.goto("/");
  await c.page.goto("/");

  // The calendar, empty.
  await tab(m.page, "Calendar");
  await scrollHoursTo(m.page, "07:00");
  await shot(m.page, "cal-empty", m.page.getByRole("button", { name: "Open Slots", exact: true }));

  // Meredith's open slots next week.
  await openSlotsNextWeek(m.page);
  await shot(m.page, "slots-screen-empty", m.page.getByRole("button", { name: "New open slot" }));
  await addSlot(m.page, sun, "08:00", "14:00", "slots-add");
  await addSlot(m.page, mon, "08:00", "12:00");
  await addSlot(m.page, tue, "12:00", "17:00");
  await addSlot(m.page, wed, "08:00", "13:00");

  // Cristina's open slots next week (one on Thursday, where Meredith has none).
  await openSlotsNextWeek(c.page);
  await addSlot(c.page, sun, "10:00", "16:00");
  await addSlot(c.page, mon, "08:00", "12:00");
  await addSlot(c.page, wed, "09:00", "13:00");
  await addSlot(c.page, thu, "09:00", "13:00");
  await c.page.getByRole("button", { name: "Done", exact: true }).click();

  // Meredith's open-slots screen now shows Cristina's Thursday slot, dashed: tap to match it.
  await m.page.reload();
  await m.page.getByRole("button", { name: "Open Slots", exact: true }).click();
  await m.page.getByRole("button", { name: "Next" }).click();
  await m.page.waitForTimeout(800);
  await scrollHoursTo(m.page, "07:00");
  const match = await onScreen(m.page, ".sd-free-match");
  await shot(m.page, "slots-screen", match);
  await match.click();
  const matchDialog = m.page.getByRole("dialog", { name: "Match Cristina's Open Slot" });
  await expect(matchDialog).toBeVisible();
  await fillTimes(m.page, thu, "09:00", "12:00");
  await shot(m.page, "slots-match", matchDialog.getByRole("button", { name: "I'm Open Then Too" }));
  await matchDialog.getByRole("button", { name: "I'm Open Then Too" }).click();
  await expect(toast(m.page)).toContainText("You're both open then now.");

  // Tap one of my slots: change it, change who sees it, or remove it.
  await (await onScreen(m.page, ".sd-free-block", 2)).click();
  const mine = m.page.getByRole("dialog", { name: "My Open Slot" });
  await expect(mine).toBeVisible();
  await mine.getByText("From List").click();
  await shot(m.page, "slots-edit", mine.locator("fieldset"));
  await m.page.keyboard.press("Escape");

  // Copy Last Week, on the week after.
  await m.page.getByRole("button", { name: "Next" }).click();
  await m.page.waitForTimeout(800);
  await scrollHoursTo(m.page, "07:00");
  await m.page.getByRole("button", { name: "Copy last week" }).click();
  await expect(m.page.getByRole("dialog", { name: "Copy Last Week" })).toBeVisible();
  await shot(m.page, "slots-copy-week");
  await m.page.getByRole("dialog", { name: "Copy Last Week" }).getByRole("button", { name: "Cancel", exact: true }).click();

  // Week Templates: Meredith makes "Semester A" and applies it to two weeks, starting two weeks
  // after the week in the pictures (so the pictures of next week stay as they are).
  await m.page.getByRole("button", { name: "Templates", exact: true }).click();
  const list = m.page.getByRole("dialog", { name: "Templates" });
  await list.getByRole("button", { name: "New Template" }).click();
  const editor = m.page.getByRole("dialog", { name: "New Template" });
  await editor.getByLabel("Name").fill("Semester A");
  const rows: [number, string, string][] = [[0, "08:00", "12:00"], [2, "12:00", "16:00"]];
  for (const [i, [day, from, to]] of rows.entries()) {
    await editor.getByRole("button", { name: "Add Row" }).click();
    const row = editor.getByRole("listitem", { name: `Row ${i + 1}` });
    await row.getByLabel("Day").selectOption(String(day));
    await row.getByLabel("From", { exact: true }).fill(from);
    await row.getByLabel("To", { exact: true }).fill(to);
  }
  await editor.getByRole("button", { name: "Add Row" }).scrollIntoViewIfNeeded(); // its ring fully on the picture
  await shot(m.page, "slots-template-edit", editor.getByRole("button", { name: "Add Row" }));
  await editor.getByRole("button", { name: "Save" }).click();
  await expect(list.locator("p[role=status]")).toHaveText("Semester A saved.");
  const item = list.getByRole("listitem", { name: "Semester A" });
  await shot(m.page, "slots-templates", item.getByRole("button", { name: "Apply" }));
  await item.getByRole("button", { name: "Apply" }).click();
  const apply = m.page.getByRole("dialog", { name: "Apply Template" });
  const applyFrom = nextWeekDay(0).plus({ days: 14 });
  await apply.getByLabel("From", { exact: true }).fill(applyFrom.toFormat("yyyy-MM-dd"));
  await apply.getByLabel("To", { exact: true }).fill(applyFrom.plus({ days: 13 }).toFormat("yyyy-MM-dd"));
  await shot(m.page, "slots-template-apply", apply.getByRole("button", { name: "Apply" }));
  await apply.getByRole("button", { name: "Apply" }).click();
  await expect(toast(m.page)).toContainText("4 slots added.");

  // Cristina's Inbox (M2-H): the red count, then the Inbox page on Schedule with what Meredith opened
  // (newest on top, bold = not opened yet).
  await c.page.goto("/");
  const cBadge = c.page.getByRole("banner").getByRole("link", { name: /^Inbox: \d+$/ });
  await expect(cBadge).toBeVisible();
  await shot(c.page, "inbox-badge", cBadge);
  await cBadge.click();
  const cInbox = inboxPage(c.page);
  const cUnread = rowButton(cInbox, /^Meredith opened shared slots, .*, unread$/);
  await expect(cUnread.first()).toBeVisible();
  await expectCurrentView(c.page, "Schedule");
  await shot(c.page, "inbox-tabs", cInbox.getByRole("tablist"));
  // The oldest one (the template's Sundays) opened: the full sentence, Open the Same, its own ⋯.
  await cUnread.last().click();
  const openSame = cInbox.getByRole("button", { name: "Open the Same" });
  await expect(openSame).toBeVisible();
  await shot(c.page, "inbox-opened-schedule", openSame);
  // The same on a wide screen (a Mac): side bar, list and the open message side by side.
  await c.page.setViewportSize(WIDE);
  await expect(openSame).toBeVisible();
  await shot(c.page, "inbox-wide");
  await c.page.setViewportSize(PHONE);
  await expect(openSame).toBeVisible();
  await openSame.click();
  // Back to the list at once: that one is read now (regular, with its outcome); the others still bold.
  const cRead = rowButton(cInbox, /^Meredith opened shared slots, Opened the Same, [^,]+$/);
  await expect(cRead).toBeVisible();
  await shot(c.page, "notice-open-same", cRead);
  await shot(c.page, "inbox-unread-read", [cUnread.first(), cRead]);
  // Every row has its ⋯ (More) menu, without opening the message: Archive, Mark as Unread (only on a
  // read row, so this one), Delete.
  const readRow = row(cInbox, /^Meredith opened shared slots, Opened the Same, [^,]+$/);
  await readRow.getByRole("button", { name: "More", exact: true }).click();
  const rowMenuBox = c.page.getByRole("menu", { name: "More" });
  await expect(rowMenuBox.getByRole("menuitem", { name: "Mark as Unread", exact: true })).toBeVisible();
  await shot(c.page, "inbox-row-menu", rowMenuBox);
  await c.page.keyboard.press("Escape");
  await expect(rowMenuBox).toHaveCount(0);

  // Meredith hears that Cristina approved.
  await m.page.goto("/");
  await m.page.getByRole("banner").getByRole("link", { name: /^Inbox: \d+$/ }).click();
  const mInbox = inboxPage(m.page);
  await rowButton(mInbox, /^Cristina approved your open slots/).first().click();
  await expect(mInbox.getByText(/approved your open slots:/).first()).toBeVisible();
  await shot(m.page, "notice-approved", mInbox.getByText(/approved your open slots:/).first());
  // Back to where the story was (the Inbox is its own screen: "‹ Back" first), Open Slots, the week after next.
  await mInbox.getByRole("button", { name: "Back to Inbox" }).click();
  await inboxBack(m.page).click();
  await openSlotsNextWeek(m.page);
  await m.page.getByRole("button", { name: "Next" }).click();
  await m.page.waitForTimeout(800);
  await m.page.getByRole("button", { name: "Previous" }).click();
  await m.page.waitForTimeout(800);
  await m.page.getByRole("button", { name: "Done", exact: true }).click();
  await m.page.waitForTimeout(800);
  await scrollHoursTo(m.page, "07:00");

  // The everyday calendar: green where both are open.
  await shot(m.page, "cal-shared", await onScreen(m.page, ".sd-bookable"));
  await m.page.getByRole("button", { name: /^Show/ }).click();
  await shot(m.page, "cal-show-panel");
  await m.page.getByRole("checkbox", { name: "Just Mine" }).click();
  await m.page.getByRole("button", { name: "Done", exact: true }).click();
  await scrollHoursTo(m.page, "07:00");
  await shot(m.page, "cal-just-mine", await onScreen(m.page, ".sd-only-me"));

  // Tap a pale grey time (only me): Cristina has no open slot then.
  await (await onScreen(m.page, ".sd-only-me")).click();
  await expect(m.page.getByRole("dialog", { name: "Cristina Has No Open Slot" })).toBeVisible();
  await shot(m.page, "cal-only-me");
  await m.page.getByRole("button", { name: "Cancel", exact: true }).click();
  await m.page.getByRole("button", { name: /^Show/ }).click();
  await m.page.getByRole("checkbox", { name: "Just Mine" }).click();
  await m.page.getByRole("button", { name: "Done", exact: true }).click();

  // Tap a time with no open slot.
  await m.page.locator('td.fc-timegrid-slot-lane[data-time="20:00:00"]').first().scrollIntoViewIfNeeded();
  await m.page.locator('td.fc-timegrid-slot-lane[data-time="20:00:00"]').first().click({ force: true });
  await expect(m.page.getByRole("dialog", { name: "No Open Slot" })).toBeVisible();
  await shot(m.page, "cal-no-slot", m.page.getByRole("button", { name: "add an open slot first" }));
  await m.page.getByRole("button", { name: "OK", exact: true }).click();
  await scrollHoursTo(m.page, "07:00");

  // Book in a green slot: Sunday, with Cristina.
  await (await onScreen(m.page, ".sd-bookable")).click();
  const booking = m.page.getByRole("dialog", { name: "New Appointment" });
  await expect(booking).toBeVisible();
  await fillTimes(m.page, sun, "10:00", "12:00");
  await booking.getByLabel("Procedure").fill("Composite filling");
  await shot(m.page, "book-new", booking.getByRole("button", { name: /\+ Add Patient/ }));
  await newPatient(m.page, PATIENTS.denny, "book-patient");
  await shot(m.page, "book-ready", booking.getByRole("button", { name: "Book", exact: true }));
  await bookIt(m.page);

  // More: Monday with Cristina, Wednesday with Cristina, Tuesday alone.
  await newAppointment(m.page, mon, "08:00", "10:00", "Scaling and root planing");
  await newPatient(m.page, PATIENTS.izzie);
  await bookIt(m.page);
  await newAppointment(m.page, wed, "09:00", "11:00", "Crown preparation");
  await newPatient(m.page, PATIENTS.george);
  await bookIt(m.page);
  await newAppointment(m.page, tue, "13:00", "15:00", "Root canal treatment");
  await m.page.getByRole("dialog", { name: "New Appointment" }).getByLabel("With").selectOption({ label: "No partner" });
  await newPatient(m.page, PATIENTS.richard);
  await bookIt(m.page);

  // As Cristina's assistant: the patient is hers.
  await newAppointment(m.page, mon, "10:00", "12:00", "Extraction");
  await m.page.getByRole("dialog", { name: "New Appointment" }).getByRole("button", { name: "Assistant", exact: true }).click();
  await m.page.getByRole("dialog", { name: "New Appointment" }).getByRole("button", { name: /\+ Add Patient|Change/ }).click();
  await expect(m.page.getByRole("dialog", { name: "Add Patient" })).toBeVisible();
  await shot(m.page, "book-assistant-patient");
  await m.page.getByRole("dialog", { name: "Add Patient" }).getByRole("button", { name: "New patient" }).click();
  await shot(m.page, "book-assistant", m.page.getByRole("dialog", { name: "New Appointment" }).getByRole("button", { name: "Assistant", exact: true }));
  await bookIt(m.page);
  await expect(toast(m.page)).toBeHidden({ timeout: 15_000 });
  await scrollHoursTo(m.page, "07:00");
  await shot(m.page, "cal-booked");

  // Day view.
  await m.page.getByRole("button", { name: "Day", exact: true }).click();
  await scrollHoursTo(m.page, "07:00");
  await shot(m.page, "cal-day", m.page.getByRole("button", { name: "Day", exact: true }));
  await m.page.getByRole("button", { name: "Week", exact: true }).click();
  await m.page.waitForTimeout(800);
  await scrollHoursTo(m.page, "07:00");

  // An appointment's box, and Edit.
  await (await onScreen(m.page, ".sd-appt")).click();
  const appt = m.page.getByRole("dialog", { name: "Composite filling" });
  await expect(appt).toBeVisible();
  await shot(m.page, "appt-box", appt.getByRole("button", { name: "Edit", exact: true }));
  await appt.getByRole("button", { name: "Edit", exact: true }).click();
  await shot(m.page, "appt-edit");
  await m.page.keyboard.press("Escape");

  // Cristina's calendar: the same appointments, her way (codes, not names).
  await c.page.goto("/calendar"); // the notice step left her on Home
  await c.page.getByRole("button", { name: "Next" }).click();
  await c.page.waitForTimeout(1000);
  await scrollHoursTo(c.page, "07:00");
  await shot(c.page, "cal-partner-view");
  await (await onScreen(c.page, ".sd-appt")).click();
  await expect(c.page.getByRole("dialog", { name: "Composite filling" })).toBeVisible();
  await shot(c.page, "appt-partner-box");
  await c.page.keyboard.press("Escape");

  await savePhone(m.context, MEREDITH);
  await savePhone(c.context, CRISTINA);
});
