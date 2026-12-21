/**
 * Shared-slot notices (M2-D), from three real browsers: Alice and her partners Bob and Carol.
 * Alice opens a slot visible only to Bob → Bob's inbox counts it, the Schedule section says
 * "Alice opened …"; Open the Same opens it for Bob too (and Alice hears about that). Alice removes it →
 * Bob sees "Alice removed …" → Remove Mine Too removes his. Carol, who can't see the slot, and a slot
 * only Alice sees notify nobody. Answered notices stay in the Inbox (read) with their outcome word (M2-H).
 */
import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { DateTime } from "luxon";
import { appConfig } from "../src/config/app.config";
import { formatDay } from "../src/lib/calendar/time";

process.loadEnvFile(".env.local");

const PASSWORD = "Aa1" + "x".repeat(appConfig.auth.passwordMinLength);
const { timeZone, openAt } = appConfig.calendar;
const { gridMin } = appConfig.appointment;
const locale = appConfig.i18n.formatLocale[appConfig.i18n.defaultLocale];
const HOUR = Math.max(1, Math.round(60 / gridMin));

function rand() {
  return Math.floor(Math.random() * 250) + 1;
}
test.use({ extraHTTPHeaders: { "x-forwarded-for": `10.${rand()}.${rand()}.${rand()}` } });

/** Tomorrow (never in the past, so it notifies), `steps` grid steps after the calendar's opening time. */
function at(steps: number) {
  const [h, m] = openAt.split(":").map(Number);
  const dt = DateTime.now().setZone(timeZone).startOf("day").plus({ days: 1, hours: h, minutes: m + steps * gridMin });
  return { date: dt.toFormat("yyyy-MM-dd"), time: dt.toFormat("HH:mm"), iso: dt.toISO()! };
}

const db = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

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
  return { page, email, context, id: await userId(email) };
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

/** Calendar → Open Slots → New open slot (tomorrow), Visible To from the list (`to` ticked; none = only me). */
async function addSlot(page: Page, from: number, to: number, visibleTo: string[]) {
  await page.goto("/calendar");
  await page.getByRole("button", { name: "Open Slots", exact: true }).click();
  await page.getByRole("button", { name: "New open slot" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Date").fill(at(from).date);
  await dialog.getByLabel("From", { exact: true }).fill(at(from).time);
  await dialog.getByLabel("To", { exact: true }).fill(at(to).time);
  await dialog.getByLabel("From List").check();
  for (const name of visibleTo) await dialog.getByLabel(`${name} Tester`).check();
  await dialog.getByRole("button", { name: "Add open slot" }).click();
  await expect(page.locator("p[role=status]")).toHaveText("Open slot added.");
}

/** Opens the Inbox from Home (fresh count) after checking the icon's label; Schedule is its tab. */
async function openInbox(page: Page, count: number) {
  await page.goto("/");
  await page.getByRole("button", { name: count === 0 ? "Inbox" : `Inbox: ${count}`, exact: true }).click();
  const inbox = page.getByRole("dialog", { name: "Inbox" });
  await expect(inbox.getByRole("tab", { name: "Schedule" })).toHaveAttribute("aria-selected", "true");
  return inbox;
}

/** The Schedule tab's unread rows (one per notice not opened yet). */
const unread = (inbox: Locator) => inbox.getByRole("button", { name: /, unread$/ });

/** Bob's open slots overlapping [from, to) (admin check). */
async function openFor(user: string, from: number, to: number) {
  const { data, error } = await db()
    .from("availability")
    .select("during")
    .eq("user_id", user)
    .overlaps("during", `[${at(from).iso},${at(to).iso})`);
  if (error) throw error;
  return data.length;
}

test("shared-slot notices: opened → Open the Same; removed → Remove Mine Too; others hear nothing", async ({ browser }) => {
  const alice = await signUp(browser, "Alice");
  const bob = await signUp(browser, "Bob");
  const carol = await signUp(browser, "Carol");
  await pair(alice.id, bob.id);
  await pair(alice.id, carol.id);

  // Alice opens a slot visible only to Bob, and one only she sees.
  const [from, to] = [1 * HOUR, 3 * HOUR];
  await addSlot(alice.page, from, to, ["Bob"]);
  await addSlot(alice.page, 5 * HOUR, 6 * HOUR, []);
  const day = formatDay(at(from).iso, new Date().toISOString(), timeZone, locale);
  const hours = `${at(from).time}–${at(to).time}`;

  // Carol can't see either slot: nothing new for her.
  const c = await openInbox(carol.page, 0);
  await expect(c.getByText("Nothing new")).toBeVisible();

  // Bob: one notice (the slot only Alice sees made none). Opening it marks it read.
  const b = await openInbox(bob.page, 1);
  await expect(unread(b)).toHaveCount(1);
  await unread(b).getByText("Alice opened shared slots").click();
  await expect(b).toContainText(`Alice opened ${day}, ${hours}.`);
  await expect(bob.page.getByRole("button", { name: "Inbox", exact: true })).toBeVisible(); // count cleared
  await b.getByRole("button", { name: "Open the Same" }).click();
  await expect(b.locator("p[role=status]")).toHaveText("Opened 1 slot.");
  expect(await openFor(bob.id, from, to)).toBe(1);
  // It stays in the inbox, read, with its outcome.
  await b.getByRole("button", { name: "Back to Inbox" }).click();
  await expect(b.getByRole("button", { name: /^Alice opened shared slots, Opened the Same/ })).toHaveCount(1);
  await expect(unread(b)).toHaveCount(0);
  await b.getByRole("button", { name: "Close" }).click();

  // Alice hears that Bob approved her slot (not "opened"); she says OK.
  const a = await openInbox(alice.page, 1);
  await unread(a).getByText("Bob approved your open slots").click();
  await expect(a).toContainText(`Bob approved your open slots: ${day}, ${hours}.`);
  await a.getByRole("button", { name: "OK", exact: true }).click();
  await expect(a.locator("p[role=status]")).toHaveText("Done.");
  await a.getByRole("button", { name: "Close" }).click();

  // Alice removes her slot (tomorrow, on the open-slots screen).
  await alice.page.goto("/calendar");
  await alice.page.getByRole("button", { name: "Day", exact: true }).click();
  await alice.page.getByRole("button", { name: "Next", exact: true }).click();
  await alice.page.getByRole("button", { name: "Open Slots", exact: true }).click();
  await alice.page.locator(".sd-free-block", { hasText: "Visible to: Bob" }).click();
  await expect(alice.page.getByRole("dialog", { name: /my open slot/i })).toBeVisible();
  await alice.page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(alice.page.locator("p[role=status]")).toContainText(/removed/i);

  // Bob: "Alice removed …" → Remove Mine Too: his matching slot goes.
  const b2 = await openInbox(bob.page, 1);
  await expect(unread(b2)).toHaveCount(1);
  await unread(b2).getByText("Alice removed shared slots").click();
  await expect(b2).toContainText(`Alice removed ${day}, ${hours}.`);
  await b2.getByRole("button", { name: "Remove Mine Too" }).click();
  await expect(b2.locator("p[role=status]")).toHaveText("Removed.");
  expect(await openFor(bob.id, from, to)).toBe(0);

  // Carol still heard nothing.
  await openInbox(carol.page, 0);

  for (const p of [alice, bob, carol]) await p.context.close();
});
