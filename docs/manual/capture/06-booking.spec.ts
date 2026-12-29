/**
 * Chapter 9: the booking link. Meredith sends Izzie a link from Izzie's page; Izzie (no account)
 * picks a time; the request shows in Meredith's inbox; Meredith approves; Izzie's page says Confirmed.
 * The decided request opens the patient's page and goes to the archive. Then George gets a link too and
 * Meredith deletes his request: "Decline it?" → Decline. The archive keeps Izzie's (M2-H Inbox).
 */
import { expect, test, type Browser, type Page } from "@playwright/test";
import { inboxBack, inboxPage, lineName, messageMenu, PHONE, row, rowButton, showView, viewSwitch, WIDE } from "./inbox";
import { LANGUAGE, MEREDITH, PATIENTS, PROCEDURES, T, inboxWithCount, nextWeekDay, phone, savePhone, say, shot, tab } from "./helpers";

const REQUEST = (status: keyof typeof T.notices.bookingStatus) => lineName(T.notices.lineBookingRequest, { mark: T.notices.bookingStatus[status] });
/** A time to choose on the patient's page (in Hebrew it may carry invisible direction marks). */
const TIME = /^\W*\d\d:\d\d–\d\d:\d\d\W*$/;

test("booking link", async ({ browser }) => {
  const m = await phone(browser, MEREDITH);
  await m.page.goto("/");
  await tab(m.page, "patients");
  await m.page.getByRole("link", { name: new RegExp(PATIENTS.izzie.name) }).first().click();
  await expect(m.page.getByRole("heading", { name: PATIENTS.izzie.name })).toBeVisible();
  await shot(m.page, "link-patient-page", m.page.getByRole("button", { name: T.booking.sendTitle }));

  // Send Booking Link.
  await m.page.getByRole("button", { name: T.booking.sendTitle }).click();
  const dialog = m.page.getByRole("dialog", { name: T.booking.sendTitle });
  await dialog.getByLabel(T.calendar.procedure).fill(PROCEDURES.checkup);
  await dialog.getByLabel(T.booking.from, { exact: true }).fill(nextWeekDay(0).toFormat("yyyy-MM-dd"));
  await dialog.getByLabel(T.booking.to, { exact: true }).fill(nextWeekDay(4).toFormat("yyyy-MM-dd"));
  await dialog.getByLabel(T.booking.address).fill(say("Dental School Clinic, 2nd floor, chair 14", "מרפאת בית הספר לרפואת שיניים, קומה 2, כיסא 14"));
  await dialog.getByLabel(T.booking.note).fill(say("Please arrive 10 minutes early.", "נא להגיע 10 דקות לפני הזמן."));
  await expect(dialog.getByRole("group", { name: /./ }).getByRole("checkbox").first()).toBeVisible();
  await dialog.evaluate((el) => {
    for (let e: HTMLElement | null = el as HTMLElement; e; e = e.parentElement) e.scrollTop = 0;
  });
  await shot(m.page, "link-form");
  const times = dialog.getByRole("region", { name: T.booking.timesToOffer });
  await times.scrollIntoViewIfNeeded();
  await shot(m.page, "link-times", times);
  await dialog.getByRole("button", { name: T.booking.createLink }).click();
  const ready = m.page.getByRole("dialog", { name: T.booking.linkReady });
  await expect(ready).toBeVisible();
  await shot(m.page, "link-ready", ready.getByRole("link", { name: T.booking.sendWhatsApp }));
  const text = new URL((await ready.getByRole("link", { name: T.booking.sendWhatsApp }).getAttribute("href"))!).searchParams.get("text")!;
  const link = text.match(/https?:\/\/\S+/)![0];
  await ready.getByRole("button", { name: T.common.close }).click();
  await m.page.reload();
  await m.page.locator("section", { has: m.page.getByRole("heading", { name: T.booking.links }) }).scrollIntoViewIfNeeded();
  await shot(m.page, "link-list");

  // Izzie opens the link: no account, nothing to type.
  const p = await browser.newContext(LANGUAGE);
  const patient = await p.newPage();
  await patient.goto(link);
  await expect(patient.getByRole("heading", { level: 1 })).toContainText(MEREDITH.first);
  await shot(patient, "link-patient-days");
  const day = patient.locator("section[aria-labelledby='booking-days'] button").first();
  if (await day.isVisible().catch(() => false)) await day.click();
  const time = patient.getByRole("button", { name: TIME }).first();
  await shot(patient, "link-patient-times", time);
  await time.click();
  await shot(patient, "link-patient-confirm", patient.getByRole("button", { name: T.bookingPublic.request }));
  await patient.getByRole("button", { name: T.bookingPublic.request }).click();
  await expect(patient.getByText(T.bookingPublic.waitingLabel, { exact: true })).toBeVisible();
  await shot(patient, "link-patient-waiting");

  // Meredith: the Inbox page, Bookings.
  await m.page.goto("/");
  await inboxWithCount(m.page).click();
  const inbox = inboxPage(m.page);
  await showView(m.page, "bookings");
  const izzieRow = rowButton(inbox, REQUEST("waiting"));
  await expect(izzieRow).toBeVisible();
  await shot(m.page, "link-inbox", izzieRow);
  await izzieRow.click();
  const approve = inbox.getByRole("button", { name: T.booking.approve });
  await expect(approve).toBeVisible();
  await shot(m.page, "inbox-opened-booking", approve);
  // The same on a wide screen (a Mac): side bar, list and the open request side by side.
  await m.page.setViewportSize(WIDE);
  await expect(approve).toBeVisible();
  await shot(m.page, "inbox-wide-booking", approve);
  await m.page.setViewportSize(PHONE);
  await approve.click();
  await expect(inbox.getByRole("status")).toContainText(T.booking.approvedTell);
  await shot(m.page, "link-approved", inbox.getByRole("link", { name: T.booking.sendWhatsApp }));
  await inbox.getByRole("button", { name: T.common.done }).click();

  // The decided message: its outcome and the patient's page. Then it goes to the archive by hand
  // (the ⋯ on the open message).
  await rowButton(inbox, REQUEST("approved")).click();
  await expect(inbox.getByRole("link", { name: T.inbox.booking.openPatient })).toBeVisible();
  await shot(m.page, "inbox-decided", inbox.getByRole("link", { name: T.inbox.booking.openPatient }));
  await messageMenu(inbox, T.inbox.menu.archive);
  await expect(inbox.getByText(T.inbox.empty)).toBeVisible();
  await inboxBack(m.page).click(); // the Inbox is its own screen: back to Home

  // Izzie's page now says Confirmed.
  await patient.reload();
  await expect(patient.getByRole("button", { name: T.bookingPublic.addToCalendar })).toBeVisible();
  await shot(patient, "link-patient-confirmed");
  await p.close();

  // George: a second link, and this time Meredith declines.
  const georgeLink = await quickLink(m.page, PATIENTS.george.name, PROCEDURES.cleaning);
  await patientRequests(browser, georgeLink);
  await m.page.goto("/");
  await inboxWithCount(m.page).click();
  const list = inboxPage(m.page);
  await showView(m.page, "bookings"); // General still has unread messages: the page opens there
  // Delete on a waiting request (its row's ⋯) asks first.
  const georgeRow = row(list, REQUEST("waiting"));
  await georgeRow.getByRole("button", { name: T.inbox.menu.more, exact: true }).click();
  await m.page.getByRole("menuitem", { name: T.inbox.menu.delete, exact: true }).click();
  const confirm = m.page.getByRole("group", { name: T.inbox.booking.declineIt }).or(m.page.getByRole("dialog", { name: T.inbox.booking.declineIt }));
  await expect(confirm).toBeVisible();
  await shot(m.page, "inbox-decline-confirm", confirm.getByRole("button", { name: T.inbox.booking.decline }));
  await confirm.getByRole("button", { name: T.inbox.booking.decline }).click();
  await expect(m.page.getByRole("status").filter({ hasText: T.booking.declinedTell.split(/[.:]/)[0] })).toBeVisible();
  await shot(m.page, "link-declined");
  await m.page.getByRole("button", { name: T.common.done }).click();
  await expect(list.getByText(T.inbox.empty)).toBeVisible();

  // The Archive: one folder for both boxes, each row labelled with its box.
  await showView(m.page, "archive");
  const archived = row(list, REQUEST("approved"));
  await expect(archived).toBeVisible();
  await shot(m.page, "inbox-archive", [viewSwitch(m.page, "archive"), archived]);

  await savePhone(m.context, MEREDITH);
});

/** Sends a booking link from a patient's page with the usual dates (no pictures); returns the link. */
async function quickLink(page: Page, patientName: string, procedure: string): Promise<string> {
  await page.goto("/");
  await tab(page, "patients");
  await page.getByRole("link", { name: new RegExp(patientName) }).first().click();
  await page.getByRole("button", { name: T.booking.sendTitle }).click();
  const dialog = page.getByRole("dialog", { name: T.booking.sendTitle });
  await dialog.getByLabel(T.calendar.procedure).fill(procedure);
  await dialog.getByLabel(T.booking.from, { exact: true }).fill(nextWeekDay(0).toFormat("yyyy-MM-dd"));
  await dialog.getByLabel(T.booking.to, { exact: true }).fill(nextWeekDay(4).toFormat("yyyy-MM-dd"));
  await expect(dialog.getByRole("group", { name: /./ }).getByRole("checkbox").first()).toBeVisible();
  await dialog.getByRole("button", { name: T.booking.createLink }).click();
  const ready = page.getByRole("dialog", { name: T.booking.linkReady });
  const text = new URL((await ready.getByRole("link", { name: T.booking.sendWhatsApp }).getAttribute("href"))!).searchParams.get("text")!;
  await ready.getByRole("button", { name: T.common.close }).click();
  return text.match(/https?:\/\/\S+/)![0];
}

/** The patient opens the link and requests the first time offered. */
async function patientRequests(browser: Browser, link: string) {
  const p = await browser.newContext(LANGUAGE);
  const patient = await p.newPage();
  await patient.goto(link);
  const day = patient.locator("section[aria-labelledby='booking-days'] button").first();
  if (await day.isVisible().catch(() => false)) await day.click();
  await patient.getByRole("button", { name: TIME }).first().click();
  await patient.getByRole("button", { name: T.bookingPublic.request }).click();
  await expect(patient.getByText(T.bookingPublic.waitingLabel, { exact: true })).toBeVisible();
  await p.close();
}
