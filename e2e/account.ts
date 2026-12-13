/** Test helpers for the Account menu (the person icon before the greeting). */
import { expect, type Page } from "@playwright/test";

/** Opens the Account menu and picks "Account Settings". */
export async function openAccountSettings(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Account" }).click();
  await page.getByRole("menuitem", { name: "Account Settings" }).click();
  await expect(page.getByRole("heading", { name: "Account Settings" })).toBeVisible();
}

/** Account menu → Log Out → "This Device" or "All Devices". */
export async function logOut(page: Page, where: "This Device" | "All Devices"): Promise<void> {
  await page.getByRole("button", { name: "Account" }).click();
  await page.getByRole("menuitem", { name: "Log Out" }).click();
  await page.getByRole("dialog", { name: "Log Out" }).getByRole("button", { name: where }).click();
}
