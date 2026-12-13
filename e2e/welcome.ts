/** Test helper for the welcome message that Home shows once right after each login (stage E1). */
import { expect, type Page } from "@playwright/test";

/** The welcome window, after a login. */
export function welcomeDialog(page: Page) {
  return page.getByRole("dialog", { name: "Welcome!" });
}

/** Closes the welcome message with OK (it covers the page right after a login). */
export async function closeWelcome(page: Page): Promise<void> {
  const welcome = welcomeDialog(page);
  await welcome.getByRole("button", { name: "OK" }).click();
  await expect(welcome).toHaveCount(0);
}
