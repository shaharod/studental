/**
 * Helpers for the Inbox PAGE (M2-H redesign, /inbox): the header icon is a link with the unread count;
 * the Inbox is its own screen (no header, no page links): "‹ Back" to the page it was opened from;
 * computers show the list + the open message side by side; a phone shows one part at a time ("‹" Back to
 * Inbox). Tabs General | Bookings over the list, and an Archive button that stays pressed in the Archive.
 * A list row: with a mouse a "⋯" (More) menu: Archive / Mark as Unread / Delete; on touch screens a swipe
 * shows Archive and Delete. The open message has the three as icons at its top.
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

/** The tab of a box, or the Archive button next to the title. */
export function viewSwitch(page: Page, view: View): Locator {
  const list = inboxPage(page).getByRole("region", { name: "Messages", exact: true });
  if (view !== "Archive") return list.getByRole("tab", { name: view, exact: true });
  return list.locator("button[aria-pressed]");
}

/** The view switch is the current one (a tab's aria-selected, or the Archive button's aria-pressed). */
export async function expectCurrentView(page: Page, view: View, timeout?: number) {
  const s = viewSwitch(page, view);
  await expect
    .poll(async () => "true" === (await s.getAttribute(view === "Archive" ? "aria-pressed" : "aria-selected", { timeout: 1000 }).catch(() => null)), { timeout })
    .toBe(true);
}

/** Switches the view. Tapped again if the first tap came before the page was ready (hydrated). */
export async function showView(page: Page, view: View) {
  await expect(async () => {
    // In the Archive the tabs are hidden: its button goes back to them first.
    const archive = viewSwitch(page, "Archive");
    if (view !== "Archive" && (await archive.getAttribute("aria-pressed")) === "true") await archive.click();
    if (view !== "Archive" || (await archive.getAttribute("aria-pressed")) !== "true") await viewSwitch(page, view).click();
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

/** A row's ⋯ menu (mouse), without opening the message, then one of its items. */
export async function rowMenu(r: Locator, item: MenuItem) {
  await r.getByRole("button", { name: "More", exact: true }).click();
  await r.page().getByRole("menuitem", { name: item, exact: true }).click();
}

/** One of the open message's icons. */
export async function messageMenu(inbox: Locator, item: MenuItem) {
  await inbox.getByRole("region", { name: "Message", exact: true }).getByRole("button", { name: item, exact: true }).click();
}

/** Touch: a row's Archive / Delete, uncovered by a swipe (a real one is a scroll: the row scrolls to its end). */
export async function rowSwipe(r: Locator, item: "Archive" | "Delete") {
  await r.locator(".sd-swipe").evaluate((el) => el.scrollTo({ left: el.scrollWidth * (getComputedStyle(el).direction === "rtl" ? -1 : 1) }));
  await expect(r.getByRole("button", { name: item, exact: true })).toBeInViewport();
  await r.getByRole("button", { name: item, exact: true }).click();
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

/** A view's unread count as its tab shows it (no number = 0). */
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

/** The Inbox screen's "‹ Back" on phones (to the page it was opened from). */
export function inboxBack(page: Page): Locator {
  return inboxPage(page).getByRole("link", { name: /^‹?\s*Back$/ });
}
