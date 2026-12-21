/**
 * Chapter 9: the booking link. Meredith sends Izzie a link from Izzie's page; Izzie (no account)
 * picks a time; the request shows in Meredith's inbox; Meredith approves; Izzie's page says Confirmed.
 * The decided request opens the patient's page and goes to the archive. Then George gets a link too and
 * Meredith deletes his request: "Decline it?" → Decline. The archive keeps Izzie's (M2-H Inbox).
 */
import { expect, test, type Browser, type Page } from "@playwright/test";
import { MEREDITH, PATIENTS, VISITOR_IP, nextWeekDay, phone, savePhone, shot, tab } from "./helpers";

test("booking link", async ({ browser }) => {
  const m = await phone(browser, MEREDITH);
  await m.page.goto("/");
  await tab(m.page, "My Patients");
  await m.page.getByRole("link", { name: new RegExp(PATIENTS.izzie.name) }).first().click();
  await expect(m.page.getByRole("heading", { name: PATIENTS.izzie.name })).toBeVisible();
  await shot(m.page, "link-patient-page", m.page.getByRole("button", { name: "Send Booking Link" }));

  // Send Booking Link.
  await m.page.getByRole("button", { name: "Send Booking Link" }).click();
  const dialog = m.page.getByRole("dialog", { name: "Send Booking Link" });
  await dialog.getByLabel("Procedure").fill("Check-up");
  await dialog.getByLabel("From", { exact: true }).fill(nextWeekDay(0).toFormat("yyyy-MM-dd"));
  await dialog.getByLabel("To", { exact: true }).fill(nextWeekDay(4).toFormat("yyyy-MM-dd"));
  await dialog.getByLabel("Address (optional)").fill("Dental School Clinic, 2nd floor, chair 14");
  await dialog.getByLabel("Note for the Patient (optional)").fill("Please arrive 10 minutes early.");
  await expect(dialog.getByRole("group", { name: /./ }).getByRole("checkbox").first()).toBeVisible();
  await dialog.evaluate((el) => {
    for (let e: HTMLElement | null = el as HTMLElement; e; e = e.parentElement) e.scrollTop = 0;
  });
  await shot(m.page, "link-form");
  await dialog.getByRole("region", { name: "Times to offer" }).or(dialog.locator("section[aria-label='Times to offer']")).scrollIntoViewIfNeeded();
  await shot(m.page, "link-times", dialog.locator("section[aria-label='Times to offer']"));
  await dialog.getByRole("button", { name: "Create Link" }).click();
  const ready = m.page.getByRole("dialog", { name: "Link Ready" });
  await expect(ready).toBeVisible();
  await shot(m.page, "link-ready", ready.getByRole("link", { name: "Send on WhatsApp" }));
  const text = new URL((await ready.getByRole("link", { name: "Send on WhatsApp" }).getAttribute("href"))!).searchParams.get("text")!;
  const link = text.match(/https?:\/\/\S+/)![0];
  await ready.getByRole("button", { name: "Close" }).click();
  await m.page.reload();
  await m.page.locator("section", { has: m.page.getByRole("heading", { name: "Booking Links" }) }).scrollIntoViewIfNeeded();
  await shot(m.page, "link-list");

  // Izzie opens the link: no account, nothing to type.
  const p = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": VISITOR_IP } });
  const patient = await p.newPage();
  await patient.goto(link);
  await expect(patient.getByRole("heading", { level: 1 })).toContainText("Meredith");
  await shot(patient, "link-patient-days");
  const day = patient.locator("section[aria-labelledby='booking-days'] button").first();
  if (await day.isVisible().catch(() => false)) await day.click();
  const time = patient.getByRole("button", { name: /^\d\d:\d\d–\d\d:\d\d$/ }).first();
  await shot(patient, "link-patient-times", time);
  await time.click();
  await shot(patient, "link-patient-confirm", patient.getByRole("button", { name: "Request" }));
  await patient.getByRole("button", { name: "Request" }).click();
  await expect(patient.getByText("Waiting", { exact: true })).toBeVisible();
  await shot(patient, "link-patient-waiting");

  // Meredith: the Inbox, Bookings tab.
  await m.page.goto("/");
  await m.page.getByRole("button", { name: /^Inbox: \d+$/ }).click();
  const inbox = m.page.getByRole("dialog", { name: "Inbox" });
  await inbox.getByRole("tab", { name: "Bookings" }).click();
  const izzieRow = inbox.getByRole("button", { name: /^New booking request, Waiting/ });
  await expect(izzieRow).toBeVisible();
  await shot(m.page, "link-inbox", izzieRow);
  await izzieRow.click();
  await expect(inbox.getByRole("button", { name: "Approve" })).toBeVisible();
  await shot(m.page, "inbox-opened-booking", inbox.getByRole("button", { name: "Approve" }));
  await inbox.getByRole("button", { name: "Approve" }).click();
  await expect(inbox.getByRole("status")).toContainText("Approved.");
  await shot(m.page, "link-approved", inbox.getByRole("link", { name: "Send on WhatsApp" }));
  await inbox.getByRole("button", { name: "Done" }).click();

  // The decided message: its outcome and the patient's page. Then it goes to the archive by hand.
  await inbox.getByRole("button", { name: /^New booking request, Approved/ }).click();
  await expect(inbox.getByRole("link", { name: "Open Patient Page" })).toBeVisible();
  await shot(m.page, "inbox-decided", inbox.getByRole("link", { name: "Open Patient Page" }));
  await inbox.getByRole("button", { name: "More" }).click();
  await inbox.getByRole("menuitem", { name: "Archive", exact: true }).click();
  await expect(inbox.getByText("Nothing new")).toBeVisible();
  await inbox.getByRole("button", { name: "Close" }).click();

  // Izzie's page now says Confirmed.
  await patient.reload();
  await expect(patient.getByRole("button", { name: "Add to My Calendar" })).toBeVisible();
  await shot(patient, "link-patient-confirmed");
  await p.close();

  // George: a second link, and this time Meredith declines.
  const georgeLink = await quickLink(m.page, PATIENTS.george.name, "Cleaning");
  await patientRequests(browser, georgeLink);
  await m.page.goto("/");
  await m.page.getByRole("button", { name: /^Inbox: \d+$/ }).click();
  const list = m.page.getByRole("dialog", { name: "Inbox" });
  await list.getByRole("tab", { name: "Bookings" }).click();
  await list.getByRole("button", { name: /^New booking request, Waiting/ }).click();
  // Delete on a waiting request asks first.
  await list.getByRole("button", { name: "More" }).click();
  await list.getByRole("menuitem", { name: "Delete", exact: true }).click();
  const confirm = list.getByRole("group", { name: "Decline it?" });
  await expect(confirm).toBeVisible();
  await shot(m.page, "inbox-decline-confirm", confirm.getByRole("button", { name: "Decline" }));
  await confirm.getByRole("button", { name: "Decline" }).click();
  await expect(list.getByRole("status")).toContainText("Declined.");
  await shot(m.page, "link-declined");
  await list.getByRole("button", { name: "Done" }).click();
  await expect(list.getByText("Nothing new")).toBeVisible();

  // The archive: the box icon next to the tabs.
  await list.getByRole("button", { name: "Show Archive" }).click();
  await expect(list.getByRole("button", { name: /^New booking request, Approved/ })).toBeVisible();
  await shot(m.page, "inbox-archive", list.getByRole("button", { name: "Back to Inbox" }));
  await list.getByRole("button", { name: "Close" }).click();

  await savePhone(m.context, MEREDITH);
});

/** Sends a booking link from a patient's page with the usual dates (no pictures); returns the link. */
async function quickLink(page: Page, patientName: string, procedure: string): Promise<string> {
  await page.goto("/");
  await tab(page, "My Patients");
  await page.getByRole("link", { name: new RegExp(patientName) }).first().click();
  await page.getByRole("button", { name: "Send Booking Link" }).click();
  const dialog = page.getByRole("dialog", { name: "Send Booking Link" });
  await dialog.getByLabel("Procedure").fill(procedure);
  await dialog.getByLabel("From", { exact: true }).fill(nextWeekDay(0).toFormat("yyyy-MM-dd"));
  await dialog.getByLabel("To", { exact: true }).fill(nextWeekDay(4).toFormat("yyyy-MM-dd"));
  await expect(dialog.getByRole("group", { name: /./ }).getByRole("checkbox").first()).toBeVisible();
  await dialog.getByRole("button", { name: "Create Link" }).click();
  const ready = page.getByRole("dialog", { name: "Link Ready" });
  const text = new URL((await ready.getByRole("link", { name: "Send on WhatsApp" }).getAttribute("href"))!).searchParams.get("text")!;
  await ready.getByRole("button", { name: "Close" }).click();
  return text.match(/https?:\/\/\S+/)![0];
}

/** The patient opens the link and requests the first time offered. */
async function patientRequests(browser: Browser, link: string) {
  const p = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": VISITOR_IP } });
  const patient = await p.newPage();
  await patient.goto(link);
  const day = patient.locator("section[aria-labelledby='booking-days'] button").first();
  if (await day.isVisible().catch(() => false)) await day.click();
  await patient.getByRole("button", { name: /^\d\d:\d\d–\d\d:\d\d$/ }).first().click();
  await patient.getByRole("button", { name: "Request" }).click();
  await expect(patient.getByText("Waiting", { exact: true })).toBeVisible();
  await p.close();
}
