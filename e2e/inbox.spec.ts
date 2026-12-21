/**
 * The Inbox (M2-H), Gmail-like: two tabs (Schedule | Bookings), unread = bold, the red count = unread
 * messages in the inbox, both tabs together.
 *
 * Alice opens a slot visible to Bob → Bob's count 1, the Schedule row bold; opening it makes it regular
 * and the count 0; Mark as Unread makes it bold again (count 1); Archive takes it to the archive view.
 * A booking request for Bob → Bookings count 1; Delete on it asks "Decline it?" → Decline → the request
 * is declined (its link open again) and the message gone. A message older than inbox.keepDays is in
 * the archive by itself (aged with SQL).
 *
 * Bookings outcomes (was booking-past.spec, M2-F2): three requests, one left to expire. The expired one
 * shows "Expired" and isn't counted; Approve / Decline keep their messages in the inbox, read, with the
 * outcome word; a decided message opens the patient's page; Archive takes it to the Bookings archive.
 */
import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { randomBytes } from "node:crypto";
import { DateTime } from "luxon";
import { appConfig } from "../src/config/app.config";
import { db, rand, visitorIp } from "./booking-link-setup";

const PASSWORD = "Aa1" + "x".repeat(appConfig.auth.passwordMinLength);
const { timeZone, openAt } = appConfig.calendar;
const { defaultDurationMin } = appConfig.appointment;
const { keepDays } = appConfig.inbox;
/** Far enough ahead that a booking window is past the shortest notice. */
const DAYS_AHEAD = Math.ceil(appConfig.booking.minNoticeHours / 24) + 1;

test.use({ extraHTTPHeaders: { "x-forwarded-for": visitorIp() } });

/** Tomorrow, `hours` after the calendar's opening time. */
function at(hours: number) {
  const [h, m] = openAt.split(":").map(Number);
  const dt = DateTime.now().setZone(timeZone).startOf("day").plus({ days: 1, hours: h + hours, minutes: m });
  return { date: dt.toFormat("yyyy-MM-dd"), time: dt.toFormat("HH:mm") };
}

async function signUp(browser: Browser, name: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const email = `${name.toLowerCase()}-${Date.now()}-${rand()}@test.local`;
  await page.goto("/signup");
  await page.getByLabel("First name").fill(name);
  await page.getByLabel("Last name").fill("Tester");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: new RegExp(`^Good \\w+, ${name}!$`) })).toBeVisible();
  return { page, context, id: await userId(email) };
}

async function userId(email: string): Promise<string> {
  const admin = db();
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const u = data.users.find((x) => x.email === email);
    if (u) return u.id;
    if (data.users.length < 1000) throw new Error(`no user ${email}`);
  }
}

/** Test setup only: make two people partners. */
async function pair(a: string, b: string) {
  const [x, y] = [a, b].sort();
  const { error } = await db().from("partner_links").insert({ user_a: x, user_b: y });
  expect(error).toBeNull();
}

/** Calendar → Open Slots → New open slot (tomorrow), visible to `to`. */
async function addSlot(page: Page, from: number, to: number, visibleTo: string) {
  await page.goto("/calendar");
  await page.getByRole("button", { name: "Open Slots", exact: true }).click();
  await page.getByRole("button", { name: "New open slot" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Date").fill(at(from).date);
  await dialog.getByLabel("From", { exact: true }).fill(at(from).time);
  await dialog.getByLabel("To", { exact: true }).fill(at(to).time);
  await dialog.getByLabel("From List").check();
  await dialog.getByLabel(`${visibleTo} Tester`).check();
  await dialog.getByRole("button", { name: "Add open slot" }).click();
  await expect(page.locator("p[role=status]")).toHaveText("Open slot added.");
}

/** A patient of `owner` requests a time through a booking link (the public page's database function). */
async function bookingRequest(owner: string, title: string, hour = 10): Promise<{ linkId: string; code: string }> {
  const admin = db();
  const { data: ws } = await admin.from("workspaces").select("id").eq("owner_user_id", owner).single();
  const start = DateTime.now().setZone(timeZone).plus({ days: DAYS_AHEAD }).set({ hour, minute: 0, second: 0, millisecond: 0 });
  const end = start.plus({ minutes: defaultDurationMin });
  const { error: ae } = await admin
    .from("availability")
    .insert({ workspace_id: ws!.id, user_id: owner, during: `[${start.minus({ hours: 1 }).toISO()},${end.plus({ hours: 1 }).toISO()})` });
  if (ae) throw ae;
  const code = `${appConfig.patients.codePrefix}INBOX${Date.now()}${rand()}`;
  const { data: patient, error: pe } = await admin
    .from("patients")
    .insert({ workspace_id: ws!.id, owner_user_id: owner, code })
    .select("id")
    .single();
  if (pe) throw pe;
  const token = randomBytes(appConfig.booking.tokenBytes).toString("base64url");
  const { data: link, error: le } = await admin
    .from("booking_links")
    .insert({
      workspace_id: ws!.id,
      owner_user_id: owner,
      patient_id: patient!.id,
      title,
      duration_min: defaultDurationMin,
      date_from: start.toISODate(),
      date_to: start.toISODate(),
      token,
    })
    .select("id")
    .single();
  if (le) throw le;
  const { error: we } = await admin.from("booking_link_windows").insert({ link_id: link!.id, during: `[${start.toISO()},${end.toISO()})` });
  if (we) throw we;
  const r = await admin.rpc("public_request_booking", { p_token: token, p_start: start.toISO() });
  expect(r.error).toBeNull();
  expect(r.data).toBe("ok");
  return { linkId: link!.id, code };
}

/** Moves a waiting request's time into the past, so the next read makes it Expired (as supabase/tests/150 does). */
async function letExpire(linkId: string) {
  const admin = db();
  const { data: appt, error } = await admin
    .from("appointments")
    .select("id, starts_at, ends_at")
    .eq("booking_link_id", linkId)
    .eq("status", "requested")
    .single();
  if (error) throw error;
  const back = (iso: string) => DateTime.fromISO(iso).minus({ days: DAYS_AHEAD + 5 }).toISO();
  const { error: ue } = await admin.from("appointments").update({ starts_at: back(appt.starts_at), ends_at: back(appt.ends_at) }).eq("id", appt.id);
  if (ue) throw ue;
}

/** The header icon's label says the count (none at 0). */
function inboxButton(page: Page, count: number) {
  return page.getByRole("button", { name: count === 0 ? "Inbox" : `Inbox: ${count}`, exact: true });
}

/** Home (fresh count) → check the icon → open the Inbox. */
async function openInbox(page: Page, count: number) {
  await page.goto("/");
  await inboxButton(page, count).click();
  const inbox = page.getByRole("dialog", { name: "Inbox" });
  await expect(inbox).toBeVisible();
  return inbox;
}

/** A list row: a button whose name starts with the one-line text. */
function row(inbox: Locator, line: string) {
  return inbox.getByRole("button", { name: new RegExp(`^${line}`) });
}

/** On an opened message: the "⋯" (More) menu, then one of its items. */
async function more(inbox: Locator, item: "Archive" | "Mark as Unread" | "Delete") {
  await inbox.getByRole("button", { name: "More" }).click();
  await inbox.getByRole("menuitem", { name: item, exact: true }).click();
}

async function isBold(r: Locator, line: string): Promise<boolean> {
  const weight = await r.getByText(line, { exact: true }).evaluate((el) => getComputedStyle(el).fontWeight);
  return Number(weight) >= 600;
}

test("inbox: unread bold + count, Mark as Unread, Archive, Delete → Decline, auto-archive", async ({ browser }) => {
  const alice = await signUp(browser, "Alice");
  const bob = await signUp(browser, "Bob");
  await pair(alice.id, bob.id);

  // Alice opens a slot Bob can see: Bob has one unread Schedule message.
  await addSlot(alice.page, 1, 3, "Bob");
  const line = "Alice opened shared slots";
  let inbox = await openInbox(bob.page, 1);
  const schedule = inbox.getByRole("tab", { name: /^Schedule/ });
  await expect(schedule).toHaveAttribute("aria-selected", "true"); // only Schedule has unread
  await expect(schedule).toContainText("1");
  const notice = row(inbox, line);
  await expect(notice).toHaveCount(1);
  await expect.poll(() => isBold(notice, line)).toBe(true);

  // Open it: marked read, the count clears at once (no page load).
  await notice.click();
  await expect(inbox).toContainText("Alice opened");
  await expect(inboxButton(bob.page, 0)).toBeVisible();

  // Mark as Unread: back to the list, bold again, count 1.
  await more(inbox, "Mark as Unread");
  await expect(notice).toBeVisible();
  await expect.poll(() => isBold(notice, line)).toBe(true);
  await expect(inboxButton(bob.page, 1)).toBeVisible();

  // Open + Archive: gone from the list, in the archive view.
  await notice.click();
  await more(inbox, "Archive");
  await expect(row(inbox, line)).toHaveCount(0);
  await expect(inbox.getByText("Nothing new")).toBeVisible();
  await inbox.getByRole("button", { name: "Show Archive" }).click();
  await expect(inbox.getByText(`Archive · saved for ${appConfig.inbox.archiveKeepDays} days`)).toBeVisible();
  await expect(row(inbox, line)).toHaveCount(1);
  await inbox.getByRole("button", { name: "Back to Inbox" }).click();
  await inbox.getByRole("button", { name: "Close" }).click();
  await expect(inboxButton(bob.page, 0)).toBeVisible();

  // A booking request: only Bookings has unread, so the Inbox opens there.
  const { linkId } = await bookingRequest(bob.id, "Filling");
  inbox = await openInbox(bob.page, 1);
  const bookings = inbox.getByRole("tab", { name: /^Bookings/ });
  await expect(bookings).toHaveAttribute("aria-selected", "true");
  const request = row(inbox, "New booking request");
  await expect(request).toHaveCount(1);
  await expect(request).toContainText("Waiting");
  await request.click();
  await expect(inboxButton(bob.page, 0)).toBeVisible();
  // A waiting request can't be archived; Delete asks to decline it first.
  await inbox.getByRole("button", { name: "More" }).click();
  await expect(inbox.getByRole("menuitem", { name: "Archive", exact: true })).toHaveCount(0);
  await inbox.getByRole("menuitem", { name: "Delete", exact: true }).click();
  await expect(bob.page.getByText("Decline it?")).toBeVisible();
  await bob.page.getByRole("button", { name: "Decline", exact: true }).click();
  // The normal Decline path: its WhatsApp reply step ends with Done.
  const done = bob.page.getByRole("button", { name: "Done" });
  await expect(done).toBeVisible();
  await done.click();
  await expect(row(inbox, "New booking request")).toHaveCount(0);
  const { data: link } = await db().from("booking_links").select("status").eq("id", linkId).single();
  expect(link!.status).toBe("open"); // the patient can pick another time from the same link
  const { count: requested } = await db()
    .from("appointments")
    .select("id", { count: "exact", head: true })
    .eq("booking_link_id", linkId)
    .eq("status", "requested");
  expect(requested).toBe(0);
  await inbox.getByRole("button", { name: "Close" }).click();

  // Older than inbox.keepDays: in the archive by itself, and not counted.
  await addSlot(alice.page, 5, 6, "Bob");
  await expect(async () => {
    await bob.page.goto("/");
    await expect(inboxButton(bob.page, 1)).toBeVisible({ timeout: 1000 });
  }).toPass();
  const old = DateTime.now().minus({ days: keepDays + 1 }).toISO();
  const { error } = await db()
    .from("schedule_notices")
    .update({ created_at: old })
    .eq("recipient_id", bob.id)
    .is("archived_at", null);
  expect(error).toBeNull();
  inbox = await openInbox(bob.page, 0);
  await expect(row(inbox, line)).toHaveCount(0);
  await inbox.getByRole("button", { name: "Show Archive" }).click();
  await expect(row(inbox, line)).toHaveCount(2);

  for (const p of [alice, bob]) await p.context.close();
});

test("bookings outcomes: expired, approved / declined stay in the inbox, Open Patient Page, Archive", async ({ browser }) => {
  const bob = await signUp(browser, "Bob");
  const filling = await bookingRequest(bob.id, "Filling", 7);
  await bookingRequest(bob.id, "Crown", 11);
  const scaling = await bookingRequest(bob.id, "Scaling", 15);
  await letExpire(scaling.linkId);

  // Three unread messages: two waiting, one expired (marked, but still a new message).
  const inbox = await openInbox(bob.page, 3);
  const rows = inbox.getByRole("button", { name: /^New booking request/ });
  await expect(rows).toHaveCount(3);
  await expect(inbox.getByRole("button", { name: /^New booking request, Expired/ })).toHaveCount(1);
  await expect(inbox.getByRole("button", { name: /^New booking request, Waiting/ })).toHaveCount(2);

  // Opening the expired one reads it (no Approve / Decline; its outcome + Open Patient Page).
  await inbox.getByRole("button", { name: /^New booking request, Expired/ }).click();
  await expect(inbox.getByRole("button", { name: "Approve" })).toHaveCount(0);
  await expect(inbox.getByRole("link", { name: "Open Patient Page" })).toBeVisible();
  await expect(inboxButton(bob.page, 2)).toBeVisible();
  await inbox.getByRole("button", { name: "Back to Inbox" }).click();

  /** Opens the waiting request for `title` (rows don't say which: open each, check its procedure). */
  async function openRequest(title: string) {
    const waiting = inbox.getByRole("button", { name: /^New booking request, Waiting/ });
    for (let i = 0; i < (await waiting.count()); i++) {
      await waiting.nth(i).click();
      const procedure = inbox.locator("dt", { hasText: "Procedure" }).locator("xpath=following-sibling::dd[1]");
      if ((await procedure.textContent()) === title) return;
      await inbox.getByRole("button", { name: "Back to Inbox" }).click();
    }
    throw new Error(`no waiting request for ${title}`);
  }

  for (const [title, choice] of [
    ["Filling", "Approve"],
    ["Crown", "Decline"],
  ] as const) {
    await openRequest(title);
    await inbox.getByRole("button", { name: choice, exact: true }).click();
    await expect(inbox.getByRole("status")).toContainText(choice === "Approve" ? "Approved." : "Declined.");
    await inbox.getByRole("button", { name: "Done" }).click();
  }
  // Answering doesn't archive: both stay in the inbox, read, with their outcome; nothing unread is left.
  await expect(inbox.getByRole("button", { name: /^New booking request, Approved/ })).toHaveCount(1);
  await expect(inbox.getByRole("button", { name: /^New booking request, Declined/ })).toHaveCount(1);
  await expect(rows).toHaveCount(3);
  await expect(inboxButton(bob.page, 0)).toBeVisible();

  // Archive the declined one by hand: it moves to the Bookings archive.
  await inbox.getByRole("button", { name: /^New booking request, Declined/ }).click();
  await more(inbox, "Archive");
  await expect(rows).toHaveCount(2);
  await inbox.getByRole("button", { name: "Show Archive" }).click();
  await expect(inbox.getByRole("button", { name: /^New booking request, Declined/ })).toHaveCount(1);
  await inbox.getByRole("button", { name: "Back to Inbox" }).click();

  // A decided message opens the patient's page (the Inbox closes).
  await inbox.getByRole("button", { name: /^New booking request, Approved/ }).click();
  await inbox.getByRole("link", { name: "Open Patient Page" }).click();
  await expect(bob.page).toHaveURL(new RegExp(`/patients/${filling.code}$`));
  await expect(inbox).toHaveCount(0);

  await bob.context.close();
});
