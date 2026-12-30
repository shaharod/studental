/**
 * The Inbox page (M2-H redesign, /inbox), Gmail-like: Schedule | Bookings | Archive, unread = bold,
 * the red count on the header icon = unread messages in the inbox, both boxes together.
 *
 * Alice opens a slot visible to Bob → Bob's count 1, the Schedule row bold; opening it makes it regular
 * and the count 0 at once; the row's ⋯ → Mark as Unread makes it bold again (count 1); ⋯ → Archive
 * takes it to the Archive (labelled "General"). A booking request for Bob → Bookings count 1; ⋯ →
 * Delete on it asks "Decline it?" → Decline → the request is declined (its link open again) and the
 * message gone. A message older than inbox.keepDays is in the Archive by itself (aged with SQL).
 *
 * A change notice offers only Open the Same (no OK, no Not Now: opening it means it was read).
 * Phone (390 px): list → message → Back to Inbox → list; the browser's Back too. An old notification
 * address (/?inbox=bookings) lands on /inbox?view=bookings.
 *
 * Bookings outcomes (was booking-past.spec, M2-F2): three requests, one left to expire. The expired one
 * shows "Expired"; Approve / Decline keep their messages in the inbox, read, with the outcome word; a
 * decided message opens the patient's page; Archive takes it to the Archive.
 */
import { expect, test, type Browser, type Page } from "@playwright/test";
import { randomBytes } from "node:crypto";
import { DateTime } from "luxon";
import { appConfig } from "../src/config/app.config";
import { APP_ROUTES, INBOX_QUERY } from "../src/lib/app-routes";
import { db, rand, visitorIp } from "./booking-link-setup";
import { openSlotsScreen } from "./booking";
import {
  expectCurrentView,
  expectUnread,
  inboxBack,
  inboxLink,
  inboxPage,
  isBold,
  messageMenu,
  openInbox,
  PHONE,
  WIDE,
  row,
  rowButton,
  rowMenu,
  rowSwipe,
  showView,
  viewSwitch,
} from "./inbox";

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

async function signUp(browser: Browser, name: string, viewport?: { width: number; height: number }) {
  const context = await browser.newContext(viewport ? { viewport, ...(viewport === WIDE ? { isMobile: false, hasTouch: false } : {}) } : {});
  const page = await context.newPage();
  const email = `${name.toLowerCase()}-${Date.now()}-${rand()}@test.local`;
  await page.goto("/signup");
  await page.getByLabel("First name").fill(name);
  await page.getByLabel("Last name").fill("Tester");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("checkbox", { name: /I accept the Privacy Policy/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: /^Good \w+$/ })).toBeVisible();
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
  await openSlotsScreen(page);
  await page.getByRole("button", { name: "New open slot" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Date").fill(at(from).date);
  await dialog.getByLabel("From", { exact: true }).fill(at(from).time);
  await dialog.getByLabel("To", { exact: true }).fill(at(to).time);
  await dialog.getByRole("button", { name: /^Visible To/ }).click();
  await dialog.getByRole("option", { name: "Choose Partners…" }).click();
  await dialog.getByRole("checkbox", { name: `${visibleTo} Tester` }).check();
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

test("inbox: unread bold + count, row menu: Mark as Unread, Archive, Delete → Decline; auto-archive", async ({ browser }) => {
  const alice = await signUp(browser, "Alice");
  const bob = await signUp(browser, "Bob", WIDE); // wide: list and open message side by side
  await pair(alice.id, bob.id);

  // Alice opens a slot Bob can see: Bob has one unread Schedule message.
  await addSlot(alice.page, 1, 3, "Bob");
  const line = "Alice opened shared slots";
  let inbox = await openInbox(bob.page, 1);
  await expectCurrentView(bob.page, "General"); // only General has unread
  await expect(viewSwitch(bob.page, "General")).toContainText("1");
  await expect(inbox.getByText("No message selected")).toBeVisible();
  const notice = row(inbox, line);
  await expect(notice).toHaveCount(1);
  await expect.poll(() => isBold(notice, line)).toBe(true);

  // Open it: marked read, the count clears at once (no page load); the address names it.
  await rowButton(inbox, line).click();
  await expect(bob.page).toHaveURL(new RegExp(`[?&]${INBOX_QUERY.open}=schedule\\.`));
  await expect(inbox.getByRole("heading", { name: "Alice Opened Shared Slots" })).toBeVisible();
  await expectUnread(bob.page, 0);
  await expect.poll(() => isBold(notice, line)).toBe(false);

  // The row's ⋯ → Mark as Unread (without opening anything): bold again, count 1.
  await rowMenu(notice, "Mark as Unread");
  await expect.poll(() => isBold(notice, line)).toBe(true);
  await expectUnread(bob.page, 1);
  // Mark as Unread is only for read rows.
  await notice.getByRole("button", { name: "More", exact: true }).click();
  await expect(bob.page.getByRole("menuitem", { name: "Mark as Unread", exact: true })).toHaveCount(0);
  await bob.page.keyboard.press("Escape");

  // The row's ⋯ → Archive: gone from General, in the Archive with its "General" label.
  await rowMenu(notice, "Archive");
  await expect(row(inbox, line)).toHaveCount(0);
  await expect(inbox.getByText("Nothing new")).toBeVisible();
  await showView(bob.page, "Archive");
  await expect(bob.page).toHaveURL(new RegExp(`[?&]${INBOX_QUERY.view}=archive`));
  await expect(inbox.getByText(`Saved for ${appConfig.inbox.archiveKeepDays} days`)).toBeVisible();
  await expect(row(inbox, line)).toHaveCount(1);
  await expect(row(inbox, line)).toContainText("General");
  // No Archive in the Archive's own menu.
  await row(inbox, line).getByRole("button", { name: "More", exact: true }).click();
  await expect(bob.page.getByRole("menuitem", { name: "Archive", exact: true })).toHaveCount(0);
  await bob.page.keyboard.press("Escape");
  await showView(bob.page, "General");
  await expectUnread(bob.page, 0);

  // A booking request: only Bookings has unread, so the page opens there.
  const { linkId } = await bookingRequest(bob.id, "Filling");
  inbox = await openInbox(bob.page, 1);
  await expectCurrentView(bob.page, "Bookings");
  await expect(viewSwitch(bob.page, "Bookings")).toContainText("1");
  const request = row(inbox, "New booking request");
  await expect(request).toHaveCount(1);
  await expect(request).toContainText("Waiting");
  // A waiting request can't be archived; Delete asks to decline it first.
  await request.getByRole("button", { name: "More", exact: true }).click();
  await expect(bob.page.getByRole("menuitem", { name: "Archive", exact: true })).toHaveCount(0);
  await bob.page.getByRole("menuitem", { name: "Delete", exact: true }).click();
  await expect(bob.page.getByText("Decline it?")).toBeVisible();
  await bob.page.getByRole("button", { name: "Decline", exact: true }).click();
  // The normal Decline path: its WhatsApp reply step ends with Done.
  const done = bob.page.getByRole("button", { name: "Done" });
  await expect(done).toBeVisible();
  await done.click();
  await expect(row(inbox, "New booking request")).toHaveCount(0);
  await expectUnread(bob.page, 0);
  // Home: the sidebar's Inbox shows no count.
  await bob.page.getByRole("link", { name: "Home", exact: true }).click();
  await expect(bob.page).toHaveURL(/\/$/);
  await expect(inboxLink(bob.page, 0)).toBeVisible();
  const { data: link } = await db().from("booking_links").select("status").eq("id", linkId).single();
  expect(link!.status).toBe("open"); // the patient can pick another time from the same link
  const { count: requested } = await db()
    .from("appointments")
    .select("id", { count: "exact", head: true })
    .eq("booking_link_id", linkId)
    .eq("status", "requested");
  expect(requested).toBe(0);

  // Older than inbox.keepDays: in the Archive by itself, and not counted.
  await addSlot(alice.page, 5, 6, "Bob");
  await expect(async () => {
    await bob.page.goto("/");
    await expect(inboxLink(bob.page, 1)).toBeVisible({ timeout: 1000 });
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
  await showView(bob.page, "Archive");
  await expect(row(inbox, line)).toHaveCount(2);

  for (const p of [alice, bob]) await p.context.close();
});

test("change notice: only Open the Same (no OK, no Not Now); opening reads it, Open the Same stays", async ({ browser }) => {
  const alice = await signUp(browser, "Alice");
  const bob = await signUp(browser, "Bob", WIDE);
  await pair(alice.id, bob.id);
  await addSlot(alice.page, 1, 3, "Bob");
  const line = "Alice opened shared slots";

  let inbox = await openInbox(bob.page, 1);
  await rowButton(inbox, line).click();
  await expect(inbox.getByRole("button", { name: "Open the Same" })).toBeVisible();
  await expect(inbox.getByRole("button", { name: "OK", exact: true })).toHaveCount(0);
  await expect(inbox.getByRole("button", { name: "Not Now" })).toHaveCount(0);
  // Opening it means it was read: the count clears, the row is regular; Home's icon too.
  await expectUnread(bob.page, 0);
  await expect.poll(() => isBold(row(inbox, line), line)).toBe(false);
  await bob.page.getByRole("link", { name: "Home", exact: true }).click();
  await expect(inboxLink(bob.page, 0)).toBeVisible();
  // Later (a fresh load): read, and Open the Same is still offered while possible.
  inbox = await openInbox(bob.page, 0);
  await rowButton(inbox, line).click();
  await expect(inbox.getByRole("button", { name: "Open the Same" })).toBeVisible();

  for (const p of [alice, bob]) await p.context.close();
});

test("phone: list → message → Back to Inbox → list; browser Back too; the message's icons; swipe", async ({ browser }) => {
  const alice = await signUp(browser, "Alice");
  const bob = await signUp(browser, "Bob", PHONE);
  await pair(alice.id, bob.id);
  await addSlot(alice.page, 1, 3, "Bob");
  const line = "Alice opened shared slots";

  const inbox = await openInbox(bob.page, 1);
  await expect(bob.page.getByRole("main").getByRole("tab", { name: /^General/ })).toBeVisible();
  await expect(bob.page.getByRole("main").getByRole("button", { name: "Archive", exact: true }).first()).toBeVisible();
  await rowButton(inbox, line).click();
  // One part at a time: the message, not the list.
  await expect(inbox.getByRole("heading", { name: "Alice Opened Shared Slots" })).toBeVisible();
  await expect(row(inbox, line)).toBeHidden();
  await inbox.getByRole("button", { name: "Back to Inbox" }).click();
  await expect(row(inbox, line)).toBeVisible();
  await expect(bob.page).not.toHaveURL(new RegExp(`[?&]${INBOX_QUERY.open}=`));

  // The browser's Back goes from the message to the list.
  await rowButton(inbox, line).click();
  await expect(bob.page).toHaveURL(new RegExp(`[?&]${INBOX_QUERY.open}=`));
  await bob.page.goBack();
  await expect(row(inbox, line)).toBeVisible();

  // The open message's own Archive icon: back to the list, the row gone.
  await rowButton(inbox, line).click();
  await messageMenu(inbox, "Archive");
  await expect(row(inbox, line)).toHaveCount(0);
  await expect(inbox.getByText("Nothing new")).toBeVisible();
  await showView(bob.page, "Archive");
  await expect(row(inbox, line)).toHaveCount(1);

  // Swiping the row (the Archive has only Delete there): gone, without opening it.
  await expect(row(inbox, line).getByRole("button", { name: "Archive", exact: true })).toHaveCount(0);
  await rowSwipe(row(inbox, line), "Delete");
  await expect(inbox.getByText("Nothing in the Archive")).toBeVisible();

  for (const p of [alice, bob]) await p.context.close();
});

test("an old notification address (/?inbox=bookings) lands on /inbox?view=bookings", async ({ browser }) => {
  const bob = await signUp(browser, "Bob");
  await bob.page.goto("/?inbox=bookings");
  await expect(bob.page).toHaveURL(new RegExp(`${APP_ROUTES.inbox}\\?${INBOX_QUERY.view}=bookings$`));
  await expectCurrentView(bob.page, "Bookings");
  // Any other value (the oldest notifications: "1"), on any page: the Inbox page, which picks its view.
  await bob.page.goto("/calendar?inbox=1");
  await expect(bob.page).toHaveURL(new RegExp(`${APP_ROUTES.inbox}(\\?${INBOX_QUERY.view}=\\w+)?$`));
  await bob.context.close();
});

test("its own screen: opened from the Calendar, no header, the sidebar stays; on a phone ‹ Back lands on the Calendar", async ({ browser }) => {
  const bob = await signUp(browser, "Bob", WIDE);
  await bob.page.goto(APP_ROUTES.calendar);
  await inboxLink(bob.page, 0).click();
  await expect(bob.page).toHaveURL(new RegExp(`${APP_ROUTES.inbox}\\?`));
  await expect(inboxPage(bob.page).getByRole("heading", { name: "Inbox", level: 1 })).toBeVisible();
  // Like Account Settings: no top row (no banner). On a computer the app's sidebar stays (design pass):
  // its Inbox row is marked as the current page.
  await expect(bob.page.getByRole("banner")).toHaveCount(0);
  await expect(bob.page.getByRole("link", { name: /^Inbox/ })).toHaveAttribute("aria-current", "page");
  for (const name of ["Home", "Calendar", "Patients"]) await expect(bob.page.getByRole("link", { name, exact: true })).toHaveCount(1);
  // Phones have no sidebar: a round back button to the page it was opened from.
  await expect(inboxBack(bob.page)).toBeHidden();
  await bob.page.setViewportSize(PHONE);
  await inboxBack(bob.page).click();
  await expect(bob.page).toHaveURL(new RegExp(`${APP_ROUTES.calendar}$`));
  await expect(inboxLink(bob.page, 0)).toBeVisible();
  await bob.context.close();
});

test("bookings outcomes: expired, approved / declined stay in the inbox, Open Patient Page, Archive", async ({ browser }) => {
  const bob = await signUp(browser, "Bob", WIDE); // wide: open one request after another from the list
  const filling = await bookingRequest(bob.id, "Filling", 7);
  await bookingRequest(bob.id, "Crown", 11);
  const scaling = await bookingRequest(bob.id, "Scaling", 15);
  await letExpire(scaling.linkId);

  // Three unread messages: two waiting, one expired (marked, but still a new message).
  const inbox = await openInbox(bob.page, 3);
  const rows = rowButton(inbox, /^New booking request/);
  await expect(rows).toHaveCount(3);
  await expect(rowButton(inbox, /^New booking request, Expired/)).toHaveCount(1);
  await expect(rowButton(inbox, /^New booking request, Waiting/)).toHaveCount(2);

  // Opening the expired one reads it (no Approve / Decline; its outcome + Open Patient Page).
  await rowButton(inbox, /^New booking request, Expired/).click();
  await expect(inbox.getByRole("button", { name: "Approve" })).toHaveCount(0);
  await expect(inbox.getByRole("link", { name: "Open Patient Page" })).toBeVisible();
  await expectUnread(bob.page, 2);

  /** The open message's procedure. */
  const procedure = inbox.getByRole("region", { name: "Message", exact: true }).locator("dt", { hasText: "Procedure" }).locator("xpath=following-sibling::dd[1]");

  /** Opens the waiting request for `title` (rows don't say which: open each, check its procedure). */
  async function openRequest(title: string) {
    const waiting = rowButton(inbox, /^New booking request, Waiting/);
    for (let i = 0; i < (await waiting.count()); i++) {
      const before = (await procedure.count()) ? await procedure.textContent() : null;
      await waiting.nth(i).click();
      // The address changes before the message shows: wait for this one's procedure.
      await expect.poll(async () => ((await procedure.count()) ? await procedure.textContent() : null)).not.toBe(before);
      if ((await procedure.textContent()) === title) return;
    }
    throw new Error(`no waiting request for ${title}`);
  }

  for (const [title, choice] of [
    ["Filling", "Approve"],
    ["Crown", "Decline"],
  ] as const) {
    await openRequest(title);
    await inbox.getByRole("button", { name: choice, exact: true }).click();
    await expect(inbox.getByRole("status")).toContainText(choice === "Approve" ? "Approved" : "Declined");
    await inbox.getByRole("button", { name: "Done" }).click();
    await expect(inbox.getByText("No message selected")).toBeVisible();
  }
  // Answering doesn't archive: both stay in the inbox, read, with their outcome; nothing unread is left.
  await expect(rowButton(inbox, /^New booking request, Approved/)).toHaveCount(1);
  await expect(rowButton(inbox, /^New booking request, Declined/)).toHaveCount(1);
  await expect(rows).toHaveCount(3);
  await expectUnread(bob.page, 0);

  // Archive the declined one from its row: it moves to the Archive, labelled "Bookings".
  await rowMenu(row(inbox, /^New booking request, Declined/), "Archive");
  await expect(rows).toHaveCount(2);
  await showView(bob.page, "Archive");
  const archived = row(inbox, /^New booking request, Declined/);
  await expect(archived).toHaveCount(1);
  await expect(archived).toContainText("Bookings");
  await showView(bob.page, "Bookings");

  // A decided message opens the patient's page.
  await rowButton(inbox, /^New booking request, Approved/).click();
  await inbox.getByRole("link", { name: "Open Patient Page" }).click();
  await expect(bob.page).toHaveURL(new RegExp(`/patients/${filling.code}$`));
  await expect(inboxPage(bob.page).getByText("No message selected")).toHaveCount(0);

  await bob.context.close();
});
