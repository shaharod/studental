/** The Inbox page's parts in this run's language (e2e/inbox.ts has the English-only ones the app's tests use). */
import { expect, type Locator, type Page } from "@playwright/test";
import { inboxPage } from "../../../e2e/inbox";
import { T, rx } from "./helpers";

export { PHONE, WIDE, inboxPage } from "../../../e2e/inbox";
type View = keyof typeof T.inbox.boxes;

/** The tab (phone) or side bar entry (computer) of a box; the one on screen. */
export function viewSwitch(page: Page, view: View): Locator {
  const name = new RegExp(`^${rx(T.inbox.boxes[view])}`);
  const main = inboxPage(page);
  return main.getByRole("tab", { name }).or(main.getByRole("link", { name })).or(main.getByRole("button", { name })).filter({ visible: true }).first();
}

export async function expectCurrentView(page: Page, view: View, timeout?: number) {
  const s = viewSwitch(page, view);
  await expect
    .poll(async () => (await s.getAttribute("aria-selected")) === "true" || ["page", "true"].includes((await s.getAttribute("aria-current")) ?? ""), { timeout })
    .toBe(true);
}

export async function showView(page: Page, view: View) {
  await expect(async () => {
    await viewSwitch(page, view).click();
    await expectCurrentView(page, view, 1000);
  }).toPass();
}

/** The name of a list row's button: the line, its mark if any ("Waiting"), the time, and ", unread" if unread. */
export const lineName = (line: string, o: { mark?: string; read?: boolean } = {}) =>
  new RegExp(`^${rx(line)}${o.mark ? `, ${rx(o.mark)}` : ""}${o.read === undefined ? "" : o.read ? `(?!.*, ${rx(T.inbox.unread)}$)` : `.*, ${rx(T.inbox.unread)}$`}`);

export const rowButton = (scope: Locator, name: RegExp) => scope.getByRole("button", { name });
export const row = (inbox: Locator, name: RegExp) => inbox.getByRole("listitem").filter({ has: inbox.page().getByRole("button", { name }) });

/** The open message's ⋯ menu (the one not in a list row), then one of its items. */
export async function messageMenu(inbox: Locator, item: string) {
  await inbox.locator(`xpath=.//button[@aria-label="${T.inbox.menu.more}"][not(ancestor::li)]`).click();
  await inbox.page().getByRole("menuitem", { name: item, exact: true }).click();
}

/** The Inbox screen's round back button (to the page it was opened from). In Hebrew its label was still "Back" (2026-12-29). */
export const inboxBack = (page: Page) => inboxPage(page).getByRole("link", { name: new RegExp(`^(${rx(T.common.back)}|Back)$`) });
