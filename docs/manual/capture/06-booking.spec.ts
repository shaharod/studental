/**
 * Chapter 9: the booking link. Meredith sends Izzie a link from Izzie's page; Izzie (no account)
 * picks a time; the request shows in Meredith's inbox; Meredith approves; Izzie's page says Confirmed.
 * Then George gets a link too and Meredith declines his request; both show under Past Requests.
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

  // Meredith: the inbox shows 1.
  await m.page.goto("/");
  await expect(m.page.getByRole("button", { name: "Booking requests: 1" })).toBeVisible();
  await shot(m.page, "link-inbox-badge", m.page.getByRole("button", { name: "Booking requests: 1" }));
  await m.page.getByRole("button", { name: "Booking requests: 1" }).click();
  const inbox = m.page.getByRole("dialog", { name: "Booking Requests" });
  await shot(m.page, "link-inbox");
  await inbox.getByRole("button", { name: /Check-up/ }).click();
  const request = m.page.getByRole("dialog", { name: "Booking Request · Check-up" });
  await expect(request.getByRole("button", { name: "Approve" })).toBeVisible();
  await shot(m.page, "link-request", request.getByRole("button", { name: "Approve" }));
  await request.getByRole("button", { name: "Approve" }).click();
  await expect(request.getByRole("status")).toContainText("Approved.");
  await shot(m.page, "link-approved", request.getByRole("link", { name: "Send on WhatsApp" }));
  await request.getByRole("button", { name: "Done" }).click();

  // Izzie's page now says Confirmed.
  await patient.reload();
  await expect(patient.getByRole("button", { name: "Add to My Calendar" })).toBeVisible();
  await shot(patient, "link-patient-confirmed");
  await p.close();

  // George: a second link, and this time Meredith declines.
  const georgeLink = await quickLink(m.page, PATIENTS.george.name, "Cleaning");
  await patientRequests(browser, georgeLink);
  await m.page.goto("/");
  await m.page.getByRole("button", { name: "Booking requests: 1" }).click();
  await m.page.getByRole("dialog", { name: "Booking Requests" }).getByRole("button", { name: /Cleaning/ }).click();
  const georgeRequest = m.page.getByRole("dialog", { name: "Booking Request · Cleaning" });
  await georgeRequest.getByRole("button", { name: "Decline" }).click();
  await expect(georgeRequest.getByRole("status")).toContainText("Declined.");
  await shot(m.page, "link-declined");
  await georgeRequest.getByRole("button", { name: "Done" }).click();

  // Past Requests: the archive icon in the inbox.
  const list = m.page.getByRole("dialog", { name: "Booking Requests" });
  const archive = list.getByRole("button", { name: "Past requests" });
  await shot(m.page, "link-past-closed", archive);
  await archive.click();
  await expect(list.getByText("Declined", { exact: true })).toBeVisible();
  await expect(list.getByText("Approved", { exact: true })).toBeVisible();
  await shot(m.page, "link-past", list.locator("#past-requests"));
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
