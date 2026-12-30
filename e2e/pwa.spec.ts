/**
 * Installable app (PWA): the files a phone needs to install the app open without a login,
 * and the app offers install help on phones.
 */
import { expect, test } from "@playwright/test";
import { appConfig } from "../src/config/app.config";
import { en as pwaText } from "../src/lib/i18n/messages/pwa";
import { iconList, PWA_PATHS } from "../src/lib/pwa/paths";
import { openSettingsScreen } from "./account";

const PASSWORD = "Aa1" + "x".repeat(appConfig.auth.passwordMinLength);
function rand() {
  return Math.floor(Math.random() * 250) + 1;
}
test.use({ extraHTTPHeaders: { "x-forwarded-for": `10.${rand()}.${rand()}.${rand()}` } });

test("install files open without a login", async ({ request }) => {
  const manifest = await request.get(PWA_PATHS.manifest);
  expect(manifest.status()).toBe(200);
  expect((await manifest.json()).name).toBe(appConfig.pwa.name);

  const sw = await request.get(PWA_PATHS.serviceWorker, { maxRedirects: 0 });
  expect(sw.status()).toBe(200);
  expect(sw.headers()["content-type"]).toContain("javascript");

  const offline = await request.get(PWA_PATHS.offline, { maxRedirects: 0 });
  expect(offline.status()).toBe(200);

  for (const icon of iconList(appConfig.pwa.iconSizes, appConfig.pwa.appleIconSize)) {
    const res = await request.get(`${PWA_PATHS.iconBase}/${icon.name}`, { maxRedirects: 0 });
    expect(res.status(), icon.name).toBe(200);
    expect(res.headers()["content-type"]).toBe("image/png");
  }
});

test("pages link the install file and the iPhone icon", async ({ page }) => {
  await page.goto("/login");
  await expect(page.locator(`link[rel="manifest"]`)).toHaveAttribute("href", PWA_PATHS.manifest);
  await expect(page.locator(`link[rel="apple-touch-icon"]`)).toHaveAttribute("href", `${PWA_PATHS.iconBase}/apple`);
});

test("a phone gets install help, and × hides it for good", async ({ page }) => {
  const name = "Ida";
  await page.goto("/signup");
  await page.getByLabel("First name").fill(name);
  await page.getByLabel("Last name").fill("Tester");
  await page.getByLabel("Email").fill(`ida-${Date.now()}-${rand()}@test.local`);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("checkbox", { name: /I accept the Privacy Policy/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: /^Good \w+$/ })).toBeVisible();

  // The tip on Home (the test phone is an Android; no install window offered here, so the steps show).
  const tip = page.getByRole("region", { name: "Finish Setting Up" }).getByRole("button", { name: /^Install the App/ });
  await tip.click();
  await expect(page.getByRole("dialog").getByText(pwaText.android.s3b, { exact: true })).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();

  await page.getByRole("button", { name: "Hide this tip: Install the App" }).click();
  await expect(tip).toBeHidden();
  await page.reload();
  await expect(page.getByRole("heading", { name: /^Good \w+$/ })).toBeVisible();
  await expect(tip).toBeHidden();

  // Account Settings → This Device always has the steps.
  await openSettingsScreen(page, "This Device");
  await expect(page.getByText("so it opens full screen from its own icon")).toBeVisible();
});
