import { expect, test } from "@playwright/test";
import { appConfig } from "../src/config/app.config";

// "‹ Back" on the Privacy Policy and Terms goes to the page they were opened from.
const { privacyPath, termsPath } = appConfig.legal;

test("Back returns to the page it was opened from, also after switching to Terms", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("link", { name: "Privacy", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${privacyPath}$`));
  await page.getByRole("link", { name: "Terms" }).click();
  await expect(page).toHaveURL(new RegExp(`${termsPath}$`));
  await page.getByRole("link", { name: "Back" }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test("from the sign-up form: Back closes the new tab and the form keeps what was typed", async ({ page }) => {
  await page.goto("/signup");
  await page.getByLabel("First name").fill("Arizona");
  const opened = page.waitForEvent("popup");
  await page.locator("form").getByRole("link", { name: "Privacy Policy" }).click();
  const tab = await opened;
  await tab.waitForLoadState("networkidle");
  const closed = tab.waitForEvent("close");
  await tab.getByRole("link", { name: "Back" }).click();
  await closed;
  await expect(page.getByLabel("First name")).toHaveValue("Arizona");
});

test("opened directly: Back leads into the app", async ({ page }) => {
  await page.goto(termsPath);
  await page.waitForLoadState("networkidle");
  await page.getByRole("link", { name: "Back" }).click();
  await expect(page).toHaveURL(/\/login$/);
});
