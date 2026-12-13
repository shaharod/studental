/** Test helpers for the Account menu (the person icon before the greeting). */
import { expect, type Page } from "@playwright/test";

/** Opens the Account menu and picks "Account Settings". */
export async function openAccountSettings(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Account" }).click();
  await page.getByRole("menuitem", { name: "Account Settings" }).click();
  await expect(page.getByRole("heading", { name: "Account Settings" })).toBeVisible();
}

/** Account Settings → one of its own screens (a row in the list), e.g. "Sync Across My Devices". */
export async function openSettingsScreen(page: Page, screen: "Sync Across My Devices" | "This Device"): Promise<void> {
  await openAccountSettings(page);
  await page.getByRole("link", { name: screen }).click();
  await expect(page.getByRole("heading", { name: screen })).toBeVisible();
}

/** From one of Account Settings' own screens: "‹ Account Settings", then "‹ Back" to where Account Settings was opened. */
export async function backFromSettingsScreen(page: Page): Promise<void> {
  await page.getByRole("link", { name: "Account Settings" }).click();
  await expect(page.getByRole("heading", { name: "Account Settings" })).toBeVisible();
  await page.getByRole("link", { name: "Back" }).click();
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
