/** Test helpers for the Account menu (the person icon before the greeting). */
import { expect, type Page } from "@playwright/test";

/** Opens the Account menu and picks "Account Settings". */
export async function openAccountSettings(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Account" }).click();
  await page.getByRole("menuitem", { name: "Account Settings" }).click();
  await expect(page.getByRole("heading", { name: "Account Settings" })).toBeVisible();
}

/** Account menu → Log Out → Log Out ("this device"), or Account Settings → "Log out of all devices" → confirm. */
export async function logOut(page: Page, where: "this device" | "all devices"): Promise<void> {
  if (where === "this device") {
    await page.getByRole("button", { name: "Account" }).click();
    await page.getByRole("menuitem", { name: "Log Out" }).click();
    await page.getByRole("dialog", { name: "Log out of this device?" }).getByRole("button", { name: "Log Out" }).click();
    return;
  }
  await openAccountSettings(page);
  await page.getByRole("button", { name: "Log out of all devices" }).click();
  await page.getByRole("dialog", { name: "Log out of all devices?" }).getByRole("button", { name: "Log out everywhere" }).click();
}
