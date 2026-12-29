/**
 * Helpers for the Inbox PAGE (M2-H redesign, /inbox): the header icon is a link with the unread count;
 * the Inbox is its own screen (no header, no page links): "‹ Back" to the page it was opened from;
 * wide screens show side bar (Schedule / Bookings / Archive) + list + open message side by side; a
 * phone shows one part at a time (tabs Schedule | Bookings | Archive at the top, "‹" Back to Inbox).
 * Every list row has a "⋯" (More) menu: Archive / Mark as Unread / Delete; the open message has the
 * same menu at its top right.
 */
import { expect, type Locator, type Page } from "@playwright/test";
import { APP_ROUTES } from "../src/lib/app-routes";

/** Phone size (the contract's 390 px, an iPhone 13) and a wide screen (a Mac; three parts side by side). */
export const PHONE = { width: 390, height: 844 };
export const WIDE = { width: 1280, height: 800 };

export type MenuItem = "Archive" | "Mark as Unread" | "Delete";
export type View = "General" | "Bookings" | "Archive";

/** The header's Inbox link; its name says the count ("Inbox" at 0, else "Inbox: N"). */
export function inboxLink(page: Page, count: number): Locator {
  // Phone: the round button in the top row; computer: the sidebar row (only one of them is shown).
  return page.getByRole("link", { name: count === 0 ? "Inbox" : `Inbox: ${count}`, exact: true });
}

/** The Inbox screen's own part (its layout's <main>; the screen has no header: its own "‹ Back" + title). */
export function inboxPage(page: Page): Locator {
  return page.getByRole("main");
}

/** Home (fresh count) → check the icon → tap it → the Inbox page. */
export async function openInbox(page: Page, count: number): Promise<Locator> {
  await page.goto("/");
  await inboxLink(page, count).click();
  await expect(page).toHaveURL(new RegExp(`${APP_ROUTES.inbox}(\\?|$)`));
  return inboxPage(page);
}

/** The side bar entry (wide) or the tab (phone) for a view; the one on screen. */
export function viewSwitch(page: Page, view: View): Locator {
  const name = new RegExp(`^${view}\\b`);
  const main = inboxPage(page);
  return main
    .getByRole("tab", { name })
    .or(main.getByRole("link", { name }))
    .or(main.getByRole("button", { name }))
    .filter({ visible: true })
    .first();
}

/** The view switch is the current one (a tab's aria-selected, or a link's aria-current). */
export async function expectCurrentView(page: Page, view: View, timeout?: number) {
  const s = viewSwitch(page, view);
  await expect
    .poll(async () => (await s.getAttribute("aria-selected")) === "true" || ["page", "true"].includes((await s.getAttribute("aria-current")) ?? ""), { timeout })
    .toBe(true);
}

/** Switches the view. Tapped again if the first tap came before the page was ready (hydrated). */
export async function showView(page: Page, view: View) {
  await expect(async () => {
    await viewSwitch(page, view).click();
    await expectCurrentView(page, view, 1000);
  }).toPass();
}

/** A list row (its <li>): holds the row button, whose name starts with the one-line text, and its ⋯. */
export function row(inbox: Locator, line: string | RegExp): Locator {
  // The `has` locator is searched inside each <li>, so it starts from the page, not from `inbox`.
  const name = typeof line === "string" ? new RegExp(`^${line}`) : line;
  return inbox.getByRole("listitem").filter({ has: inbox.page().getByRole("button", { name }) });
}

/** The row's own button (tap = open the message). */
export function rowButton(scope: Locator, line: string | RegExp): Locator {
  const name = typeof line === "string" ? new RegExp(`^${line}`) : line;
  return scope.getByRole("button", { name });
}

/** A row's ⋯ menu, without opening the message, then one of its items. */
export async function rowMenu(r: Locator, item: MenuItem) {
  await r.getByRole("button", { name: "More", exact: true }).click();
  await r.page().getByRole("menuitem", { name: item, exact: true }).click();
}

/** The open message's ⋯ (the one not in a list row). */
export function messageMore(inbox: Locator): Locator {
  return inbox.locator('xpath=.//button[@aria-label="More"][not(ancestor::li)]');
}

/** The open message's ⋯ menu, then one of its items. */
export async function messageMenu(inbox: Locator, item: MenuItem) {
  await messageMore(inbox).click();
  await inbox.page().getByRole("menuitem", { name: item, exact: true }).click();
}

/** The row's one-line text is bold (unread). */
export async function isBold(r: Locator, line: string): Promise<boolean> {
  const weight = await r.getByText(line, { exact: true }).first().evaluate((el) => getComputedStyle(el).fontWeight);
  return Number(weight) >= 600;
}

/** Rows still unread (their button's name ends with ", unread"). */
export function unreadRows(inbox: Locator): Locator {
  return inbox.getByRole("button", { name: /, unread$/ });
}

/** A view's unread count as its side bar entry / tab shows it (no number = 0). */
export async function viewCount(page: Page, view: Exclude<View, "Archive">): Promise<number> {
  const text = (await viewSwitch(page, view).textContent()) ?? "";
  const n = text.replace(view, "").trim();
  return n ? Number(n) : 0;
}

/** On the Inbox screen (no header icon there): the unread count, Schedule + Bookings together. On a
 *  phone the tabs show only with the list (not while a message is open). */
export async function expectUnread(page: Page, count: number) {
  await expect.poll(async () => (await viewCount(page, "General")) + (await viewCount(page, "Bookings"))).toBe(count);
}

/** The Inbox screen's "‹ Back" (to the page it was opened from). */
export function inboxBack(page: Page): Locator {
  return inboxPage(page).getByRole("link", { name: /^‹?\s*Back$/ });
}
