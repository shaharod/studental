/** Test helpers for the Account menu (the person icon before the greeting). */
import { expect, type Page } from "@playwright/test";

/** Opens the Account menu and picks "Account Settings". */
export async function openAccountSettings(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Account" }).click();
  await page.getByRole("menuitem", { name: "Account Settings" }).click();
  await expect(page.getByRole("heading", { name: "Account Settings" })).toBeVisible();
}

/** Account menu → Log Out → "this device", or "all devices" and its confirm. */
export async function logOut(page: Page, where: "this device" | "all devices"): Promise<void> {
  await page.getByRole("button", { name: "Account" }).click();
  await page.getByRole("menuitem", { name: "Log Out" }).click();
  const window = page.getByRole("dialog", { name: "Log Out" });
  if (where === "this device") {
    await window.getByRole("button", { name: "Log out of this device" }).click();
    return;
  }
  await window.getByRole("button", { name: "Log out of all devices" }).click();
  await page.getByRole("dialog", { name: "Log out of all devices?" }).getByRole("button", { name: "Log out everywhere" }).click();
}
