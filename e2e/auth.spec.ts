/**
 * Sign-up and login with email + password + the emailed code (Revision 4 step 2), from a real
 * browser's point of view. Passkey login: e2e/passkeys.spec.ts.
 */
import { expect, test, type Page } from "@playwright/test";
import { appConfig } from "../src/config/app.config";
import { logOut } from "./account";
import { REQUIRED_MISSING } from "../src/lib/form-messages";
import { enterLoginCode, readLoginCode } from "./login-code";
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

async function signUp(page: Page, email: string) {
  await page.goto("/signup");
  await page.getByLabel("First name").fill("Test");
  await page.getByLabel("Last name").fill("Student");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("checkbox", { name: /I accept the Privacy Policy/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: /^Good \w+, Test!$/ })).toBeVisible();
}

/** Email + password; returns when the next page (code page or Home) is there. */
async function passwordStep(page: Page, email: string): Promise<number> {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  const at = Date.now();
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await page.waitForURL((u) => u.pathname !== "/login");
  return at;
}

test("sign-up, then a password login asks for the emailed code once; the same browser skips it next time", async ({ page }) => {
  const email = uniqueEmail("carol");

  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  await signUp(page, email);

  // The old 2FA pages are gone; the code page is only for a half login.
  await page.goto("/mfa/verify");
  await expect(page.getByText(/not found|404/i).first()).toBeVisible();
  await page.goto("/login/code");
  await expect(page).toHaveURL(/\/$/);

  await logOut(page, "this device");
  await expect(page).toHaveURL(/\/login$/);
  const sentAt = await passwordStep(page, email);

  // Right password, no code yet: a half login. Nothing else opens.
  await expect(page).toHaveURL(/\/login\/code$/);
  await expect(page.getByRole("heading", { name: "Check Your Email" })).toBeVisible();
  await page.goto("/");
  await expect(page).toHaveURL(/\/login\/code$/);
  await page.goto("/calendar");
  await expect(page).toHaveURL(/\/login\/code$/);

  // A wrong code is refused.
  const right = await readLoginCode(email, sentAt);
  const wrong = right === "0".repeat(right.length) ? "1".repeat(right.length) : "0".repeat(right.length);
  await page.getByLabel("Code").fill(wrong);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.locator("p[role=alert]")).toContainText("didn't work");

  // The right code gets in; the welcome message shows once, at the end of the login.
  await page.getByLabel("Code").fill(right);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: /^Good \w+, Test!$/ })).toBeVisible();
  const welcome = welcomeDialog(page);
  await expect(welcome).toContainText("This app holds sensitive information (patient names and procedures).");
  await closeWelcome(page);
  await page.reload();
  await expect(welcomeDialog(page)).toHaveCount(0);

  // Same browser again: trusted for auth.loginCode.trustDays days, no code.
  await logOut(page, "this device");
  await passwordStep(page, email);
  await expect(page.getByRole("heading", { name: /^Good \w+, Test!$/ })).toBeVisible();
  await closeWelcome(page);

  // Log out everywhere.
  await logOut(page, "all devices");
  await expect(page).toHaveURL(/\/login\?reason=everywhere$/);
  // (No visit to "/" here: in a production build, opening "/" logged out right after a logout
  // crashes Playwright's Chromium through the service worker. Old, not from this change: noted.)
});

test("a new browser always gets the code; Use a Different Account ends the half login", async ({ page, browser }) => {
  const email = uniqueEmail("alice");
  await signUp(page, email);

  const other = await browser.newContext();
  const page2 = await other.newPage();
  await page2.goto("/login");
  const sentAt = await passwordStep(page2, email);
  await expect(page2).toHaveURL(/\/login\/code$/);
  await page2.getByRole("button", { name: /Use a different account/i }).or(page2.getByRole("link", { name: /Use a different account/i })).click();
  await expect(page2).toHaveURL(/\/login$/);

  // And back in, with the code.
  const again = await passwordStep(page2, email);
  await enterLoginCode(page2, email, Math.max(sentAt, again));
  await expect(page2.getByRole("heading", { name: /^Good \w+, Test!$/ })).toBeVisible();
  await other.close();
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
        page.getByRole("button", { name: "Log in", exact: true }).click(),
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
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page.locator("p[role=alert]")).toHaveText(REQUIRED_MISSING);
  await expect(page.getByLabel("Password")).toBeFocused();
  // A wrong field that isn't empty keeps the browser's own words, in the same place.
  await page.getByLabel("Email").fill("no-at-sign");
  await page.getByLabel("Password").fill("x");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page.locator("p[role=alert]")).not.toHaveText(REQUIRED_MISSING);
  await expect(page.locator("p[role=alert]")).not.toBeEmpty();
});
