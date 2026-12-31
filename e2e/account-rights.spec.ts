/**
 * L2 + L3 from the real screens:
 *   - sign-up needs the Privacy Policy / Terms box; the version is saved
 *   - an account without the current consent is asked once, over the app
 *   - Forgot Password → "check your email" → the email link → a new password (others logged out)
 *   - login emails: a new browser gets the login code (not "New login"); a known browser none
 *   - Download My Data, Delete My Account, the public Privacy / Terms pages, the booking page's line
 */
import { readFileSync } from "node:fs";
import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { appConfig, legalVersion } from "../src/config/app.config";
import { RESET_LINK_NEEDED } from "../src/lib/auth/account-forms";
import { getMessages } from "../src/lib/i18n/messages";
import { openAccountSettings } from "./account";
import { db, makeOpenLink, visitorIp } from "./booking-link-setup";
import { closeWelcome, welcomeDialog } from "./welcome";
import { emailSubjects, logInWithPassword } from "./login-code";

const PASSWORD = "Aa1" + "x".repeat(appConfig.auth.passwordMinLength);
const NEW_PASSWORD = "Bb2" + "y".repeat(appConfig.auth.passwordMinLength);
const uniqueEmail = (what: string) => `${what}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@test.local`;

async function newBrowser(browser: Browser): Promise<BrowserContext> {
  return browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": visitorIp() } });
}

async function makeUser(email: string, withConsent: boolean): Promise<string> {
  const meta: Record<string, string> = { first_name: "Arizona", last_name: "Robbins" };
  if (withConsent) meta.legal_version = legalVersion(appConfig);
  const { data, error } = await db().auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: meta });
  if (error) throw error;
  return data.user.id;
}

async function logIn(page: Page, email: string, password: string): Promise<void> {
  await page.goto("/login");
  await logInWithPassword(page, email, password);
}

async function consents(userId: string): Promise<string[]> {
  const { data, error } = await db().from("legal_consents").select("version").eq("user_id", userId);
  if (error) throw error;
  return (data ?? []).map((r) => r.version as string);
}

test("sign-up needs the consent box and saves its version", async ({ browser }) => {
  const context = await newBrowser(browser);
  const page = await context.newPage();
  const email = uniqueEmail("consent");
  await page.goto("/signup");
  await page.getByLabel("First name").fill("Arizona");
  await page.getByLabel("Last name").fill("Robbins");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.locator("p[role=alert]")).toBeVisible();
  await expect(page).toHaveURL(/\/signup/);

  await expect(page.getByRole("link", { name: "Privacy Policy" }).first()).toHaveAttribute("href", appConfig.legal.privacyPath);
  await page.getByRole("checkbox", { name: /I accept the Privacy Policy/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).not.toHaveURL(/\/signup/);
  const { data } = await db().from("profiles").select("user_id").eq("first_name", "Arizona").order("created_at", { ascending: false }).limit(1).single();
  expect(await consents(data!.user_id as string)).toEqual([legalVersion(appConfig)]);
  await expect(page.getByRole("dialog", { name: "Privacy Policy and Terms" })).toHaveCount(0);
  await context.close();
});

test("an account without the current consent is asked once", async ({ browser }) => {
  const email = uniqueEmail("gate");
  const userId = await makeUser(email, false);
  const context = await newBrowser(browser);
  const page = await context.newPage();
  await logIn(page, email, PASSWORD);
  await closeWelcome(page);
  const gate = page.getByRole("dialog", { name: "Privacy Policy and Terms" });
  await expect(gate).toBeVisible();
  // Reading the text first (a new tab): Back closes it, and the app behind it still asks.
  const opened = page.waitForEvent("popup");
  await gate.getByRole("link", { name: "Privacy Policy" }).click();
  const tab = await opened;
  await tab.waitForLoadState("networkidle");
  const closed = tab.waitForEvent("close");
  await tab.getByRole("link", { name: "Back" }).click();
  await closed;
  await expect(gate).toBeVisible();
  await gate.getByRole("button", { name: "I Accept" }).click();
  await expect(gate).toHaveCount(0);
  expect(await consents(userId)).toEqual([legalVersion(appConfig)]);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(gate).toHaveCount(0);
  await context.close();
});

test("Forgot Password: email, link, new password; the old one stops working", async ({ browser }) => {
  const email = uniqueEmail("reset");
  await makeUser(email, true);
  // Logged in elsewhere with the old password: logged out by the reset.
  const other = await newBrowser(browser);
  const otherPage = await other.newPage();
  await logIn(otherPage, email, PASSWORD);
  await expect(welcomeDialog(otherPage)).toBeVisible();
  // L6 M3: a login with a password can't open Choose a New Password (only a fresh reset link can).
  await otherPage.goto("/reset-password");
  await expect(otherPage.locator("main p[role=status], p[role=status]").filter({ hasText: RESET_LINK_NEEDED })).toBeVisible();
  await expect(otherPage.getByRole("button", { name: "Save Password" })).toHaveCount(0);

  const context = await newBrowser(browser);
  const page = await context.newPage();
  await page.goto("/login");
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await expect(page.getByRole("heading", { name: "Forgot Password" })).toBeVisible();
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send Link" }).click();
  await expect(page).toHaveURL(/\/check-email\?for=reset/);
  await expect(page.getByRole("heading", { name: "Check Your Email" })).toBeVisible();

  // The email's link (Supabase sends it; here a fresh one from the admin API, same kind).
  const { data: link, error } = await db().auth.admin.generateLink({ type: "recovery", email });
  if (error) throw error;
  await page.goto(`${appConfig.email.confirmPath}?token_hash=${link.properties.hashed_token}&type=recovery`);
  await expect(page.getByRole("heading", { name: "Choose a New Password" })).toBeVisible();
  await page.getByLabel("New password", { exact: true }).fill(NEW_PASSWORD);
  await page.getByLabel("New password again").fill(NEW_PASSWORD + "z");
  await page.getByRole("button", { name: "Save Password" }).click();
  await expect(page.locator("p[role=alert]")).toHaveText("The two passwords are not the same.");
  // (the form clears password boxes after an answer from the server)
  await page.getByLabel("New password", { exact: true }).fill(NEW_PASSWORD);
  await page.getByLabel("New password again").fill(NEW_PASSWORD);
  await page.getByRole("button", { name: "Save Password" }).click();
  await expect(welcomeDialog(page)).toBeVisible();

  // A used link doesn't work again.
  await page.goto(`${appConfig.email.confirmPath}?token_hash=${link.properties.hashed_token}&type=recovery`);
  // (still logged in here, so it goes Home or to the login notice; either way not Reset Password)
  await expect(page.getByRole("heading", { name: "Choose a New Password" })).toHaveCount(0);

  const fresh = await newBrowser(browser);
  const freshPage = await fresh.newPage();
  await logIn(freshPage, email, PASSWORD);
  await expect(freshPage.locator("p[role=alert]")).toHaveText("Wrong email or password.");
  await logIn(freshPage, email, NEW_PASSWORD);
  await expect(welcomeDialog(freshPage)).toBeVisible();
  for (const c of [other, context, fresh]) await c.close();
});

test("Forgot Password with an email that has no account says so on the page", async ({ browser }) => {
  const context = await newBrowser(browser);
  const page = await context.newPage();
  const email = uniqueEmail("nobody");
  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send Link" }).click();
  await expect(page.locator("main p[role=alert]")).toHaveText(getMessages("en", null).errors.noAccountFor(email));
  await expect(page).toHaveURL(/\/forgot-password/);
  await expect(page.getByLabel("Email")).toHaveValue(email);
  await context.close();
});

test("sign-up with an email that has an account: \"check your email\", and that inbox hears about it", async ({ browser }) => {
  const email = uniqueEmail("twice");
  await makeUser(email, true);
  const context = await newBrowser(browser);
  const page = await context.newPage();
  const started = Date.now();
  await page.goto("/signup");
  await page.getByLabel("First name").fill("Arizona");
  await page.getByLabel("Last name").fill("Robbins");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("checkbox", { name: /I accept the Privacy Policy/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/check-email\?for=signup/);
  await expect.poll(() => emailSubjects(email, started), { timeout: 15_000 }).toContain(getMessages("en", null).email.existingSubject);
  await context.close();
});

test("login emails: a new browser gets the code, never \"New login\"; a known browser gets none", async ({ browser }) => {
  const email = uniqueEmail("newlogin");
  await makeUser(email, true);
  const started = Date.now();
  const subjects = () => emailSubjects(email, started);
  const isCode = (s: string) => /is your Studental login code$/.test(s);

  // First browser: the code email (it already says someone is logging in), no "New login".
  const first = await newBrowser(browser);
  const firstPage = await first.newPage();
  await logIn(firstPage, email, PASSWORD);
  await expect(welcomeDialog(firstPage)).toBeVisible();
  await firstPage.waitForTimeout(1000);
  expect((await subjects()).filter(isCode)).toHaveLength(1);
  expect((await subjects()).filter((s) => /New login/.test(s))).toHaveLength(0);

  // Second browser: again only a code.
  const second = await newBrowser(browser);
  const secondPage = await second.newPage();
  await logIn(secondPage, email, PASSWORD);
  await expect(welcomeDialog(secondPage)).toBeVisible();
  await secondPage.waitForTimeout(1000);
  expect((await subjects()).filter(isCode)).toHaveLength(2);
  expect((await subjects()).filter((s) => /New login/.test(s))).toHaveLength(0);

  // A known browser again (logged out, its device cookie kept): trusted, no code, no email.
  await firstPage.close();
  await first.clearCookies({ name: /^sb-/ });
  const againPage = await first.newPage();
  await againPage.goto("/login");
  await againPage.getByLabel("Email").fill(email);
  await againPage.getByLabel("Password").fill(PASSWORD);
  await againPage.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(welcomeDialog(againPage)).toBeVisible();
  await againPage.waitForTimeout(1000);
  expect(await subjects()).toHaveLength(2);
  await first.close();
  await second.close();
});

test("Download My Data, then Delete My Account", async ({ browser }) => {
  const email = uniqueEmail("delete");
  const userId = await makeUser(email, true);
  const context = await newBrowser(browser);
  const page = await context.newPage();
  await logIn(page, email, PASSWORD);
  await closeWelcome(page);
  await openAccountSettings(page);

  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download My Data" }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(new RegExp(`^${appConfig.legal.exportFilePrefix} \\d{4}-\\d{2}-\\d{2}\\.json$`));
  const data = JSON.parse(readFileSync(await download.path(), "utf8")) as { account: { email: string }; consents: unknown[]; about: unknown };
  expect(data.account.email).toBe(email);
  expect(data.consents).toHaveLength(1);
  expect(data.about).toBeTruthy();

  await page.getByRole("button", { name: "Delete My Account" }).click();
  const dialog = page.getByRole("dialog", { name: "Delete My Account?" });
  await dialog.getByLabel("Password").fill(PASSWORD + "-wrong");
  await dialog.getByLabel(/Type DELETE/).fill("DELETE");
  await dialog.getByRole("button", { name: "Delete Everything" }).click();
  await expect(dialog.locator("p[role=alert]")).toHaveText("That password is not right.");
  await dialog.getByLabel("Password").fill(PASSWORD);
  await dialog.getByRole("button", { name: "Delete Everything" }).click();
  await expect(page).toHaveURL(/\/login\?reason=deleted/);
  await expect(page.getByText("Your account was deleted.")).toBeVisible();

  const { data: user } = await db().auth.admin.getUserById(userId);
  expect(user.user).toBeNull();
  const { count } = await db().from("profiles").select("user_id", { count: "exact", head: true }).eq("user_id", userId);
  expect(count).toBe(0);
  await logIn(page, email, PASSWORD);
  await expect(page.locator("p[role=alert]")).toHaveText("Wrong email or password.");
  await context.close();
});

test("Privacy Policy and Terms are public; the booking page says who runs it", async ({ browser }) => {
  const context = await newBrowser(browser);
  const page = await context.newPage();
  await page.goto(appConfig.legal.privacyPath);
  await expect(page.getByRole("heading", { level: 1, name: "Privacy Policy" })).toBeVisible();
  await page.getByRole("link", { name: "Terms" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Terms" })).toBeVisible();

  const token = await makeOpenLink();
  await page.goto(`/b/${token}`);
  await expect(page.getByText("Studental runs this page").filter({ visible: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Privacy Policy" })).toHaveAttribute("href", appConfig.legal.privacyPath);
  // Back returns to the patient's booking page.
  await page.getByRole("link", { name: "Privacy Policy" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Privacy Policy" })).toBeVisible();
  await page.getByRole("link", { name: "Back" }).click();
  await expect(page).toHaveURL(new RegExp(`/b/${token}$`));
  await context.close();
});
