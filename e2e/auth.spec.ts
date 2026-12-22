/**
 * Login with mandatory 2FA, from a real browser's point of view.
 */
import { expect, test, type Page } from "@playwright/test";
import { generate } from "otplib";
import { appConfig } from "../src/config/app.config";
import { logOut } from "./account";
import { REQUIRED_MISSING } from "../src/lib/form-messages";
import { closeWelcome, welcomeDialog } from "./welcome";

/** A password that satisfies the configured rules. */
const PASSWORD = "Aa1" + "x".repeat(appConfig.auth.passwordMinLength);

/** Each test pretends to come from its own IP address, so lockout counters never mix. */
test.use({
  extraHTTPHeaders: { "x-forwarded-for": `10.${rand()}.${rand()}.${rand()}` },
});
function rand() {
  return Math.floor(Math.random() * 250) + 1;
}

function uniqueEmail(prefix: string) {
  return `${prefix}-${Date.now()}-${rand()}@test.local`;
}

/** Authenticator codes change every 30 seconds and can't be reused, so wait for a fresh one. */
async function freshCode(secret: string, notThis?: string): Promise<string> {
  for (;;) {
    const code = await generate({ secret });
    if (code !== notThis) return code;
    await new Promise((r) => setTimeout(r, 1000));
  }
}

async function signUpWith2fa(page: Page, email: string) {
  await page.goto("/signup");
  await page.getByLabel("First name").fill("Test");
  await page.getByLabel("Last name").fill("Student");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("checkbox", { name: /I accept the Privacy Policy/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();

  // 2FA setup is forced.
  await expect(page).toHaveURL(/\/mfa\/enroll$/);
  await page.getByRole("button", { name: "Start setup" }).click();
  await page.getByText("Can't scan? Enter this key instead").click();
  const secret = (await page.locator("code").innerText()).trim();
  const code = await freshCode(secret);
  await page.getByLabel("6-digit code").fill(code);
  await page.getByRole("button", { name: "Verify and finish" }).click();
  await expect(page.getByRole("heading", { name: /^Good \w+, Test!$/ })).toBeVisible();
  return { secret, lastCode: code };
}

test("sign-up and login with email and password (2FA off)", async ({ page }) => {
  test.skip(appConfig.auth.requireMfa, "2FA is switched on in the config");
  const email = uniqueEmail("carol");

  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);

  await page.goto("/signup");
  await page.getByLabel("First name").fill("Test");
  await page.getByLabel("Last name").fill("Student");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("checkbox", { name: /I accept the Privacy Policy/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: /^Good \w+, Test!$/ })).toBeVisible();

  // No 2FA pages while 2FA is off.
  await page.goto("/mfa/verify");
  await expect(page).toHaveURL(/\/$/);

  await logOut(page, "this device");
  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("heading", { name: /^Good \w+, Test!$/ })).toBeVisible();

  // The welcome message shows once after the login. No sync on this device: no recovery key part.
  const welcome = welcomeDialog(page);
  await expect(welcome).toContainText("This app holds sensitive information (patient names and procedures).");
  await expect(welcome.getByRole("button", { name: "Show my recovery key" })).toHaveCount(0);
  await closeWelcome(page);
  await expect(page).toHaveURL(/\/$/);
  await page.reload();
  await expect(page.getByRole("heading", { name: /^Good \w+, Test!$/ })).toBeVisible();
  await expect(welcomeDialog(page)).toHaveCount(0);
});

test("sign-up forces 2FA setup, then login requires the code", async ({ page }) => {
  test.skip(!appConfig.auth.requireMfa, "2FA is switched off in the config");
  const email = uniqueEmail("alice");

  // Before logging in, the app is unreachable.
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);

  const { secret, lastCode } = await signUpWith2fa(page, email);

  // Log out, then log in again: password alone is not enough.
  await logOut(page, "this device");
  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/mfa\/verify$/);

  // Trying to skip the code by going to the home page doesn't work.
  await page.goto("/");
  await expect(page).toHaveURL(/\/mfa\/verify$/);

  // A wrong code is rejected.
  await page.getByLabel("6-digit code").fill("000000");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.locator("p[role=alert]")).toContainText("didn't work");

  // The right code gets in.
  await page.getByLabel("6-digit code").fill(await freshCode(secret, lastCode));
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: /^Good \w+, Test!$/ })).toBeVisible();
  await closeWelcome(page); // shown after the code, the end of the login

  // Log out everywhere.
  await logOut(page, "all devices");
  await expect(page).toHaveURL(/\/login\?reason=everywhere$/);
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
});

test("account locks after too many wrong passwords", async ({ page }) => {
  const email = uniqueEmail("bob");
  await page.goto("/login");
  /** Submit the form and wait for the server's answer before continuing. */
  // Retried if the dev server reloads the page mid-way (it does while compiling other pages
  // for other tests in parallel), which empties the form so nothing gets submitted.
  const tryWrongPassword = async () => {
    await expect(async () => {
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password").fill("WrongPassword1");
      await Promise.all([
        page.waitForResponse((r) => r.request().method() === "POST", { timeout: 10_000 }),
        page.getByRole("button", { name: "Log in" }).click(),
      ]);
    }).toPass();
  };
  for (let i = 0; i < appConfig.auth.lockout.maxAttempts; i++) {
    await tryWrongPassword();
    await expect(page.locator("p[role=alert]")).toContainText("Wrong email or password");
  }
  await tryWrongPassword();
  await expect(page.locator("p[role=alert]")).toContainText("Too many failed attempts");
});

test("a form with an empty mandatory field: one red sentence and a red frame, no browser bubble", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("someone@test.local");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.locator("p[role=alert]")).toHaveText(REQUIRED_MISSING);
  await expect(page.getByLabel("Password")).toBeFocused();
  // A wrong field that isn't empty keeps the browser's own words, in the same place.
  await page.getByLabel("Email").fill("no-at-sign");
  await page.getByLabel("Password").fill("x");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.locator("p[role=alert]")).not.toHaveText(REQUIRED_MISSING);
  await expect(page.locator("p[role=alert]")).not.toBeEmpty();
});
